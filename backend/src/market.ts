// The Market Durable Object (one instance). It holds:
// - the chain: simulated (SIMULATE=1) or real, and every transaction goes out from here, one at a time per key;
// - the demo clock offset shared by every runtime;
// - the inbox tokens, the public task index and each helper's view of what they were hired for;
// - the helper agents, which bid by their own rule and sign with their own keys;
// - the task-log writer.
import { DurableObject } from "cloudflare:workers";
import { keccak256, toHex } from "viem";
import { HELPER_KEYS, simulate, timings } from "./config";
import { fixtureHelper, helperRail, labelOf, listHelpers, readContext, readHelper } from "./directory";
import type { Env, Rail } from "./env";
import { handleInbox } from "./inbox";
import { account } from "./keys";
import * as lanes from "./lanes";
import type { LogEntry } from "./lanes";
import { toUnits } from "./money";
import { makeRealChain } from "./chain/real";
import { deployments } from "./chain/deployments";
import { SimChain } from "./chain/sim";
import type { Chain, EscrowTask, FundResult, Hex, RailConfig, SettleResult, TaskRequest, TxResult, WalletRaw } from "./chain/types";
import type { Helper, Task } from "./types";

export type HelperView = {
  taskId: string;
  label: string;
  title: string;
  reference: string;
  amount: string;
  fee: string;
  deadline: string;
  state: string;
  rail: Rail;
  inbox: string;
};

export type RfqBody = { taskId: string; title: string; category: string; amount: string; maxFee: string; deadline: string; inbox: string };

export class Market extends DurableObject<Env> {
  private sql: SqlStorage;
  private chainImpl: Chain | null = null;
  private sendQueues = new Map<string, Promise<unknown>>();
  /** The last `done` count sent to each helper's name, kept in memory only. */
  private recordsSent = new Map<string, number>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS inbox (token TEXT PRIMARY KEY, runtime TEXT NOT NULL, task TEXT NOT NULL)`);
    this.sql.exec(
      `CREATE TABLE IF NOT EXISTS mtasks (id TEXT PRIMARY KEY, runtime TEXT NOT NULL, j TEXT NOT NULL, helper TEXT, hv TEXT, updated INTEGER NOT NULL)`,
    );
    this.sql.exec(`CREATE TABLE IF NOT EXISTS simlog (seq INTEGER PRIMARY KEY AUTOINCREMENT, j TEXT NOT NULL, at TEXT NOT NULL)`);
  }

  // ------------------------------------------------------------------ small store

  private get<T>(k: string): T | undefined {
    const row = this.sql.exec<{ v: string }>(`SELECT v FROM kv WHERE k = ?`, k).toArray()[0];
    return row ? (JSON.parse(row.v) as T) : undefined;
  }

  private put(k: string, v: unknown): void {
    this.sql.exec(`INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, k, JSON.stringify(v));
  }

  // ------------------------------------------------------------------ clock

  /** Milliseconds the demo clock is ahead of real time. */
  async clockOffset(): Promise<number> {
    return this.get<number>("clockOffset") ?? 0;
  }

  async advance(hours: number): Promise<{ offset: number; now: string }> {
    const offset = (this.get<number>("clockOffset") ?? 0) + Math.round(hours * 3600_000);
    this.put("clockOffset", offset);
    return { offset, now: new Date(Date.now() + offset).toISOString() };
  }

  private now(): number {
    return Date.now() + (this.get<number>("clockOffset") ?? 0);
  }

  // ------------------------------------------------------------------ registry

  async setOrigin(origin: string): Promise<void> {
    if (origin && this.get<string>("origin") !== origin) this.put("origin", origin);
  }

  private origin(): string {
    return this.get<string>("origin") ?? "https://held.local";
  }

  async addRuntime(id: string): Promise<void> {
    const ids = this.get<string[]>("runtimes") ?? [];
    if (!ids.includes(id)) this.put("runtimes", [...ids, id]);
  }

  async runtimeIds(): Promise<string[]> {
    return this.get<string[]>("runtimes") ?? [];
  }

  async registerInbox(token: string, runtimeId: string, taskId: string): Promise<void> {
    this.sql.exec(`INSERT OR REPLACE INTO inbox (token, runtime, task) VALUES (?, ?, ?)`, token, runtimeId, taskId);
  }

  async lookupInbox(token: string): Promise<{ runtimeId: string; taskId: string } | null> {
    const row = this.sql.exec<{ runtime: string; task: string }>(`SELECT runtime, task FROM inbox WHERE token = ?`, token).toArray()[0];
    return row ? { runtimeId: row.runtime, taskId: row.task } : null;
  }

  /** A runtime reports a task's public shape and, once a helper is chosen, the helper's view of it. */
  async upsertTask(runtimeId: string, task: Omit<Task, "itemId">, view: HelperView | null): Promise<void> {
    this.sql.exec(
      `INSERT INTO mtasks (id, runtime, j, helper, hv, updated) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET j = excluded.j, helper = excluded.helper, hv = excluded.hv, updated = excluded.updated`,
      task.id,
      runtimeId,
      JSON.stringify(task),
      view?.label ?? null,
      view ? JSON.stringify(view) : null,
      Date.now(),
    );
  }

  async dropRuntimeTasks(runtimeId: string): Promise<void> {
    this.sql.exec(`DELETE FROM mtasks WHERE runtime = ?`, runtimeId);
    this.sql.exec(`DELETE FROM inbox WHERE runtime = ?`, runtimeId);
  }

  async listTasks(): Promise<(Omit<Task, "itemId"> & { runtime: "demo" | "phone" })[]> {
    return this.sql
      .exec<{ j: string; runtime: string }>(
        `SELECT j, runtime FROM mtasks ORDER BY json_extract(j, '$.createdAt') DESC, updated DESC LIMIT 100`,
      )
      .toArray()
      .map((r) => ({ ...(JSON.parse(r.j) as Omit<Task, "itemId">), runtime: r.runtime === "demo" ? "demo" : "phone" }));
  }

  async findTask(taskId: string): Promise<{ runtimeId: string; task: Omit<Task, "itemId"> } | null> {
    const r = this.sql.exec<{ j: string; runtime: string }>(`SELECT j, runtime FROM mtasks WHERE id = ?`, taskId).toArray()[0];
    return r ? { runtimeId: r.runtime, task: JSON.parse(r.j) } : null;
  }

  async helperTasks(label: string): Promise<Omit<HelperView, "inbox" | "label">[]> {
    return this.sql
      .exec<{ hv: string }>(`SELECT hv FROM mtasks WHERE helper = ? ORDER BY updated DESC`, label)
      .toArray()
      .map((r) => {
        const { inbox: _i, label: _l, ...rest } = JSON.parse(r.hv) as HelperView;
        return rest;
      });
  }

  // ------------------------------------------------------------------ helpers

  private records(): Record<string, number> {
    return this.get<Record<string, number>>("records") ?? {};
  }

  async helpers(origin?: string): Promise<Helper[]> {
    return listHelpers(this.env, origin ?? this.origin(), this.records());
  }

  async helper(name: string, origin?: string): Promise<Helper> {
    return readHelper(this.env, name, origin ?? this.origin(), this.records());
  }

  /**
   * After a release the helper's record goes up by one. On the test networks that is the `held.record`
   * text record on their ENS name, written by the record writer key, which may write that one record
   * and nothing else. In simulation a counter stands in for the name.
   */
  async bumpRecord(name: string): Promise<{ tx?: Hex; done?: number }> {
    const label = labelOf(this.env, name);
    if (!label) return {};
    if (simulate(this.env)) {
      const r = this.records();
      r[label] = (r[label] ?? 0) + 1;
      this.put("records", r);
      return { done: r[label] };
    }
    // One write at a time. The write is not waited for, so the next one counts from what was last
    // sent if the name has not caught up yet.
    return this.serial("record", async () => {
      const onName = (await lanes.readHelper(this.env, name)).record ?? { done: 0, disputed: 0 };
      const sent = this.recordsSent.get(label) ?? 0;
      const done = Math.max(onName.done, sent) + 1;
      const tx = await lanes.writeTrackRecord(this.env, name, { done, disputed: onName.disputed });
      this.recordsSent.set(label, done);
      return { tx, done };
    });
  }

  /** A helper agent receives a request for quotes and decides by its own rule, read from its agent-context. */
  async rfq(label: string, body: RfqBody): Promise<{ ok: boolean; bid: boolean; reason: string }> {
    if (HELPER_KEYS[label] === undefined) return { ok: false, bid: false, reason: "not one of our helper agents" };
    const name = `${label}.${this.env.PARENT_NAME || "heldapp.eth"}`;
    let helper: Helper | null;
    try {
      helper = simulate(this.env) ? fixtureHelper(this.env, label, this.origin()) : await this.helper(name);
    } catch (err) {
      return { ok: false, bid: false, reason: `could not read my name: ${String(err)}` };
    }
    const ctx = helper ? readContext(helper) : null;
    if (!helper || !ctx) return { ok: false, bid: false, reason: "no agent-context" };
    if (!ctx.tasks.includes(body.category)) return { ok: true, bid: false, reason: `I do not take ${body.category} tasks` };
    const deadline = Date.parse(body.deadline);
    if (!Number.isFinite(deadline) || this.now() + ctx.turnaroundHours * 3600_000 > deadline) {
      return { ok: true, bid: false, reason: "cannot finish before the deadline" };
    }
    try {
      if (toUnits(ctx.minFee) > toUnits(body.maxFee)) return { ok: true, bid: false, reason: "fee cap below my minimum" };
    } catch {
      return { ok: false, bid: false, reason: "bad maxFee" };
    }
    const bidBody = JSON.stringify({ type: "bid", fee: ctx.minFee, turnaroundHours: ctx.turnaroundHours });
    const res = await this.postSigned(label, body.inbox, bidBody);
    return { ok: true, bid: res.accepted, reason: res.reason ?? "bid sent" };
  }

  private async postSigned(label: string, inbox: string, body: string): Promise<{ accepted: boolean; reason?: string }> {
    const key = account(this.env, HELPER_KEYS[label]);
    const signature = await key.signMessage({ message: body });
    const from = `${label}.${this.env.PARENT_NAME || "heldapp.eth"}`;
    const m = inbox.match(/(?:^|\/v1\/inbox\/)([A-Za-z0-9]+)$/);
    if (m && (await this.lookupInbox(m[1]))) return handleInbox(this.env, m[1], { from, signature, body });
    const res = await fetch(inbox, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from, signature, body }) });
    return (await res.json().catch(() => ({ accepted: false, reason: `inbox answered ${res.status}` }))) as { accepted: boolean; reason?: string };
  }

  /** The human helper marks the task paid; their agent reports it on-chain and tells the runtime. */
  async helperDone(label: string, taskId: string): Promise<{ ok: boolean; tx?: string; explorerUrl?: string; reason?: string }> {
    const row = this.sql.exec<{ hv: string | null; helper: string | null }>(`SELECT hv, helper FROM mtasks WHERE id = ?`, taskId).toArray()[0];
    if (!row?.hv || row.helper !== label) return { ok: false, reason: "you were not hired for this task" };
    const view = JSON.parse(row.hv) as HelperView;
    if (view.state !== "funded") return { ok: false, reason: `the task is ${view.state}, not funded` };
    const proofRef = `receipt-${taskId.slice(2, 10)}-${Date.now().toString(36)}`;
    const proofHash = keccak256(toHex(proofRef));
    const tx = await this.reportDone(view.rail, HELPER_KEYS[label], taskId as Hex, proofHash);
    if (tx.reverted) return { ok: false, tx: tx.hash, reason: `reportDone reverted: ${tx.detail ?? "unknown"}` };
    const sent = await this.postSigned(label, view.inbox, JSON.stringify({ type: "done", proofRef }));
    return { ok: sent.accepted, tx: tx.hash, reason: sent.reason };
  }

  // ------------------------------------------------------------------ chain

  private chain(): Chain {
    if (this.chainImpl) return this.chainImpl;
    if (simulate(this.env)) {
      const t = timings(this.env);
      const store = { get: <T>(k: string) => this.get<T>(k), put: (k: string, v: unknown) => this.put(k, v) };
      const resolve = (name: string, rail: Rail) => {
        const label = labelOf(this.env, name);
        const h = label ? fixtureHelper(this.env, label, this.origin()) : null;
        return h?.addresses[rail];
      };
      this.chainImpl = new SimChain(store, resolve, { checked: t.coolOff, unchecked: t.coolOffUnchecked });
    } else {
      this.chainImpl = makeRealChain(this.env);
    }
    return this.chainImpl;
  }

  /** One transaction at a time per key, so two alarms never reuse a nonce. */
  private serial<T>(key: string, f: () => Promise<T>): Promise<T> {
    const prev = this.sendQueues.get(key) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(f);
    this.sendQueues.set(key, next);
    return next;
  }

  /** The Worker version this object is running, and the phone vault deploy times it was built with. */
  async builtWith(): Promise<{ version: string | null; deployments: Record<string, string | null> }> {
    const out: Record<string, string | null> = {};
    for (const rail of ["sepolia", "hedera"] as Rail[]) out[rail] = deployments[rail]?.deployedAt ?? null;
    return { version: this.env.CF_VERSION_METADATA?.id ?? null, deployments: out };
  }

  async chainMode(): Promise<"simulated" | "real"> {
    return this.chain().mode;
  }

  async railConfig(rail: Rail): Promise<RailConfig | null> {
    try {
      return this.chain().config(rail);
    } catch {
      return null;
    }
  }

  async wallet(rail: Rail, vault: Hex): Promise<WalletRaw> {
    return this.chain().wallet(rail, vault);
  }

  async quote(rail: Rail, shortfall: bigint): Promise<bigint> {
    return this.chain().quote(rail, shortfall);
  }

  async setApprovalKey(rail: Rail, vault: Hex, qx: Hex, qy: Hex): Promise<TxResult> {
    return this.serial(`9:${rail}`, () => this.chain().setApprovalKey(rail, vault, qx, qy));
  }

  async fundTask(rail: Rail, vault: Hex, t: TaskRequest, approval: Hex, always = false): Promise<FundResult> {
    return this.serial(`1:${rail}`, () => this.chain().fundTask(rail, vault, t, approval, always));
  }

  async getTask(rail: Rail, taskId: Hex): Promise<EscrowTask | null> {
    return this.chain().getTask(rail, taskId);
  }

  async reportDone(rail: Rail, helperKey: number, taskId: Hex, proofHash: Hex): Promise<TxResult> {
    return this.serial(`${helperKey}:${rail}`, () => this.chain().reportDone(rail, helperKey, taskId, proofHash));
  }

  async proposeRelease(rail: Rail, taskId: Hex, checked: boolean): Promise<TxResult> {
    return this.serial(`2:${rail}`, () => this.chain().proposeRelease(rail, taskId, checked));
  }

  async proposeRefund(rail: Rail, taskId: Hex): Promise<TxResult> {
    return this.serial(`2:${rail}`, () => this.chain().proposeRefund(rail, taskId));
  }

  async settle(rail: Rail, taskId: Hex): Promise<SettleResult> {
    return this.serial(`2:${rail}`, () => this.chain().settle(rail, taskId));
  }

  async resetSim(vaults: { rail: Rail; address: string }[] = []): Promise<void> {
    const c = this.chain();
    if (c instanceof SimChain) c.reset(vaults);
    this.put("clockOffset", 0);
  }

  // ------------------------------------------------------------------ log

  async logSubmit(entry: LogEntry): Promise<{ ok: boolean; sequence?: number; detail?: string }> {
    const res = await lanes.submitEntry(this.env, entry);
    if (res.ok && (simulate(this.env) || !this.env.LOG_TOPIC_ID)) {
      this.sql.exec(`INSERT INTO simlog (j, at) VALUES (?, ?)`, JSON.stringify(entry), new Date().toISOString());
    }
    return res;
  }

  async logRead(limit = 50): Promise<(LogEntry & { sequence: number; consensusAt: string })[]> {
    if (simulate(this.env) || !this.env.LOG_TOPIC_ID) {
      return this.sql
        .exec<{ seq: number; j: string; at: string }>(`SELECT seq, j, at FROM simlog ORDER BY seq DESC LIMIT ?`, limit)
        .toArray()
        .map((r) => ({ ...(JSON.parse(r.j) as LogEntry), sequence: r.seq, consensusAt: r.at }));
    }
    return lanes.readEntries(this.env, limit);
  }

  // ------------------------------------------------------------------ misc

  async helperRail(name: string): Promise<Rail | null> {
    try {
      return helperRail(await this.helper(name));
    } catch {
      return null;
    }
  }
}

// The Runtime Durable Object: one per user (plus one "demo" runtime with no phone).
// It wakes on one alarm and moves each task one step, deciding only from stored state and the chain.
import { DurableObject } from "cloudflare:workers";
import { addressUrl, chainId, constants, nativeDecimals, nativeSymbol, simulate, timings, txUrl, ZERO_TASK } from "./config";
import { helperRail } from "./directory";
import type { Env, Rail } from "./env";
import type { InboxBody } from "./inbox";
import type { LogEntry } from "./lanes";
import type { HelperView, RfqBody } from "./market";
import { formatFixed, fromUnits, isAmount, randomHex, randomToken, say, toUnits } from "./money";
import { marketStub } from "./stubs";
import { approvalMessage, normalizeSignature } from "./chain/approval";
import type { Hex, WalletRaw } from "./chain/types";
import { chooseBid, decideFunding, weighEvidence, writeLine, type BidFacts } from "./ai/decide";
import type { ApprovalRequest, FeedEvent, FeedType, Helper, Item, P256Key, Plan, Task } from "./types";

type TaskRec = Task & {
  inbox: string;
  bidWindowEndsAt: number; // real ms
  bidRounds: number;
  helperName?: string;
  helperAddress?: string;
  vault?: Hex;
  approval?: { request: ApprovalRequest; signature?: string; declined?: boolean };
  waits: number;
  funding_inflight?: boolean;
  doneProof?: string;
  reportedAt?: number;
  confirmation?: { biller: string; amount: string; referenceMatches: boolean };
  resumeWithPhone?: boolean;
  /** The server held this while the phone was off, so the user approves it by hand, in their own time. */
  userDecides?: boolean;
  forced?: boolean;
  approvalRetries?: number;
  settleNoted?: boolean;
  evidence?: { verdict: "matches" | "does_not_match" | "unclear"; reason: string };
};

type Kind = "phone" | "demo";

const ACTIVE = new Set(["posted", "chosen", "funded", "reported", "proposed"]);
const DAY = 24 * 3600_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function itemNoun(item: Item | undefined, fallback: string): string {
  const t = (item?.title ?? fallback).trim();
  return t ? t.charAt(0).toLowerCase() + t.slice(1) : "bill";
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export class Runtime extends DurableObject<Env> {
  private sql: SqlStorage;
  private offset = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, j TEXT NOT NULL, created INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS feed (seq INTEGER PRIMARY KEY, j TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS logq (id INTEGER PRIMARY KEY AUTOINCREMENT, j TEXT NOT NULL, wake INTEGER NOT NULL DEFAULT -1)`);
  }

  // ================================================================== storage helpers

  private get<T>(k: string): T | undefined {
    const row = this.sql.exec<{ v: string }>(`SELECT v FROM kv WHERE k = ?`, k).toArray()[0];
    return row ? (JSON.parse(row.v) as T) : undefined;
  }

  private put(k: string, v: unknown): void {
    this.sql.exec(`INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, k, JSON.stringify(v));
  }

  private tasks(): TaskRec[] {
    return this.sql
      .exec<{ j: string }>(`SELECT j FROM tasks ORDER BY created`)
      .toArray()
      .map((r) => JSON.parse(r.j) as TaskRec);
  }

  private task(id: string): TaskRec | undefined {
    const r = this.sql.exec<{ j: string }>(`SELECT j FROM tasks WHERE id = ?`, id).toArray()[0];
    return r ? (JSON.parse(r.j) as TaskRec) : undefined;
  }

  private async saveTask(t: TaskRec): Promise<void> {
    this.sql.exec(
      `INSERT INTO tasks (id, j, created) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET j = excluded.j`,
      t.id,
      JSON.stringify(t),
      Date.now(),
    );
    await this.pushToMarket(t).catch(() => undefined);
  }

  private items(): Item[] {
    return this.get<Item[]>("items") ?? [];
  }

  private setItemStatus(itemId: string, status: Item["status"]): void {
    const items = this.items();
    const it = items.find((i) => i.id === itemId);
    if (it && it.status !== status) {
      it.status = status;
      this.put("items", items);
    }
  }

  private plan(): Plan {
    return this.get<Plan>("plan")!;
  }

  private kind(): Kind {
    return this.get<Kind>("kind") ?? "phone";
  }

  private id(): string {
    return this.get<string>("id") ?? "unknown";
  }

  private clock(): number {
    return Date.now() + this.offset;
  }

  private async refreshClock(): Promise<void> {
    try {
      this.offset = await marketStub(this.env).clockOffset();
    } catch {
      /* keep the last one */
    }
  }

  private vault(rail: Rail): Hex | null {
    const v = this.get<Record<Rail, Hex | null>>("vaults");
    return v?.[rail] ?? null;
  }

  // ================================================================== feed and log

  private emit(type: FeedType, line: string, extra: { taskId?: string; itemId?: string; data?: Record<string, unknown> } = {}): FeedEvent {
    const seq = (this.get<number>("seq") ?? 0) + 1;
    this.put("seq", seq);
    const ev: FeedEvent = { seq, at: new Date(this.clock()).toISOString(), type, line, ...extra };
    const text = JSON.stringify(ev, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
    this.sql.exec(`INSERT INTO feed (seq, j) VALUES (?, ?)`, seq, text);
    this.sql.exec(`DELETE FROM feed WHERE seq <= ?`, seq - 500);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(text);
      } catch {
        /* closed */
      }
    }
    return ev;
  }

  private queueLog(e: Omit<LogEntry, "v" | "at">): void {
    const entry: LogEntry = { v: 1, at: new Date(this.clock()).toISOString(), ...e };
    if (entry.reason) entry.reason = entry.reason.slice(0, 240);
    if (!entry.tx) delete entry.tx;
    this.sql.exec(`INSERT INTO logq (j) VALUES (?)`, JSON.stringify(entry));
  }

  /** Sends queued entries. A failed one stays for the next wake, and is never sent twice within one wake. */
  private async drainLog(wake: number): Promise<void> {
    const rows = this.sql.exec<{ id: number; j: string }>(`SELECT id, j FROM logq WHERE wake <> ? ORDER BY id LIMIT 20`, wake).toArray();
    for (const r of rows) {
      this.sql.exec(`UPDATE logq SET wake = ? WHERE id = ?`, wake, r.id);
      try {
        const res = await marketStub(this.env).logSubmit(JSON.parse(r.j));
        if (res.ok) this.sql.exec(`DELETE FROM logq WHERE id = ?`, r.id);
      } catch {
        /* stays queued */
      }
    }
  }

  private async pushToMarket(t: TaskRec): Promise<void> {
    const pub = this.publicTask(t);
    const { itemId: _omit, ...noItem } = pub;
    let view: HelperView | null = null;
    if (t.chosen && t.helperName && t.rail && t.state !== "chosen" && t.state !== "held" && t.state !== "declined") {
      const label = t.helperName.split(".")[0];
      const item = this.items().find((i) => i.id === t.itemId);
      view = {
        taskId: t.id, label, title: t.title, reference: item?.reference ?? "", amount: t.amount, fee: t.chosen.fee,
        deadline: t.deadline, state: t.state, rail: t.rail, inbox: t.inbox,
      };
    }
    await marketStub(this.env).upsertTask(this.id(), noItem, view);
  }

  private publicTask(t: TaskRec): Task {
    return {
      id: t.id, itemId: t.itemId, rail: t.rail, state: t.state, title: t.title, category: t.category, amount: t.amount,
      maxFee: t.maxFee, deadline: t.deadline, bids: t.bids, chosen: t.chosen, funding: t.funding, settleableAt: t.settleableAt,
      byServerAlone: t.byServerAlone,
      ...(t.createdAt ? { createdAt: t.createdAt } : {}),
    };
  }

  // ================================================================== setup (RPC from the Worker)

  async create(input: {
    id: string;
    token: string;
    kind: Kind;
    origin: string;
    plan: Plan;
    items: Item[];
    phone: { approvalKey: P256Key; userKey?: P256Key } | null;
    vaults: Record<Rail, Hex | null>;
  }): Promise<void> {
    this.put("id", input.id);
    this.put("token", input.token);
    this.put("kind", input.kind);
    this.put("origin", input.origin);
    this.put("plan", input.plan);
    this.put("items", input.items.map((i) => ({ ...i, status: i.status ?? "open" })));
    this.put("phone", input.phone);
    this.put("vaults", input.vaults);
    this.put("darkState", input.kind === "demo");
    this.put("alone", input.kind === "demo");
    await this.refreshClock();
    this.markAlive();
    await this.ctx.storage.setAlarm(Date.now() + 1000);
  }

  /** Wake soon: the demo clock moved, or something else changed outside. */
  async poke(): Promise<void> {
    if (await this.exists()) await this.wakeSoon();
  }

  async exists(): Promise<boolean> {
    return this.get<string>("id") !== undefined;
  }

  // ================================================================== HTTP (forwarded by the Worker)

  async fetch(request: Request): Promise<Response> {
    if (!(await this.exists())) return json({ error: "no such runtime" }, 404);
    const url = new URL(request.url);
    const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "") || url.searchParams.get("token") || "";
    if (token !== this.get<string>("token")) return json({ error: "unauthorized" }, 401);
    await this.refreshClock();
    const path = url.pathname.replace(/^\/v1\/runtimes\/[^/]+/, "") || "/";
    const method = request.method;

    if (path === "/feed") {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return json({ error: "expected a WebSocket" }, 426);
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      const rows = this.sql.exec<{ j: string }>(`SELECT j FROM feed ORDER BY seq DESC LIMIT 100`).toArray().reverse();
      for (const r of rows) pair[1].send(r.j);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    const body = method === "GET" ? {} : ((await request.json().catch(() => ({}))) as Record<string, unknown>);

    if (method === "GET" && path === "/") return json(await this.view());
    if (method === "PUT" && path === "/sync") return json(await this.sync(body));
    if (method === "POST" && path === "/heartbeat") return json(await this.heartbeat());
    if (method === "POST" && path === "/dark-state") return json(await this.darkState(Boolean(body.on)));
    if (method === "POST" && path === "/approvals") return this.approval(body);
    if (method === "POST" && path === "/confirmations") return json(await this.confirmation(body));
    if (method === "POST" && path === "/reset") return json(await this.reset());
    return json({ error: "not found" }, 404);
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (message === "ping") ws.send("pong");
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code, "bye");
    } catch {
      /* already closed */
    }
  }

  private async view() {
    const wallet: Record<string, unknown> = {};
    for (const rail of ["sepolia", "hedera"] as Rail[]) {
      const v = this.vault(rail);
      if (!v) {
        wallet[rail] = null;
        continue;
      }
      try {
        const w = await marketStub(this.env).wallet(rail, v);
        wallet[rail] = walletView(rail, w);
      } catch (err) {
        wallet[rail] = { error: `could not read the vault: ${err instanceof Error ? err.message : String(err)}` };
      }
    }
    return {
      plan: this.plan(),
      items: this.items(),
      tasks: this.tasks().map((t) => this.publicTask(t)),
      darkState: this.get<boolean>("darkState") ?? false,
      alone: this.get<boolean>("alone") ?? false,
      lastHeartbeatAt: new Date(this.get<number>("lastHeartbeatAt") ?? Date.now()).toISOString(),
      now: new Date(this.clock()).toISOString(),
      wallet,
    };
  }

  private async sync(body: Record<string, unknown>) {
    if (body.plan && typeof body.plan === "object") this.put("plan", body.plan);
    if (Array.isArray(body.items)) {
      const old = new Map(this.items().map((i) => [i.id, i]));
      const items = (body.items as Item[]).map((i) => {
        const prev = old.get(i.id);
        // the runtime owns the status of an item it is working on
        return { ...i, status: prev && prev.status !== "open" ? prev.status : i.status ?? "open" };
      });
      this.put("items", items);
    }
    this.markAlive();
    await this.wakeSoon();
    return { ok: true };
  }

  /** The phone is alive. Heartbeats are measured on the runtime's clock, so record the clock's "now". */
  private markAlive(): void {
    this.put("lastHeartbeatAt", this.clock());
  }

  private async heartbeat() {
    this.markAlive();
    if (this.get<boolean>("alone") && this.kind() === "phone") {
      this.put("alone", false);
      const held = this.tasks().filter((t) => t.state === "held" && t.chosen);
      const line = held.length
        ? `Welcome back. I kept ${held.length === 1 ? "one thing" : `${held.length} things`} for you to look at.`
        : "Welcome back. Everything I did while you were away is below.";
      this.emit("continuation.ended", line);
      this.queueLog({ task: ZERO_TASK, step: "continuation.ended", decision: "phone", reason: "The phone is back, so approvals go to it again." });
      for (const t of held) {
        t.state = "chosen";
        t.resumeWithPhone = true;
        t.userDecides = true;
        t.waits = 0;
        await this.saveTask(t);
      }
      await this.wakeSoon();
    }
    return { ok: true };
  }

  private async darkState(on: boolean) {
    this.markAlive();
    const was = this.get<boolean>("darkState") ?? false;
    this.put("darkState", on);
    if (on && !was) {
      this.emit("note", "I'm keeping an eye on your essentials.");
    } else if (!on && was) {
      this.put("alone", false);
      this.emit("note", "Glad you're back. I'll stop starting new tasks.");
    }
    await this.wakeSoon();
    return { ok: true };
  }

  private async approval(body: Record<string, unknown>): Promise<Response> {
    this.markAlive();
    const requestId = String(body.requestId ?? "");
    const t = this.tasks().find((x) => x.approval?.request.requestId === requestId);
    if (!t || !t.approval) return json({ ok: false, error: "no such request" }, 404);
    if (t.approval.signature || t.approval.declined) return json({ ok: true });
    if (body.declined === true) {
      t.approval.declined = true;
    } else {
      try {
        t.approval.signature = normalizeSignature(String(body.signature ?? ""));
      } catch (err) {
        return json({ ok: false, error: err instanceof Error ? err.message : "bad signature" }, 400);
      }
    }
    await this.saveTask(t);
    await this.wakeSoon();
    return json({ ok: true });
  }

  private async confirmation(body: Record<string, unknown>) {
    this.markAlive();
    const biller = String(body.biller ?? "").trim();
    const amount = String(body.amount ?? "").trim();
    const reference = String(body.reference ?? "").trim();
    const items = this.items();
    for (const t of this.tasks()) {
      if (!["funded", "reported", "proposed"].includes(t.state)) continue;
      const item = items.find((i) => i.id === t.itemId);
      if (!item) continue;
      const sameBiller = !!item.biller && item.biller.toLowerCase() === biller.toLowerCase();
      const sameAmount = isAmount(amount) && toUnits(amount) === toUnits(t.amount);
      if (sameBiller && sameAmount) {
        t.confirmation = { biller, amount, referenceMatches: !item.reference || item.reference === reference };
        await this.saveTask(t);
        this.emit("note", `Thanks. That looks like the ${itemNoun(item, "bill")} confirmation.`, { taskId: t.id, itemId: t.itemId });
        await this.wakeSoon();
        return { ok: true, matchedTaskId: t.id };
      }
    }
    return { ok: true };
  }

  private async reset() {
    this.sql.exec(`DELETE FROM tasks`);
    this.sql.exec(`DELETE FROM feed`);
    this.sql.exec(`DELETE FROM logq`);
    this.put("items", this.items().map((i) => ({ ...i, status: "open" })));
    this.put("darkState", this.kind() === "demo");
    this.put("alone", this.kind() === "demo");
    this.put("lastHeartbeatAt", this.clock());
    const market = marketStub(this.env);
    await market.dropRuntimeTasks(this.id());
    // The demo clock goes back to real time, and the simulated chain to its starting balances.
    if (this.kind() === "phone") {
      const v = this.get<Record<Rail, Hex | null>>("vaults") ?? { sepolia: null, hedera: null };
      await market.resetSim(
        (["sepolia", "hedera"] as Rail[]).filter((r) => v[r]).map((r) => ({ rail: r, address: v[r] as string })),
      );
    }
    await this.refreshClock();
    this.put("lastHeartbeatAt", this.clock());
    this.emit("note", "Starting fresh.");
    return { ok: true };
  }

  private async wakeSoon(): Promise<void> {
    const current = await this.ctx.storage.getAlarm();
    const at = Date.now() + 200;
    if (current === null || current > at) await this.ctx.storage.setAlarm(at);
  }

  // ================================================================== RPC from the inbox and the demo routes

  async submit(taskId: string, from: string, body: InboxBody): Promise<{ accepted: boolean; reason?: string }> {
    await this.refreshClock();
    const t = this.task(taskId);
    if (!t) return { accepted: false, reason: "unknown task" };
    const label = from.split(".")[0];
    const helperNice = cap(label);
    if (body.type === "bid") {
      if (t.state !== "posted") return { accepted: false, reason: "bidding is closed" };
      if (t.bids.some((b) => b.helper === from)) return { accepted: false, reason: "already bid" };
      if (!isAmount(body.fee) || !Number.isFinite(Number(body.turnaroundHours))) return { accepted: false, reason: "bad bid" };
      const rail = await marketStub(this.env).helperRail(from);
      if (!rail) return { accepted: false, reason: "your name has no payment preference" };
      // re-read after the await: another bid may have landed meanwhile
      const cur = this.task(taskId)!;
      if (cur.state !== "posted") return { accepted: false, reason: "bidding is closed" };
      if (cur.bids.some((b) => b.helper === from)) return { accepted: false, reason: "already bid" };
      const bid = { helper: from, fee: fromUnits(toUnits(body.fee)), turnaroundHours: Number(body.turnaroundHours), rail, at: new Date(this.clock()).toISOString() };
      cur.bids.push(bid);
      await this.saveTask(cur);
      this.emit("bid.received", `${helperNice} offered to do it for ${say(bid.fee)}.`, { taskId: cur.id, itemId: cur.itemId, data: bid });
      return { accepted: true };
    }
    if (t.chosen?.helper !== from) return { accepted: false, reason: "you are not the chosen helper" };
    if (body.type === "done") {
      if (t.state !== "funded") return { accepted: false, reason: `task is ${t.state}` };
      t.doneProof = String(body.proofRef ?? "").slice(0, 200) || "done";
      await this.saveTask(t);
      await this.wakeSoon();
      return { accepted: true };
    }
    if (body.type === "cancel") {
      if (t.state !== "funded") return { accepted: false, reason: `task is ${t.state}` };
      t.doneProof = undefined;
      (t as TaskRec & { cancelled?: boolean }).cancelled = true;
      await this.saveTask(t);
      this.emit("note", `${helperNice} can't do this one after all. I'll get the money back.`, { taskId: t.id, itemId: t.itemId });
      await this.wakeSoon();
      return { accepted: true };
    }
    // a message: shown as a note, never passed on as an instruction, never logged
    this.emit("note", `${helperNice} sent you a message.`, { taskId: t.id, itemId: t.itemId, data: { text: String(body.text ?? "").slice(0, 500) } });
    return { accepted: true };
  }

  /** The demo runtime gets a new bill and acts on it at once. */
  async demoItem(item: Item): Promise<string> {
    await this.refreshClock();
    const items = this.items();
    items.push(item);
    this.put("items", items);
    const t = await this.postTask(item);
    await this.wakeSoon();
    return t.id;
  }

  /** Sends a held task to the vault anyway, with no phone approval, so the vault's refusal can be seen. */
  async force(taskId: string): Promise<{ ok: boolean; tx?: string; reverted?: boolean; explorerUrl?: string; detail?: string; reason?: string }> {
    await this.refreshClock();
    const t = this.task(taskId);
    if (!t) return { ok: false, reason: "unknown task" };
    if (t.state !== "held" || !t.chosen || !t.rail || !t.helperName || !t.helperAddress) return { ok: false, reason: "only a held task with a chosen helper can be forced" };
    const vault = this.vault(t.rail);
    if (!vault) return { ok: false, reason: "no vault on that rail" };
    // This route is open, so it must never be able to move money. Only a task the vault is certain to
    // refuse may be sent: one over the vault's own limit for acting alone. A task held for another
    // reason (a shortfall, a declined approval) stays held whatever anyone asks.
    const total = toUnits(t.amount) + toUnits(t.chosen.fee);
    const w = await marketStub(this.env).wallet(t.rail, vault);
    if (total <= w.caps.server.perTask) return { ok: false, reason: "only a task over the limit for acting alone can be forced" };
    const req = await this.taskRequest(t, 0n);
    this.emit("note", "Sending the held task to the vault anyway, to show the limit is enforced on-chain.", { taskId: t.id, itemId: t.itemId });
    const res = await marketStub(this.env).fundTask(t.rail, vault, req, "0x", true);
    const url = res.hash ? txUrl(t.rail, res.hash) : "";
    if (res.hash) this.emit("tx.sent", "Sent to the vault without your approval.", { taskId: t.id, itemId: t.itemId, data: { what: "force", rail: t.rail, hash: res.hash, explorerUrl: url } });
    this.emit(
      "tx.confirmed",
      res.reverted ? "The vault refused it, as it should. Your limit held." : "The vault accepted it.",
      { taskId: t.id, itemId: t.itemId, data: { what: "force", rail: t.rail, hash: res.hash, explorerUrl: url, reverted: res.reverted, detail: res.detail } },
    );
    this.queueLog({
      task: t.id, step: res.reverted ? "funding.refused" : "funding.sent", rail: t.rail, tier: "server", tx: res.hash,
      decision: "fund", reason: res.reverted ? `Forced send for the demo. The vault refused it: ${res.detail ?? "reverted"}.` : "Forced send for the demo.",
      facts: { need: fromUnits(toUnits(t.amount) + toUnits(t.chosen.fee)) },
    });
    t.forced = true;
    if (!res.reverted) {
      t.state = "funded";
      t.funding = { decision: "fund", reason: "Forced for the demo.", tier: "server", tx: res.hash, explorerUrl: url };
    }
    await this.saveTask(t);
    await this.drainLog(-2);
    return { ok: true, tx: res.hash, reverted: res.reverted, explorerUrl: url, detail: res.detail };
  }

  // ================================================================== the alarm

  async alarm(): Promise<void> {
    if (!(await this.exists())) return;
    await this.refreshClock();
    const wake = (this.get<number>("wake") ?? 0) + 1;
    this.put("wake", wake);
    const tm = timings(this.env);
    try {
      // 1. Is the phone alive?
      if (this.kind() === "phone" && this.get<boolean>("darkState") && !this.get<boolean>("alone")) {
        const silentMs = this.clock() - (this.get<number>("lastHeartbeatAt") ?? this.clock());
        if (silentMs >= tm.silent) {
          this.put("alone", true); // set before any await, so a heartbeat arriving meanwhile wins
          const line = await writeLine(
            this.env,
            { event: "The phone has been silent, so HELD carries on alone with essential bills, inside lower limits." },
            "You've been quiet, so I'll carry on with the essentials inside your lower limits.",
          );
          if (this.get<boolean>("alone")) {
            this.emit("continuation.started", line, { data: { silentSeconds: Math.round(silentMs / 1000) } });
            this.queueLog({ task: ZERO_TASK, step: "continuation.started", decision: "server", reason: `The phone has been silent for ${Math.round(silentMs / 1000)} seconds.` });
          }
        }
      }
      // 2. Is a critical bill coming due?
      if (this.get<boolean>("darkState") && this.plan().hiring?.bills !== false) {
        const active = new Set(this.tasks().filter((t) => t.state !== "declined" && t.state !== "refunded").map((t) => t.itemId));
        for (const item of this.items()) {
          if (item.kind !== "bill" || !item.critical || item.status !== "open" || !item.amount || active.has(item.id)) continue;
          const due = item.dueAt ? Date.parse(item.dueAt) : NaN;
          if (!Number.isFinite(due) || due - this.clock() > DAY) continue;
          await this.postTask(item);
        }
      }
      // 3. One step for each open task.
      for (const t of this.tasks()) {
        if (!ACTIVE.has(t.state)) continue;
        try {
          await this.step(t.id);
        } catch (err) {
          console.log(`step ${t.id} threw: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } finally {
      await this.drainLog(wake);
      await this.ctx.storage.setAlarm(this.nextWake());
    }
  }

  private nextWake(): number {
    const tm = timings(this.env);
    let next = Date.now() + tm.baseAlarm;
    for (const t of this.tasks()) {
      if (t.state === "posted") next = Math.min(next, t.bidWindowEndsAt + 50);
      if (t.state === "proposed" && t.settleableAt) next = Math.min(next, Date.parse(t.settleableAt) + 1500);
      if (t.state === "reported" && t.reportedAt) next = Math.min(next, t.reportedAt + tm.confirmGrace + 50);
      if (t.state === "chosen" && t.approval && !t.approval.signature) next = Math.min(next, Date.parse(t.approval.request.expiresAt) + 50);
      if (t.state === "funded") next = Math.min(next, Date.now() + Math.min(tm.baseAlarm, 5000));
    }
    if (this.kind() === "phone" && this.get<boolean>("darkState") && !this.get<boolean>("alone")) {
      const at = (this.get<number>("lastHeartbeatAt") ?? this.clock()) + tm.silent - this.offset + 50;
      next = Math.min(next, at);
    }
    return Math.max(next, Date.now() + 100);
  }

  // ================================================================== posting a task

  private async postTask(item: Item): Promise<TaskRec> {
    const tm = timings(this.env);
    const id = randomHex(32);
    const inbox = randomToken(24);
    const origin = this.get<string>("origin") ?? "";
    const amount = fromUnits(toUnits(item.amount ?? "0"));
    const t: TaskRec = {
      id, itemId: item.id, state: "posted", title: `Pay ${say(amount)} to ${item.biller ?? "the biller"}`,
      category: item.category ?? "bill", amount, maxFee: fromUnits(toUnits(this.plan().caps.maxFee)),
      deadline: new Date(item.dueAt ? Date.parse(item.dueAt) : this.clock() + 2 * DAY).toISOString(),
      bids: [], byServerAlone: Boolean(this.get<boolean>("alone")), inbox, bidWindowEndsAt: Date.now() + tm.bidWindow,
      bidRounds: 1, waits: 0, createdAt: new Date(this.clock()).toISOString(),
    };
    const market = marketStub(this.env);
    await market.registerInbox(inbox, this.id(), id);
    await this.saveTask(t);
    this.setItemStatus(item.id, "in_progress");
    const noun = itemNoun(item, "bill");
    this.emit("task.posted", `Your ${noun} is due soon, so I'm asking helpers to pay it.`, {
      taskId: id, itemId: item.id, data: { title: t.title, amount: t.amount, maxFee: t.maxFee, deadline: t.deadline },
    });
    this.queueLog({ task: id, step: "task.posted", facts: { amount: t.amount, maxFee: t.maxFee, deadline: t.deadline, category: t.category } });
    await this.sendRfqs(t, origin);
    return t;
  }

  private async sendRfqs(t: TaskRec, origin: string): Promise<void> {
    const market = marketStub(this.env);
    let helpers: Helper[] = [];
    try {
      helpers = (await market.helpers(origin)) as unknown as Helper[];
    } catch (err) {
      this.emit("note", "I couldn't reach the helpers just now. I'll try again shortly.", { taskId: t.id, itemId: t.itemId });
      console.log(`helpers: ${String(err)}`);
      return;
    }
    const rfq: RfqBody = {
      taskId: t.id, title: t.title, category: t.category, amount: t.amount, maxFee: t.maxFee, deadline: t.deadline,
      inbox: `${origin}/v1/inbox/${t.inbox}`,
    };
    await Promise.all(
      helpers.map(async (h) => {
        if (!h.endpoint) return;
        const m = h.endpoint.match(/\/v1\/helpers\/([a-z0-9-]+)\/rfq$/);
        try {
          if (m) await market.rfq(m[1], rfq);
          else await fetch(h.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(rfq) });
        } catch (err) {
          console.log(`rfq to ${h.name}: ${String(err)}`);
        }
      }),
    );
  }

  // ================================================================== one step

  private async step(taskId: string): Promise<void> {
    const t = this.task(taskId);
    if (!t) return;
    switch (t.state) {
      case "posted":
        return this.stepPosted(t);
      case "chosen":
        return this.stepChosen(t);
      case "funded":
        return this.stepFunded(t);
      case "reported":
        return this.stepReported(t);
      case "proposed":
        return this.stepProposed(t);
    }
  }

  private tier(): "phone" | "server" {
    return this.kind() === "demo" || this.get<boolean>("alone") ? "server" : "phone";
  }

  private async stepPosted(t: TaskRec): Promise<void> {
    if (Date.now() < t.bidWindowEndsAt) return;
    const item = this.items().find((i) => i.id === t.itemId);
    const deadline = Date.parse(t.deadline);
    if (t.bids.length === 0) {
      if (this.clock() > deadline || t.bidRounds >= 3) {
        t.state = "held";
        t.funding = { decision: "hold", reason: "No helper could take it in time." };
        await this.saveTask(t);
        this.setItemStatus(t.itemId, "held");
        this.emit("funding.held", `No helper could take your ${itemNoun(item, "bill")} in time. I'll keep it for you.`, {
          taskId: t.id, itemId: t.itemId, data: { reason: t.funding.reason, amount: t.amount },
        });
        this.queueLog({ task: t.id, step: "funding.held", decision: "hold", reason: t.funding.reason });
        return;
      }
      t.bidRounds += 1;
      t.bidWindowEndsAt = Date.now() + timings(this.env).bidWindow;
      await this.saveTask(t);
      await this.sendRfqs(t, this.get<string>("origin") ?? "");
      return;
    }

    // gather the facts
    const market = marketStub(this.env);
    const tier = this.tier();
    const facts: BidFacts[] = [];
    const helperByName = new Map<string, Helper>();
    for (const b of t.bids) {
      let h: Helper | null = null;
      try {
        h = (await market.helper(b.helper)) as unknown as Helper;
        helperByName.set(b.helper, h);
      } catch {
        /* unreadable name */
      }
      const rail = h ? helperRail(h) ?? b.rail : b.rail;
      const vault = this.vault(rail);
      const addr = h?.addresses[rail];
      const total = toUnits(t.amount) + toUnits(b.fee);
      let railNote = "";
      let canFund = Boolean(vault && addr);
      if (!vault) railNote = "No vault on this rail.";
      else if (!addr) railNote = "The helper has no address on this rail.";
      else {
        try {
          const w = await market.wallet(rail, vault);
          const per = tier === "phone" ? w.caps.phone.perTask : w.caps.server.perTask;
          railNote = total <= per ? `Inside the ${tier} per-task limit on ${rail}.` : `Over the ${tier} per-task limit on ${rail}; it would be held for the person.`;
        } catch {
          railNote = "The vault could not be read just now.";
        }
      }
      facts.push({
        helper: b.helper, fee: b.fee, turnaroundHours: b.turnaroundHours, rail, record: h?.record ?? null,
        fitsDeadline: this.clock() + b.turnaroundHours * 3600_000 <= deadline, railCanFund: canFund, railNote,
      });
    }
    const outcome = await chooseBid(this.env, {
      task: { title: t.title, amount: t.amount, maxFee: t.maxFee, hoursToDeadline: Math.round(((deadline - this.clock()) / 3600_000) * 10) / 10 },
      bids: facts,
    });
    const fresh = this.task(t.id)!;
    if (fresh.state !== "posted") return; // somebody else moved it
    if (!outcome.ok) {
      fresh.state = "held";
      fresh.funding = { decision: "hold", reason: outcome.reason };
      await this.saveTask(fresh);
      this.setItemStatus(fresh.itemId, "held");
      this.emit("funding.held", `I couldn't settle on a helper for your ${itemNoun(item, "bill")}. I'll wait for you.`, {
        taskId: fresh.id, itemId: fresh.itemId, data: { reason: outcome.reason, amount: fresh.amount },
      });
      this.queueLog({ task: fresh.id, step: "funding.held", decision: "hold", reason: outcome.reason });
      return;
    }
    const bid = facts.find((f) => f.helper === outcome.helper)!;
    const h = helperByName.get(bid.helper);
    fresh.state = "chosen";
    fresh.rail = bid.rail;
    fresh.chosen = { helper: bid.helper, fee: bid.fee, reason: outcome.reason };
    fresh.helperName = bid.helper;
    fresh.helperAddress = h?.addresses[bid.rail];
    fresh.vault = this.vault(bid.rail) ?? undefined;
    await this.saveTask(fresh);
    const nice = cap(bid.helper.split(".")[0]);
    const fallback = `${nice} will pay your ${itemNoun(item, "bill")} for ${say(bid.fee)}.`;
    const line = await writeLine(this.env, { event: "helper chosen", helper: nice, bill: itemNoun(item, "bill"), fee: say(bid.fee) }, fallback);
    this.emit("bid.chosen", line, {
      taskId: fresh.id, itemId: fresh.itemId, data: { helper: bid.helper, fee: bid.fee, reason: outcome.reason, rail: bid.rail },
    });
    this.queueLog({
      task: fresh.id, step: "bid.chosen", rail: bid.rail, decision: bid.helper, reason: outcome.reason,
      facts: Object.fromEntries(facts.map((f) => [f.helper.split(".")[0], `${f.fee} ${f.turnaroundHours}h ${f.rail}${f.fitsDeadline ? "" : " late"}`])),
    });
    // go straight on to the funding decision in the same wake
    await this.stepChosen(fresh);
  }

  private async taskRequest(t: TaskRec, maxIn: bigint) {
    return {
      taskId: t.id as Hex,
      helperName: t.helperName!,
      helper: t.helperAddress as Hex,
      amount: toUnits(t.amount),
      fee: toUnits(t.chosen!.fee),
      deadline: BigInt(Math.floor(Date.parse(t.deadline) / 1000)),
      maxIn,
    };
  }

  private spentThisWeek(tier: "phone" | "server"): bigint {
    const weekAgo = this.clock() - 7 * DAY;
    let sum = 0n;
    for (const t of this.tasks()) {
      if (!t.funding?.tx || t.forced || !t.chosen) continue;
      if (!["funded", "reported", "proposed", "settled"].includes(t.state)) continue;
      if (tier === "server" && t.funding.tier !== "server") continue;
      if (Date.parse(t.deadline) < weekAgo) continue;
      sum += toUnits(t.amount) + toUnits(t.chosen.fee);
    }
    return sum;
  }

  private async stepChosen(t: TaskRec): Promise<void> {
    if (!t.chosen || !t.rail || !t.helperName) return;
    const item = this.items().find((i) => i.id === t.itemId);
    const noun = itemNoun(item, "bill");
    const tier = this.tier();
    const market = marketStub(this.env);
    const vault = this.vault(t.rail);
    if (!vault || !t.helperAddress) {
      await this.hold(t, "There is no vault or payout address on that rail.", `I can't fund your ${noun} on that rail. I'll wait for you.`);
      return;
    }

    // a phone approval in flight
    if (t.approval) {
      const a = t.approval;
      if (a.signature) {
        await this.fund(t, "phone", a.signature as Hex, BigInt(a.request.maxIn));
        return;
      }
      if (a.declined) {
        t.state = "declined";
        t.approval = undefined;
        t.funding = { decision: "decline", reason: "You declined it.", tier: "phone" };
        await this.saveTask(t);
        this.setItemStatus(t.itemId, "open");
        this.emit("note", `Okay, I won't pay your ${noun}.`, { taskId: t.id, itemId: t.itemId });
        return;
      }
      if (Date.now() < Date.parse(a.request.expiresAt) && tier === "phone") return; // still waiting for the phone
      t.approval = undefined; // expired, or the phone has gone quiet: decide again
      await this.saveTask(t);
    }

    // a funding send that may not have finished last time
    if (t.funding_inflight) {
      const onChain = await market.getTask(t.rail, t.id as Hex).catch(() => null);
      if (onChain && onChain.state !== "None") {
        t.funding_inflight = false;
        t.state = "funded";
        await this.saveTask(t);
        return;
      }
      t.funding_inflight = false;
      await this.saveTask(t);
    }

    const total = toUnits(t.amount) + toUnits(t.chosen.fee);
    const plan = this.plan();
    const w = await market.wallet(t.rail, vault);
    const shortfall = w.usdc >= total ? 0n : total - w.usdc;
    const nativeIn = shortfall > 0n ? await market.quote(t.rail, shortfall) : 0n;
    const maxIn = shortfall > 0n ? (nativeIn * 102n) / 100n + 1n : 0n;
    const sym = nativeSymbol(t.rail);
    const dec = nativeDecimals(t.rail);
    const quoteText = shortfall > 0n ? `${formatFixed(nativeIn, dec, 6)} ${sym}` : undefined;

    const chainCaps = tier === "phone" ? w.caps.phone : w.caps.server;
    const planPerTask = toUnits(tier === "phone" ? plan.caps.perTask : plan.caps.serverPerTask);
    const perTask = chainCaps.perTask < planPerTask ? chainCaps.perTask : planPerTask;
    const weekLeftChain =
      tier === "phone"
        ? w.caps.phone.perWeek - w.spent.week
        : minB(w.caps.server.perWeek - w.spent.serverWeek, w.caps.phone.perWeek - w.spent.week);
    const dayLeftChain =
      tier === "phone" ? w.caps.phone.perDay - w.spent.day : minB(w.caps.server.perDay - w.spent.serverDay, w.caps.phone.perDay - w.spent.day);

    const factsLog: Record<string, string> = {
      need: fromUnits(total), have: fromUnits(w.usdc), shortfall: fromUnits(shortfall), weekLeft: fromUnits(maxB(weekLeftChain, 0n)),
    };
    if (quoteText) {
      factsLog.quote = quoteText;
      factsLog.maxIn = `${formatFixed(maxIn, dec, 6)} ${sym}`;
    }

    // Carrying on alone: anything over the server's per-task limit is held, never attempted.
    if (tier === "server" && total > perTask) {
      const reason = `$${fromUnits(total)} is over the $${fromUnits(perTask)} limit for acting alone, so it waits for you.`;
      const line = await writeLine(
        this.env,
        { event: "task held for the person because it is over the limit HELD may spend alone", bill: noun, total: say(total) },
        "That one is too large for me alone. I'll wait for you.",
      );
      this.emit("funding.decided", `I'll hold your ${noun} for you.`, {
        taskId: t.id, itemId: t.itemId, data: { decision: "hold", reason, rail: t.rail, tier, shortfall: fromUnits(shortfall), quote: quoteText },
      });
      this.queueLog({ task: t.id, step: "funding.decided", rail: t.rail, tier, facts: factsLog, decision: "hold", reason });
      await this.hold(t, reason, line, tier);
      return;
    }

    const outcome = await decideFunding(
      this.env,
      {
        bill: t.amount, fee: t.chosen.fee, total: fromUnits(total), rail: t.rail, tier, helper: t.helperName,
        hoursToDeadline: Math.round(((Date.parse(t.deadline) - this.clock()) / 3600_000) * 10) / 10,
        balances: { usdc: fromUnits(w.usdc), native: formatFixed(w.native, dec, 6), nativeSymbol: sym },
        quote: shortfall > 0n ? { shortfall: fromUnits(shortfall), nativeIn: quoteText!, maxIn: factsLog.maxIn } : null,
        capsLeft: {
          perTask: fromUnits(perTask), week: fromUnits(maxB(weekLeftChain, 0n)), day: fromUnits(maxB(dayLeftChain, 0n)),
          maxFee: fromUnits(minB(w.caps.maxFee, toUnits(plan.caps.maxFee))),
        },
        plan: {
          perTask: tier === "phone" ? plan.caps.perTask : plan.caps.serverPerTask,
          perWeek: tier === "phone" ? plan.caps.perWeek : plan.caps.serverPerWeek,
          weekSpentAcrossRails: fromUnits(this.spentThisWeek(tier)),
          maxFee: plan.caps.maxFee,
          swapAllowed: plan.swapAllowed !== false,
        },
        waitsSoFar: t.waits,
      },
      shortfall === 0n || maxIn <= w.native,
    );
    const fresh = this.task(t.id)!;
    if (fresh.state !== "chosen") return;
    const tierWord = tier === "phone" ? "once you approve" : "myself, inside your limits";
    const decidedLine =
      outcome.decision === "fund"
        ? `I'll fund your ${noun} ${tierWord}.`
        : outcome.decision === "wait"
          ? `I'll check the price again shortly before funding your ${noun}.`
          : outcome.decision === "hold"
            ? `I'll hold your ${noun} for you.`
            : `I'll leave your ${noun} for now.`;
    this.emit("funding.decided", decidedLine, {
      taskId: fresh.id, itemId: fresh.itemId,
      data: { decision: outcome.decision, reason: outcome.reason, rail: fresh.rail, tier, shortfall: fromUnits(shortfall), quote: quoteText },
    });
    this.queueLog({ task: fresh.id, step: "funding.decided", rail: fresh.rail, tier, facts: factsLog, decision: outcome.decision, reason: outcome.reason });
    fresh.funding = { decision: outcome.decision, reason: outcome.reason, tier, shortfall: fromUnits(shortfall) };

    if (outcome.decision === "wait") {
      fresh.waits += 1;
      await this.saveTask(fresh);
      return;
    }
    if (outcome.decision === "hold") {
      await this.hold(fresh, outcome.reason, `I'll keep your ${noun} for you to decide.`, tier);
      return;
    }
    if (outcome.decision === "decline") {
      fresh.state = "declined";
      await this.saveTask(fresh);
      this.setItemStatus(fresh.itemId, "open");
      return;
    }
    if (tier === "server") {
      await this.saveTask(fresh);
      await this.fund(fresh, "server", "0x", maxIn);
      return;
    }
    // phone tier: ask the phone, one request per rail at a time (each approval uses the vault's nonce)
    const busy = this.tasks().some((o) => o.id !== fresh.id && o.state === "chosen" && o.rail === fresh.rail && o.approval && !o.approval.declined);
    if (busy) {
      await this.saveTask(fresh);
      this.emit("note", `Your ${noun} is next in line for your approval.`, { taskId: fresh.id, itemId: fresh.itemId });
      return;
    }
    const req: ApprovalRequest = {
      requestId: randomToken(12),
      rail: fresh.rail!, chainId: chainId(fresh.rail!), vault, nonce: w.nonce.toString(), taskId: fresh.id,
      helperName: fresh.helperName!, helper: fresh.helperAddress!,
      amountUnits: toUnits(fresh.amount).toString(), feeUnits: toUnits(fresh.chosen!.fee).toString(),
      deadline: Math.floor(Date.parse(fresh.deadline) / 1000).toString(), maxIn: maxIn.toString(),
      display: {
        amount: fresh.amount, fee: fresh.chosen!.fee, swap: quoteText ? `Swap up to ${factsLog.maxIn} for ${fromUnits(shortfall)} USDC` : null,
        helper: cap(fresh.helperName!.split(".")[0]),
      },
      // A request the phone signs by itself is answered in seconds. One the user reads and taps gets
      // ten minutes, so it is not asked again, decided again and logged again while they read.
      expiresAt: new Date(Date.now() + (fresh.userDecides ? Math.max(timings(this.env).approvalTtl, 600_000) : timings(this.env).approvalTtl)).toISOString(),
    };
    fresh.approval = { request: req };
    fresh.resumeWithPhone = false;
    await this.saveTask(fresh);
    this.emit("approval.request", `Please approve ${say(total)} for your ${noun}.`, { taskId: fresh.id, itemId: fresh.itemId, data: req });
  }

  private async hold(t: TaskRec, reason: string, line: string, tier?: "phone" | "server"): Promise<void> {
    t.state = "held";
    t.approval = undefined;
    t.funding = { ...(t.funding ?? {}), decision: "hold", reason, tier };
    await this.saveTask(t);
    this.setItemStatus(t.itemId, "held");
    this.emit("funding.held", line, { taskId: t.id, itemId: t.itemId, data: { reason, amount: t.amount } });
    this.queueLog({ task: t.id, step: "funding.held", rail: t.rail, tier, decision: "hold", reason });
  }

  private async fund(t: TaskRec, tier: "phone" | "server", approval: Hex, maxIn: bigint): Promise<void> {
    const market = marketStub(this.env);
    const vault = this.vault(t.rail!)!;
    const item = this.items().find((i) => i.id === t.itemId);
    const noun = itemNoun(item, "bill");
    const req = await this.taskRequest(t, maxIn);
    t.funding_inflight = true;
    await this.saveTask(t);
    const res = await market.fundTask(t.rail!, vault, req, approval);
    const url = res.hash ? txUrl(t.rail!, res.hash) : "";
    const total = toUnits(t.amount) + toUnits(t.chosen!.fee);
    if (res.hash) {
      this.emit("tx.sent", `The money for your ${noun} is on its way to escrow.`, {
        taskId: t.id, itemId: t.itemId, data: { what: "fund", rail: t.rail, hash: res.hash, explorerUrl: url },
      });
    }
    const fresh = this.task(t.id)!;
    fresh.funding_inflight = false;
    fresh.approval = undefined;
    const sym = nativeSymbol(t.rail!);
    const sold = res.spentIn > 0n ? `${formatFixed(res.spentIn, nativeDecimals(t.rail!), 6)} ${sym}` : undefined;
    if (res.reverted && tier === "phone" && res.detail?.includes("BadApproval") && (fresh.approvalRetries ?? 0) < 3) {
      this.emit("tx.confirmed", `Your approval for the ${noun} didn't match what the vault expected, so I'll ask you again.`, {
        taskId: t.id, itemId: t.itemId, data: { what: "fund", rail: t.rail, hash: res.hash, explorerUrl: url, reverted: true, detail: res.detail },
      });
      this.queueLog({ task: t.id, step: "funding.refused", rail: t.rail, tier, tx: res.hash, decision: "wait", reason: "The vault reverted: BadApproval. A fresh approval will be requested." });
      fresh.approvalRetries = (fresh.approvalRetries ?? 0) + 1;
      fresh.state = "chosen";
      await this.saveTask(fresh);
      await this.wakeSoon();
      return;
    }
    if (res.reverted) {
      this.emit("tx.confirmed", `The vault didn't accept that one, so I'll keep your ${noun} for you.`, {
        taskId: t.id, itemId: t.itemId, data: { what: "fund", rail: t.rail, hash: res.hash, explorerUrl: url, reverted: true, detail: res.detail },
      });
      this.queueLog({ task: t.id, step: "funding.refused", rail: t.rail, tier, tx: res.hash, decision: "hold", reason: `The vault reverted: ${res.detail ?? "unknown"}.` });
      fresh.state = "held";
      fresh.funding = { decision: "hold", reason: `The vault did not accept it (${res.detail ?? "reverted"}).`, tier, tx: res.hash, explorerUrl: url };
      await this.saveTask(fresh);
      this.setItemStatus(t.itemId, "held");
      return;
    }
    this.emit("tx.confirmed", `${say(total)} for your ${noun} is now held in escrow.`, {
      taskId: t.id, itemId: t.itemId,
      data: {
        what: "fund", rail: t.rail, hash: res.hash, explorerUrl: url, reverted: false,
        detail: { shortfall: fromUnits(res.shortfall), sold: sold ?? "0", inEscrow: fromUnits(total) },
      },
    });
    this.queueLog({
      task: t.id, step: "funding.sent", rail: t.rail, tier, tx: res.hash, decision: "fund",
      facts: { inEscrow: fromUnits(total), shortfall: fromUnits(res.shortfall), ...(sold ? { sold } : {}) },
    });
    fresh.state = "funded";
    fresh.byServerAlone = tier === "server";
    fresh.funding = { ...(fresh.funding ?? { decision: "fund", reason: "" }), decision: "fund", tier, tx: res.hash, explorerUrl: url, shortfall: fromUnits(res.shortfall), sold };
    await this.saveTask(fresh);
  }

  private async stepFunded(start: TaskRec): Promise<void> {
    const market = marketStub(this.env);
    const onChain = await market.getTask(start.rail!, start.id as Hex);
    const t = this.task(start.id)!;
    if (t.state !== "funded") return;
    const item = this.items().find((i) => i.id === t.itemId);
    const noun = itemNoun(item, "bill");
    const nice = cap((t.helperName ?? "the helper").split(".")[0]);
    if (await this.adoptProposal(t, onChain)) return;
    if (onChain?.state === "Reported") {
      t.state = "reported";
      t.reportedAt = Date.now();
      await this.saveTask(t);
      this.emit("helper.done", `${nice} says your ${noun} is paid.`, {
        taskId: t.id, itemId: t.itemId, data: { helper: t.helperName, proofRef: t.doneProof ?? onChain.proofHash },
      });
      return this.stepReported(t);
    }
    const cancelled = (t as TaskRec & { cancelled?: boolean }).cancelled;
    if (onChain?.state === "Funded" && (cancelled || this.clock() > Date.parse(t.deadline))) {
      await this.propose(t, false, cancelled ? "The helper cancelled." : "The deadline passed without a report.");
    }
  }

  /** The chain already holds a proposal (a step that was cut off after sending): record it and move on. */
  private async adoptProposal(t: TaskRec, onChain: Awaited<ReturnType<ReturnType<typeof marketStub>["getTask"]>>): Promise<boolean> {
    if (!onChain || (onChain.state !== "ReleaseProposed" && onChain.state !== "RefundProposed")) return false;
    const fresh = this.task(t.id)!;
    fresh.state = "proposed";
    fresh.settleableAt = new Date(Number(onChain.settleableAt) * 1000).toISOString();
    (fresh as TaskRec & { release?: boolean }).release = onChain.state === "ReleaseProposed";
    await this.saveTask(fresh);
    this.setItemStatus(t.itemId, "settling");
    return true;
  }

  private async stepReported(t: TaskRec): Promise<void> {
    const tm = timings(this.env);
    const item = this.items().find((i) => i.id === t.itemId);
    const waitForPhone = this.kind() === "phone" && !this.get<boolean>("alone");
    if (!t.confirmation && waitForPhone && Date.now() - (t.reportedAt ?? 0) < tm.confirmGrace) return;
    const onChain = await marketStub(this.env).getTask(t.rail!, t.id as Hex);
    if (await this.adoptProposal(t, onChain)) return;
    if (t.evidence) {
      // weighed on an earlier wake; the proposal did not go through then
      const cur = this.task(t.id)!;
      if (t.evidence.verdict === "does_not_match") await this.propose(cur, false, t.evidence.reason);
      else await this.propose(cur, true, t.evidence.reason, t.evidence.verdict === "matches");
      return;
    }
    const ev = await weighEvidence(this.env, {
      task: { title: t.title, biller: item?.biller ?? "", amount: t.amount },
      helperProof: (t.doneProof ?? "").slice(0, 200),
      confirmation: t.confirmation ?? null,
    });
    const fresh = this.task(t.id)!;
    if (fresh.state !== "reported") return;
    fresh.evidence = { verdict: ev.verdict, reason: ev.reason };
    await this.saveTask(fresh);
    const line =
      ev.verdict === "matches"
        ? `The confirmation from ${item?.biller ?? "the biller"} matches.`
        : ev.verdict === "does_not_match"
          ? `The confirmation doesn't line up with the ${itemNoun(item, "bill")}, so I'll get the money back.`
          : `I couldn't check it independently, so the money waits a little longer before it's released.`;
    this.emit("evidence", line, { taskId: t.id, itemId: t.itemId, data: { verdict: ev.verdict, reason: ev.reason } });
    this.queueLog({ task: t.id, step: "evidence.weighed", rail: t.rail, decision: ev.verdict, reason: ev.reason });
    if (ev.verdict === "does_not_match") await this.propose(fresh, false, ev.reason);
    else await this.propose(fresh, true, ev.reason, ev.verdict === "matches");
  }

  private async propose(t: TaskRec, release: boolean, reason: string, checked = false): Promise<void> {
    const market = marketStub(this.env);
    const rail = t.rail!;
    const res = release ? await market.proposeRelease(rail, t.id as Hex, checked) : await market.proposeRefund(rail, t.id as Hex);
    const url = res.hash ? txUrl(rail, res.hash) : "";
    if (res.hash) this.emit("tx.sent", release ? "I've asked the escrow to release the money." : "I've asked the escrow to return the money.", {
      taskId: t.id, itemId: t.itemId, data: { what: "propose", rail, hash: res.hash, explorerUrl: url },
    });
    if (res.reverted) {
      this.emit("tx.confirmed", "The escrow didn't take that just now. I'll look again shortly.", {
        taskId: t.id, itemId: t.itemId, data: { what: "propose", rail, hash: res.hash, explorerUrl: url, reverted: true, detail: res.detail },
      });
      return;
    }
    const onChain = await market.getTask(rail, t.id as Hex);
    const settleableAt = new Date(Number(onChain?.settleableAt ?? 0n) * 1000).toISOString();
    const fresh = this.task(t.id)!;
    fresh.state = "proposed";
    fresh.settleableAt = settleableAt;
    (fresh as TaskRec & { release?: boolean }).release = release;
    await this.saveTask(fresh);
    this.setItemStatus(t.itemId, "settling");
    const nice = cap((t.helperName ?? "the helper").split(".")[0]);
    const mins = Math.max(1, Math.round((Date.parse(settleableAt) - Date.now()) / 60_000));
    const line = release
      ? `${nice} will be paid in about ${mins} minute${mins === 1 ? "" : "s"}, unless someone objects.`
      : `The money comes back to your wallet in about ${mins} minute${mins === 1 ? "" : "s"}.`;
    this.emit("settlement.proposed", line, { taskId: t.id, itemId: t.itemId, data: { release, settleableAt } });
    this.queueLog({ task: t.id, step: "settlement.proposed", rail, decision: release ? "release" : "refund", reason, tx: res.hash, facts: { settleableAt } });
  }

  private async stepProposed(t: TaskRec): Promise<void> {
    if (!t.settleableAt || Date.now() < Date.parse(t.settleableAt)) return;
    const market = marketStub(this.env);
    const rail = t.rail!;
    const onChain = await market.getTask(rail, t.id as Hex);
    const release = (t as TaskRec & { release?: boolean }).release !== false;
    let hash = "";
    let toHelper = release;
    let helperPaid = 0n;
    let commission = 0n;
    if (onChain?.state !== "Settled") {
      const res = await market.settle(rail, t.id as Hex);
      if (res.reverted) {
        if (res.detail?.includes("cooling")) return;
        const cur = this.task(t.id)!;
        if (!cur.settleNoted) {
          cur.settleNoted = true;
          await this.saveTask(cur);
          this.emit("note", "The escrow isn't ready to pay out yet. I'll keep checking.", { taskId: t.id, itemId: t.itemId, data: { detail: res.detail } });
        }
        console.log(`settle ${t.id} not done: ${res.detail}`);
        return;
      }
      hash = res.hash;
      toHelper = res.toHelper;
      helperPaid = res.toHelperAmount;
      commission = res.commission;
    } else {
      const total = toUnits(t.amount) + toUnits(t.chosen?.fee ?? "0");
      commission = release ? BigInt(constants.demo.commission) : 0n;
      helperPaid = release ? total - commission : 0n;
    }
    const fresh = this.task(t.id)!;
    fresh.state = toHelper ? "settled" : "refunded";
    await this.saveTask(fresh);
    this.setItemStatus(t.itemId, toHelper ? "done" : "open");
    const item = this.items().find((i) => i.id === t.itemId);
    const nice = cap((t.helperName ?? "the helper").split(".")[0]);
    const url = hash ? txUrl(rail, hash) : "";
    this.emit(
      "settlement.settled",
      toHelper ? `${nice} has been paid. Your ${itemNoun(item, "bill")} is done.` : "The money is back in your wallet.",
      { taskId: t.id, itemId: t.itemId, data: { toHelper, helperPaid: fromUnits(helperPaid), commission: fromUnits(commission), hash, explorerUrl: url } },
    );
    this.queueLog({
      task: t.id, step: "settlement.settled", rail, decision: toHelper ? "release" : "refund", tx: hash || undefined,
      facts: { helperPaid: fromUnits(helperPaid), commission: fromUnits(commission) },
    });
    if (toHelper && t.helperName) await market.bumpRecord(t.helperName).catch(() => undefined);
  }
}

function minB(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}
function maxB(a: bigint, b: bigint): bigint {
  return a > b ? a : b;
}

export function walletView(rail: Rail, w: WalletRaw) {
  const caps = (c: { perTask: bigint; perDay: bigint; perWeek: bigint }) => ({
    perTask: fromUnits(c.perTask), perDay: fromUnits(c.perDay), perWeek: fromUnits(c.perWeek),
  });
  return {
    usdc: fromUnits(w.usdc),
    native: formatFixed(w.native, nativeDecimals(rail), 6),
    nativeSymbol: nativeSymbol(rail),
    caps: { phone: caps(w.caps.phone), server: caps(w.caps.server), maxFee: fromUnits(w.caps.maxFee) },
    spent: { day: fromUnits(w.spent.day), week: fromUnits(w.spent.week), serverDay: fromUnits(w.spent.serverDay), serverWeek: fromUnits(w.spent.serverWeek) },
  };
}

export { addressUrl, simulate };

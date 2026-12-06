// The task log: one Hedera Consensus Service message per decision (shared/task-log.md).
// Interface frozen in shared/api.md: submitEntry, readEntries.
import "./shim"; // first: sets globalThis.window before the SDK can load (hiero-sdk-js 4856)
import { mnemonicToAccount } from "viem/accounts";
import type { Env } from "../env";
import type { LogEntry, LogStep } from "./types";

export type { LogEntry, LogStep } from "./types";

export const MIRROR = "https://testnet.mirrornode.hedera.com/api/v1";
/** HELD's server key: operator of the topic's submit key. See shared/constants.json. */
const SERVER_KEY_INDEX = 1;
const MAX_BYTES = 1000;
const MAX_REASON = 240;

const STEPS: readonly LogStep[] = [
  "task.posted",
  "bid.chosen",
  "funding.decided",
  "funding.sent",
  "funding.held",
  "funding.refused",
  "evidence.weighed",
  "settlement.proposed",
  "settlement.settled",
  "continuation.started",
  "continuation.ended",
];

export type ReadEntry = LogEntry & { sequence: number; consensusAt: string };

// ---------------------------------------------------------------------------
// Entry rules

/**
 * Builds the exact JSON that goes on the topic: known fields only, in a fixed order,
 * reason cut to 240 characters, whole message at most 1,000 bytes (UTF-8).
 */
export function encodeEntry(entry: LogEntry): { ok: true; json: string } | { ok: false; detail: string } {
  if (entry.v !== 1) return { ok: false, detail: "v must be 1" };
  if (typeof entry.task !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(entry.task))
    return { ok: false, detail: "task must be a 0x-prefixed 32-byte hex id" };
  if (!STEPS.includes(entry.step)) return { ok: false, detail: `unknown step ${String(entry.step)}` };
  if (typeof entry.at !== "string" || Number.isNaN(Date.parse(entry.at)))
    return { ok: false, detail: "at must be an ISO 8601 time" };
  if (entry.rail !== undefined && entry.rail !== "sepolia" && entry.rail !== "hedera")
    return { ok: false, detail: "rail must be sepolia or hedera" };
  if (entry.tier !== undefined && entry.tier !== "phone" && entry.tier !== "server")
    return { ok: false, detail: "tier must be phone or server" };

  let facts: Record<string, string> | undefined;
  if (entry.facts !== undefined) {
    facts = {};
    for (const [k, val] of Object.entries(entry.facts)) facts[k] = String(val);
  }

  const build = (reason: string | undefined, withFacts: boolean): string => {
    const out: Record<string, unknown> = { v: 1, task: entry.task, step: entry.step };
    if (entry.rail !== undefined) out.rail = entry.rail;
    if (entry.tier !== undefined) out.tier = entry.tier;
    if (withFacts && facts !== undefined) out.facts = facts;
    if (entry.decision !== undefined) out.decision = String(entry.decision);
    if (reason !== undefined) out.reason = reason;
    if (entry.tx !== undefined) out.tx = String(entry.tx);
    out.at = entry.at;
    return JSON.stringify(out);
  };
  const bytes = (s: string) => new TextEncoder().encode(s).length;

  let reason = entry.reason === undefined ? undefined : cut(String(entry.reason), MAX_REASON);
  let json = build(reason, true);
  // Too long: shorten the reason first, then drop the facts.
  while (bytes(json) > MAX_BYTES && reason !== undefined && reason.length > 40) {
    reason = cut(reason, Math.max(40, reason.length - (bytes(json) - MAX_BYTES) - 1));
    json = build(reason, true);
  }
  if (bytes(json) > MAX_BYTES) json = build(reason, false);
  if (bytes(json) > MAX_BYTES) return { ok: false, detail: `entry is ${bytes(json)} bytes, over ${MAX_BYTES}` };
  return { ok: true, json };
}

function cut(s: string, n: number): string {
  const chars = Array.from(s);
  return chars.length <= n ? s : chars.slice(0, n - 1).join("") + "…";
}

// ---------------------------------------------------------------------------
// In-memory log (SIMULATE=1 or no topic)

const memory: ReadEntry[] = [];

function useMemory(env: Env): boolean {
  return env.SIMULATE === "1" || !env.LOG_TOPIC_ID;
}

// ---------------------------------------------------------------------------
// Hedera

type Sdk = typeof import("@hiero-ledger/sdk");
let sdkPromise: Promise<Sdk> | undefined;
let operatorCache: { mnemonicTag: string; accountId: string; keyHex: string } | undefined;

function loadSdk(): Promise<Sdk> {
  (globalThis as any).window ??= globalThis; // belt and braces, in case of hoisting surprises
  sdkPromise ??= import("@hiero-ledger/sdk");
  return sdkPromise;
}

/** Key 1's secp256k1 key and its Hedera account id (looked up on the mirror node by EVM address). */
async function operator(env: Env): Promise<{ accountId: string; keyHex: string }> {
  const tag = env.DEMO_MNEMONIC.slice(0, 8) + env.DEMO_MNEMONIC.length;
  if (operatorCache && operatorCache.mnemonicTag === tag) return operatorCache;
  const account = mnemonicToAccount(env.DEMO_MNEMONIC, { addressIndex: SERVER_KEY_INDEX });
  const pk = account.getHdKey().privateKey;
  if (!pk) throw new Error("no private key for key 1");
  const keyHex = Array.from(pk, (b) => b.toString(16).padStart(2, "0")).join("");
  const res = await fetch(`${MIRROR}/accounts/${account.address}`);
  if (!res.ok) throw new Error(`mirror account lookup ${res.status}`);
  const { account: accountId } = (await res.json()) as { account?: string };
  if (!accountId) throw new Error("key 1 has no Hedera account yet");
  operatorCache = { mnemonicTag: tag, accountId, keyHex };
  return operatorCache;
}

type MirrorMessage = { message: string; sequence_number: number; consensus_timestamp: string };

async function mirrorMessages(topicId: string, limit: number): Promise<MirrorMessage[]> {
  const res = await fetch(`${MIRROR}/topics/${topicId}/messages?order=desc&limit=${limit}`);
  if (!res.ok) throw new Error(`mirror topic read ${res.status}`);
  const body = (await res.json()) as { messages?: MirrorMessage[] };
  return body.messages ?? [];
}

function decodeBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function consensusIso(ts: string): string {
  const [s, ns = "0"] = ts.split(".");
  const ms = Number(s) * 1000 + Math.floor(Number(ns.padEnd(9, "0").slice(0, 9)) / 1e6);
  return new Date(ms).toISOString();
}

/** Looks for a message with exactly this content among the newest on the topic, for a few seconds. */
async function findOnMirror(topicId: string, json: string, tries = 8, gapMs = 1500): Promise<number | undefined> {
  for (let i = 0; i < tries; i++) {
    await new Promise((r) => setTimeout(r, gapMs));
    try {
      for (const m of await mirrorMessages(topicId, 25)) {
        if (decodeBase64(m.message) === json) return m.sequence_number;
      }
    } catch {
      // mirror hiccup: keep looking
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Public interface

/** Submits one entry, once. Never retried: on a throw it checks the mirror node instead. */
export async function submitEntry(
  env: Env,
  entry: LogEntry,
): Promise<{ ok: boolean; sequence?: number; detail?: string }> {
  const enc = encodeEntry(entry);
  if (!enc.ok) return { ok: false, detail: enc.detail };

  if (useMemory(env)) {
    const parsed = JSON.parse(enc.json) as LogEntry;
    const sequence = memory.length + 1;
    memory.push({ ...parsed, sequence, consensusAt: new Date().toISOString() });
    return { ok: true, sequence, detail: "memory" };
  }

  const topicId = env.LOG_TOPIC_ID;
  let client: import("@hiero-ledger/sdk").Client | undefined;
  let submitted = false;
  try {
    const sdk = await loadSdk();
    const op = await operator(env);
    client = sdk.Client.forTestnet().setOperator(
      sdk.AccountId.fromString(op.accountId),
      sdk.PrivateKey.fromStringECDSA(op.keyHex),
    );
    const tx = new sdk.TopicMessageSubmitTransaction()
      .setTopicId(sdk.TopicId.fromString(topicId))
      .setMessage(enc.json);
    submitted = true; // from here on, a throw may come after the network accepted the message
    const response = await tx.execute(client);
    try {
      const receipt = await response.getReceipt(client);
      const seq = receipt.topicSequenceNumber;
      return { ok: true, sequence: seq == null ? undefined : Number(seq.toString()), detail: response.transactionId.toString() };
    } catch {
      const seq = await findOnMirror(topicId, enc.json);
      return { ok: true, sequence: seq, detail: `${response.transactionId.toString()} (receipt failed; ${seq ? "seen on mirror" : "not yet on mirror"})` };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!submitted) return { ok: false, detail: `not submitted: ${msg}` };
    const seq = await findOnMirror(topicId, enc.json);
    if (seq !== undefined) return { ok: true, sequence: seq, detail: `threw after submit (${msg}); found on mirror` };
    return { ok: false, detail: `submit threw (${msg}); not found on mirror. Not retried.` };
  } finally {
    try {
      client?.close();
    } catch {
      /* ignore */
    }
  }
}

/** The newest entries first. From the mirror node, or from memory when simulating. */
export async function readEntries(env: Env, limit = 50): Promise<ReadEntry[]> {
  const n = Math.max(1, Math.min(100, Math.floor(limit)));
  if (useMemory(env)) return memory.slice(-n).reverse();
  const out: ReadEntry[] = [];
  for (const m of await mirrorMessages(env.LOG_TOPIC_ID, n)) {
    try {
      const e = JSON.parse(decodeBase64(m.message)) as LogEntry;
      if (!e || typeof e !== "object" || e.v !== 1) continue;
      out.push({ ...e, sequence: m.sequence_number, consensusAt: consensusIso(m.consensus_timestamp) });
    } catch {
      // not one of ours (or chunked): skip
    }
  }
  return out;
}

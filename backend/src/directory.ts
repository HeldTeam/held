// Helpers, as read from their names. Fixtures when simulating, the Names lane's module otherwise.
import { verifyMessage } from "viem";
import { constants, HELPER_KEYS, parentName, simulate } from "./config";
import type { Env, Rail } from "./env";
import * as lanes from "./lanes";
import type { Helper } from "./types";

export type HelperContext = { role: string; tasks: string[]; area: string; hours: string; minFee: string; turnaroundHours: number };

const FIXTURE_CONTEXT: Record<string, HelperContext> = {
  mira: { role: "helper", tasks: ["phone", "utilities"], area: "AU", hours: "08:00-20:00", minFee: "6.00", turnaroundHours: 4 },
  sam: { role: "helper", tasks: ["phone", "utilities", "insurance"], area: "AU", hours: "08:00-20:00", minFee: "8.00", turnaroundHours: 2 },
  jo: { role: "helper", tasks: ["utilities", "insurance"], area: "AU", hours: "08:00-20:00", minFee: "4.00", turnaroundHours: 12 },
};
const FIXTURE_RAIL: Record<string, Rail> = { mira: "sepolia", sam: "sepolia", jo: "hedera" };
const BASE_RECORD: Record<string, { done: number; disputed: number }> = { mira: { done: 12, disputed: 0 }, sam: { done: 31, disputed: 1 }, jo: { done: 9, disputed: 0 } };

function keyAddress(index: number): string {
  return (constants.keys as unknown as Record<string, { address: string }>)[String(index)].address;
}

export function fixtureHelper(env: Env, label: string, origin: string, done = 0): Helper | null {
  const ctx = FIXTURE_CONTEXT[label];
  if (!ctx) return null;
  const rail = FIXTURE_RAIL[label];
  const addr = keyAddress(HELPER_KEYS[label]);
  return {
    name: `${label}.${parentName(env)}`,
    label,
    addresses: rail === "hedera" ? { sepolia: addr, hedera: addr } : { sepolia: addr },
    context: ctx,
    endpoint: `${origin}/v1/helpers/${label}/rfq`,
    payment: { rail, token: rail === "sepolia" ? constants.sepolia.usdc : constants.hederaTestnet.usdc },
    record: { done: BASE_RECORD[label].done + done, disputed: BASE_RECORD[label].disputed },
  };
}

export function labelOf(env: Env, name: string): string | null {
  const suffix = "." + parentName(env);
  if (!name.endsWith(suffix)) return null;
  const label = name.slice(0, -suffix.length);
  return /^[a-z0-9-]+$/.test(label) ? label : null;
}

export function readContext(h: Helper): HelperContext | null {
  let c = h.context as unknown;
  if (typeof c === "string") {
    try {
      c = JSON.parse(c);
    } catch {
      return null;
    }
  }
  if (!c || typeof c !== "object") return null;
  const o = c as Record<string, unknown>;
  const minFee = typeof o.minFee === "string" ? o.minFee : typeof o.minFee === "number" ? o.minFee.toFixed(2) : null;
  const turnaround = Number(o.turnaroundHours);
  if (!minFee || !Number.isFinite(turnaround)) return null;
  return {
    role: String(o.role ?? "helper"),
    tasks: Array.isArray(o.tasks) ? o.tasks.map(String) : [],
    area: String(o.area ?? ""),
    hours: String(o.hours ?? ""),
    minFee,
    turnaroundHours: turnaround,
  };
}

export function helperRail(h: Helper): Rail | null {
  return h.payment?.rail ?? (h.addresses.sepolia ? "sepolia" : h.addresses.hedera ? "hedera" : null);
}

type Cache = { at: number; helpers: Helper[] };
let cache: Cache | null = null;
const readCache = new Map<string, { at: number; helper: Helper }>();

/** Every helper listed on the parent. Cached at most 30 seconds. */
export async function listHelpers(env: Env, origin: string, records: Record<string, number> = {}): Promise<Helper[]> {
  if (simulate(env)) {
    return Object.keys(FIXTURE_CONTEXT).map((l) => fixtureHelper(env, l, origin, records[l] ?? 0)!) ;
  }
  if (cache && Date.now() - cache.at < 30_000) return cache.helpers;
  const names = await lanes.listHelpers(env);
  const helpers = (await Promise.all(names.map((n) => readHelper(env, n, origin).catch(() => null)))).filter(
    (h): h is Helper => h !== null,
  );
  cache = { at: Date.now(), helpers };
  return helpers;
}

export async function readHelper(env: Env, name: string, origin: string, records: Record<string, number> = {}): Promise<Helper> {
  if (simulate(env)) {
    const label = labelOf(env, name);
    const h = label ? fixtureHelper(env, label, origin, records[label] ?? 0) : null;
    if (!h) throw new Error(`no helper named ${name}`);
    return h;
  }
  const hit = readCache.get(name);
  if (hit && Date.now() - hit.at < 30_000) return hit.helper;
  const helper = await lanes.readHelper(env, name);
  readCache.set(name, { at: Date.now(), helper });
  return helper;
}

export async function checkName(env: Env, name: string, origin: string) {
  if (simulate(env)) {
    const label = labelOf(env, name);
    const h = label ? fixtureHelper(env, label, origin) : null;
    if (!h) {
      return {
        helper: { name, label: label ?? name, addresses: {}, context: null, endpoint: null, payment: null, record: null } as Helper,
        checks: [{ record: "addr", ok: false, detail: "No such name in the simulated directory." }],
      };
    }
    return {
      helper: h,
      checks: [
        { record: "addr", ok: true, detail: `Resolves to ${h.addresses.sepolia}` },
        { record: "agent-context", ok: true, detail: "Valid helper context (simulated)." },
        { record: "agent-endpoint[a2a]", ok: true, detail: h.endpoint ?? "" },
        { record: "held.pay", ok: true, detail: `Paid on ${h.payment?.rail}` },
        { record: "held.record", ok: true, detail: JSON.stringify(h.record) },
      ],
    };
  }
  return lanes.checkName(env, name);
}

/** True when `signature` is an EIP-191 signature over `body` by the address `name` resolves to. */
export async function verifySubmission(env: Env, name: string, body: string, signature: `0x${string}`): Promise<boolean> {
  if (simulate(env)) {
    const label = labelOf(env, name);
    if (!label || HELPER_KEYS[label] === undefined) return false;
    try {
      return await verifyMessage({ address: keyAddress(HELPER_KEYS[label]) as `0x${string}`, message: body, signature });
    } catch {
      return false;
    }
  }
  return lanes.verifySubmission(env, name, body, signature);
}

export function invalidateHelperCache() {
  cache = null;
  readCache.clear();
}

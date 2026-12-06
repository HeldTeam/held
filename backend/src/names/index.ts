// Names lane: reads HELD's helpers from ENS (ENSv2 on Sepolia) at request time.
// Nothing about a helper is hard-coded: the parent name comes from env.PARENT_NAME, the helper
// list from its `held.helpers` text record, and everything else from each helper's records,
// read through the Universal Resolver exactly as any other client would.
// Runs in a Cloudflare Worker: viem only, no Node APIs.
import {
  createPublicClient,
  createWalletClient,
  decodeFunctionResult,
  encodeFunctionData,
  fallback,
  getAddress,
  http,
  isAddress,
  parseAbi,
  recoverMessageAddress,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { namehash, normalize, packetToBytes } from "viem/ens";
import type { Env, Rail } from "../env";
import constants from "../../../shared/constants.json";

export type Helper = {
  name: string;
  label: string;
  addresses: { sepolia?: string; hedera?: string };
  context: unknown | null;
  endpoint: string | null;
  payment: { rail: Rail; token: string } | null;
  record: { done: number; disputed: number } | null;
};

export type Check = { record: string; ok: boolean; detail: string };

const CACHE_MS = 30_000;
const SEPOLIA_CHAIN_ID = constants.sepolia.chainId; // 11155111
const HEDERA_CHAIN_ID = constants.hederaTestnet.chainId; // 296
const HEDERA_COIN_TYPE = BigInt(constants.hederaTestnet.ensCoinType); // 0x80000000 | 296 (ENSIP-11)
const RECORD_WRITER_INDEX = 8;

const K = {
  helpers: "held.helpers",
  context: "agent-context",
  a2a: "agent-endpoint[a2a]",
  pay: "held.pay",
  record: "held.record",
  paymentPreference: "payment-preference",
} as const;

// ---------------------------------------------------------------- clients

const transport = () =>
  fallback((constants.sepolia.rpc as string[]).map((url) => http(url, { batch: true, retryCount: 1, timeout: 15_000 })));

let _client: ReturnType<typeof makeClient> | undefined;
function makeClient() {
  return createPublicClient({ chain: sepolia, transport: transport() });
}
function client() {
  return (_client ??= makeClient());
}

const urAbi = parseAbi(["function resolve(bytes name, bytes data) view returns (bytes, address)"]);
const dataAbi = parseAbi(["function data(bytes32 node, string key) view returns (bytes)"]);
const setTextAbi = parseAbi([
  "function setText(bytes name, string key, string value)",
  "error EACUnauthorizedAccountRoles(uint256 resource, uint256 roleBitmap, address account)",
]);

// ---------------------------------------------------------------- cache (module memory, ≤ 30 s)

const cache = new Map<string, { at: number; value: Promise<unknown> }>();
function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Promise<T>;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  return value;
}
/** Drop cached reads for one name (or everything). */
export function clearNamesCache(name?: string) {
  if (!name) return cache.clear();
  for (const k of cache.keys()) if (k.endsWith(`|${name}`) || k.includes(`|${name}|`)) cache.delete(k);
}

// ---------------------------------------------------------------- raw reads through the Universal Resolver

async function text(name: string, key: string): Promise<string | null> {
  const v = await client().getEnsText({ name: normalize(name), key });
  return v === null || v === "" ? null : v;
}

async function addr(name: string, coinType?: bigint): Promise<string | null> {
  const v = await client().getEnsAddress({ name: normalize(name), ...(coinType !== undefined ? { coinType } : {}) });
  if (!v || /^0x0*$/.test(v)) return null;
  return isAddress(v, { strict: false }) ? getAddress(v) : v;
}

/** ENSIP-24 data record. viem has no helper, so call the Universal Resolver's resolve(name, data(node, key)). */
async function dataRecord(name: string, key: string): Promise<Hex | null> {
  const n = normalize(name);
  const call = encodeFunctionData({ abi: dataAbi, functionName: "data", args: [namehash(n), key] });
  try {
    const [raw] = await client().readContract({
      address: sepolia.contracts.ensUniversalResolver.address,
      abi: urAbi,
      functionName: "resolve",
      args: [dnsEncode(n), call],
    });
    const v = decodeFunctionResult({ abi: dataAbi, functionName: "data", data: raw });
    return v === "0x" ? null : v;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- parsing

/** Decode an ERC-7930 interoperable address (eip155 only). */
export function parseErc7930(bytes: Hex): { chainId: number; address: Address } | null {
  const h = bytes.slice(2).toLowerCase();
  if (h.length < 14 || h.slice(0, 4) !== "0001" || h.slice(4, 8) !== "0000") return null;
  const refLen = parseInt(h.slice(8, 10), 16);
  let i = 10;
  const ref = h.slice(i, i + refLen * 2);
  i += refLen * 2;
  const addrLen = parseInt(h.slice(i, i + 2), 16);
  i += 2;
  const a = h.slice(i, i + addrLen * 2);
  if (refLen === 0 || addrLen !== 20 || a.length !== 40 || i + 40 !== h.length) return null;
  return { chainId: parseInt(ref, 16), address: getAddress(`0x${a}`) };
}

function railFor(chainId: number): Rail | null {
  if (chainId === SEPOLIA_CHAIN_ID) return "sepolia";
  if (chainId === HEDERA_CHAIN_ID) return "hedera";
  return null;
}

/** `eip155:<chainId>:<token>` */
function parsePayText(v: string | null): { chainId: number; address: Address } | null {
  const m = v?.trim().match(/^eip155:(\d+):(0x[0-9a-fA-F]{40})$/);
  return m ? { chainId: Number(m[1]), address: getAddress(m[2]) } : null;
}

function parseJson(v: string | null): unknown | null {
  if (v === null) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

function parseRecord(v: string | null): { done: number; disputed: number } | null {
  const j = parseJson(v) as { done?: unknown; disputed?: unknown } | null;
  if (!j || typeof j !== "object") return null;
  const done = Number(j.done);
  const disputed = Number(j.disputed);
  return Number.isInteger(done) && Number.isInteger(disputed) && done >= 0 && disputed >= 0 ? { done, disputed } : null;
}

function isUrl(v: string | null): boolean {
  if (!v) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- raw record bundle for one name

type Raw = {
  sepolia: string | null;
  hedera: string | null;
  context: string | null;
  endpoint: string | null;
  paymentPreference: Hex | null;
  pay: string | null;
  record: string | null;
};

function readRaw(name: string): Promise<Raw> {
  return cached(`raw|${name}`, async () => {
    const [sep, hed, context, endpoint, paymentPreference, pay, record] = await Promise.all([
      addr(name),
      addr(name, HEDERA_COIN_TYPE),
      text(name, K.context),
      text(name, K.a2a),
      dataRecord(name, K.paymentPreference),
      text(name, K.pay),
      text(name, K.record),
    ]);
    return { sepolia: sep, hedera: hed, context, endpoint, paymentPreference, pay, record };
  });
}

function toHelper(name: string, raw: Raw): Helper {
  const pref = raw.paymentPreference ? parseErc7930(raw.paymentPreference) : null;
  const fromText = parsePayText(raw.pay);
  const chosen = (pref && railFor(pref.chainId) ? pref : null) ?? (fromText && railFor(fromText.chainId) ? fromText : null);
  const addresses: Helper["addresses"] = {};
  if (raw.sepolia) addresses.sepolia = raw.sepolia;
  if (raw.hedera) addresses.hedera = raw.hedera;
  return {
    name,
    label: name.split(".")[0],
    addresses,
    context: parseJson(raw.context),
    endpoint: raw.endpoint,
    payment: chosen ? { rail: railFor(chosen.chainId)!, token: chosen.address } : null,
    record: parseRecord(raw.record),
  };
}

// ---------------------------------------------------------------- the module surface (shared/api.md)

/** Full helper names, from the `held.helpers` text record on env.PARENT_NAME. Entries may be labels or full names. */
export function listHelpers(env: Env): Promise<string[]> {
  const parent = normalize(env.PARENT_NAME.trim());
  return cached(`list|${parent}`, async () => {
    const v = await text(parent, K.helpers);
    if (!v) return [];
    return v
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .map((s) => (s.includes(".") ? normalize(s) : normalize(`${s}.${parent}`)));
  });
}

export async function readHelper(_env: Env, name: string): Promise<Helper> {
  const n = normalize(name.trim());
  return toHelper(n, await readRaw(n));
}

/** Record-by-record check of any name a judge types. */
export async function checkName(_env: Env, name: string): Promise<{ helper: Helper; checks: Check[] }> {
  const n = normalize(name.trim());
  const checks: Check[] = [];
  const resolver = await cached(`resolver|${n}`, () => client().getEnsResolver({ name: n }).catch(() => null));
  checks.push({
    record: "resolver",
    ok: !!resolver && !/^0x0*$/.test(resolver),
    detail: resolver ? `${resolver} (found by the Universal Resolver)` : "no resolver: the name does not exist",
  });
  const raw = await readRaw(n);
  const helper = toHelper(n, raw);

  checks.push({ record: "address (coin type 60)", ok: !!raw.sepolia, detail: raw.sepolia ?? "not set" });

  const ctx = helper.context as Record<string, unknown> | null;
  checks.push({
    record: K.context,
    ok: !!ctx && typeof ctx === "object",
    detail: raw.context === null ? "not set" : ctx ? `role=${String(ctx.role ?? "?")}, minFee=${String(ctx.minFee ?? "?")}, turnaroundHours=${String(ctx.turnaroundHours ?? "?")}` : "not valid JSON",
  });

  checks.push({ record: K.a2a, ok: isUrl(raw.endpoint), detail: raw.endpoint ?? "not set" });

  const pref = raw.paymentPreference ? parseErc7930(raw.paymentPreference) : null;
  checks.push({
    record: `${K.paymentPreference} (data, ERC-7930)`,
    ok: !!pref && !!railFor(pref.chainId),
    detail: !raw.paymentPreference
      ? "not set"
      : !pref
        ? `cannot decode ${raw.paymentPreference}`
        : `chain ${pref.chainId} (${railFor(pref.chainId) ?? "unsupported rail"}), token ${pref.address}`,
  });

  const payText = parsePayText(raw.pay);
  const agree = !pref || !payText || (pref.chainId === payText.chainId && pref.address === payText.address);
  checks.push({
    record: K.pay,
    ok: !!payText && !!railFor(payText.chainId) && agree,
    detail: raw.pay === null ? "not set" : !payText ? `cannot parse "${raw.pay}"` : agree ? raw.pay : `${raw.pay} disagrees with payment-preference`,
  });

  if (helper.payment?.rail === "hedera") {
    checks.push({
      record: `address (coin type ${HEDERA_COIN_TYPE}, Hedera testnet)`,
      ok: !!raw.hedera,
      detail: raw.hedera ?? "not set, but the helper wants to be paid on Hedera",
    });
  } else if (raw.hedera) {
    checks.push({ record: `address (coin type ${HEDERA_COIN_TYPE}, Hedera testnet)`, ok: true, detail: raw.hedera });
  }

  checks.push({
    record: K.record,
    ok: !!helper.record,
    detail: raw.record === null ? "not set" : helper.record ? `done ${helper.record.done}, disputed ${helper.record.disputed}` : `not valid: ${raw.record}`,
  });

  return { helper, checks };
}

/** EIP-191 personal_sign over `body`, checked against the address `name` resolves to right now (not cached). */
export async function verifySubmission(_env: Env, name: string, body: string, signature: `0x${string}`): Promise<boolean> {
  try {
    const [signer, current] = await Promise.all([recoverMessageAddress({ message: body, signature }), addr(normalize(name.trim()))]);
    return !!current && signer.toLowerCase() === current.toLowerCase();
  } catch {
    return false;
  }
}

/** DNS wire-format encoding of a name, as ENSv2 setters and resolve() take it. */
export function dnsEncode(name: string): `0x${string}` {
  return toHex(packetToBytes(normalize(name)));
}

/**
 * Write `held.record` on a helper's name with key 8, which holds ROLE_SET_TEXT for that key only.
 * The resolver is found through the Universal Resolver, never configured. Simulates first, so a
 * permission problem throws before anything is sent. Returns the transaction hash without waiting.
 */
export async function writeTrackRecord(env: Env, name: string, record: { done: number; disputed: number }): Promise<`0x${string}`> {
  const n = normalize(name.trim());
  const resolver = await client().getEnsResolver({ name: n });
  if (!resolver || /^0x0*$/.test(resolver)) throw new Error(`no resolver for ${n}`);
  const account = mnemonicToAccount(env.DEMO_MNEMONIC, { addressIndex: RECORD_WRITER_INDEX });
  const value = JSON.stringify({ done: Math.trunc(record.done), disputed: Math.trunc(record.disputed) });
  const { request } = await client().simulateContract({
    account,
    address: resolver,
    abi: setTextAbi,
    functionName: "setText",
    args: [dnsEncode(n), K.record, value],
  });
  const wallet = createWalletClient({ account, chain: sepolia, transport: transport() });
  const hash = await wallet.writeContract(request);
  clearNamesCache(n);
  return hash;
}

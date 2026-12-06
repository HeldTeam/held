// Shared helpers for the ENS scripts. Reads addresses from shared/constants.json and the
// mnemonic from the environment (DEMO_MNEMONIC). Never prints secrets.
import {
  createPublicClient,
  createWalletClient,
  fallback,
  http,
  parseAbi,
  toHex,
  type Hex,
  type Address,
} from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { packetToBytes } from "viem/ens";
import { normalize } from "viem/ens";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const ROOT = join(import.meta.dir, "..", "..");
export const constants = JSON.parse(readFileSync(join(ROOT, "shared/constants.json"), "utf8"));
export const ENS = constants.sepolia.ens as Record<string, Address>;
export const KEYS = constants.keys as Record<string, { address: Address }>;
export const keyAddr = (i: number) => KEYS[String(i)].address;
export const EXPLORER = constants.sepolia.explorer as string;
export const HEDERA_COIN_TYPE = BigInt(constants.hederaTestnet.ensCoinType); // 2147483944 = 0x80000000 | 296

export const PARENT_FILE = join(import.meta.dir, "parent.json");
export const PARENT_CANDIDATES = ["heldapp", "held-app", "heldhq", "heldagent"];
export const PLACEHOLDER_BASE = "https://held.invalid";

export const publicClient = createPublicClient({
  chain: sepolia,
  transport: fallback((constants.sepolia.rpc as string[]).map((u) => http(u, { retryCount: 1, timeout: 20_000 }))),
});

export function account(index: number) {
  const m = process.env.DEMO_MNEMONIC;
  if (!m) throw new Error("DEMO_MNEMONIC is not set. Run: set -a; . ./.env; set +a");
  return mnemonicToAccount(m, { addressIndex: index });
}

export function wallet(index: number) {
  return createWalletClient({
    account: account(index),
    chain: sepolia,
    transport: fallback((constants.sepolia.rpc as string[]).map((u) => http(u, { retryCount: 1, timeout: 30_000 }))),
  });
}

export function dnsEncode(name: string): Hex {
  return toHex(packetToBytes(normalize(name)));
}

export type Parent = { parent: string; resolver: Address; owner: Address };
export function readParent(): Parent {
  if (!existsSync(PARENT_FILE)) throw new Error("chain/ens/parent.json is missing. Run 01-register.ts first.");
  return JSON.parse(readFileSync(PARENT_FILE, "utf8"));
}
export function writeParent(p: Parent) {
  writeFileSync(PARENT_FILE, JSON.stringify(p, null, 2) + "\n");
}

export const tx = (h: string) => `${EXPLORER}/tx/${h}`;

export const resolverAbi = parseAbi([
  "function setAddress(bytes name, uint256 coinType, bytes addressBytes)",
  "function setText(bytes name, string key, string value)",
  "function setData(bytes name, string key, bytes value)",
  "function multicall(bytes[] calls) returns (bytes[])",
  "function resolve(bytes name, bytes data) view returns (bytes)",
  "function grantSetterRoles(bytes setter, address account) returns (bool)",
  "function hasRoles(uint256 resource, uint256 roleBitmap, address account) view returns (bool)",
  "function roles(uint256 resource, address account) view returns (uint256)",
  "function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)",
  "error EACUnauthorizedAccountRoles(uint256 resource, uint256 roleBitmap, address account)",
  "error UnsupportedResolverProfile(bytes4 selector)",
  "error InvalidEVMAddress(bytes addressBytes)",
]);

export const profileAbi = parseAbi([
  "function addr(bytes32 node, uint256 coinType) view returns (bytes)",
  "function text(bytes32 node, string key) view returns (string)",
  "function data(bytes32 node, string key) view returns (bytes)",
]);

// ---------- ERC-7930 ----------
export function erc7930(chainId: number, address: Address): Hex {
  let ref = chainId.toString(16);
  if (ref.length % 2) ref = "0" + ref;
  const refLen = (ref.length / 2).toString(16).padStart(2, "0");
  return `0x00010000${refLen}${ref}14${address.slice(2).toLowerCase()}` as Hex;
}

// ---------- The records, as frozen in shared/names.md ----------
export type NameRecords = {
  name: string;
  addrs: { coinType: bigint; address: Address }[];
  texts: Record<string, string>;
  datas: Record<string, Hex>;
};

const SEPOLIA_USDC = constants.sepolia.usdc as Address;
const HEDERA_USDC = constants.hederaTestnet.usdc as Address;

export const HELPERS = [
  { label: "mira", key: 5, rail: "sepolia", tasks: ["phone", "utilities"], minFee: "6.00", turnaroundHours: 4, record: { done: 12, disputed: 0 } },
  { label: "sam", key: 6, rail: "sepolia", tasks: ["phone", "utilities", "insurance"], minFee: "8.00", turnaroundHours: 2, record: { done: 31, disputed: 1 } },
  { label: "jo", key: 7, rail: "hedera", tasks: ["utilities", "insurance"], minFee: "4.00", turnaroundHours: 12, record: { done: 9, disputed: 0 } },
] as const;

export function endpointTexts(label: string | "agent", base: string): Record<string, string> {
  const b = base.replace(/\/+$/, "");
  if (label === "agent") return { "agent-endpoint[a2a]": `${b}/v1/inbox`, "agent-endpoint[web]": `${b}/` };
  return { "agent-endpoint[a2a]": `${b}/v1/helpers/${label}/rfq` };
}

export function desiredRecords(parent: string, base: string): NameRecords[] {
  const out: NameRecords[] = [];
  out.push({
    name: parent,
    addrs: [{ coinType: 60n, address: keyAddr(11) }],
    texts: { "held.helpers": HELPERS.map((h) => h.label).join(",") },
    datas: {},
  });
  out.push({
    name: `agent.${parent}`,
    addrs: [
      { coinType: 60n, address: keyAddr(1) },
      { coinType: HEDERA_COIN_TYPE, address: keyAddr(1) },
    ],
    texts: {
      "agent-context": JSON.stringify({
        role: "agent",
        name: "HELD",
        tasks: ["phone", "utilities", "insurance"],
        hires: "helpers listed in held.helpers on the parent name",
        pays: ["eip155:11155111", "eip155:296"],
      }),
      ...endpointTexts("agent", base),
    },
    datas: {},
  });
  for (const h of HELPERS) {
    const onHedera = h.rail === "hedera";
    const chainId = onHedera ? 296 : 11155111;
    const token = onHedera ? HEDERA_USDC : SEPOLIA_USDC;
    const addrs = [{ coinType: 60n, address: keyAddr(h.key) }];
    if (onHedera) addrs.push({ coinType: HEDERA_COIN_TYPE, address: keyAddr(h.key) });
    out.push({
      name: `${h.label}.${parent}`,
      addrs,
      texts: {
        "agent-context": JSON.stringify({
          role: "helper",
          tasks: h.tasks,
          area: "AU",
          hours: "08:00-20:00",
          minFee: h.minFee,
          turnaroundHours: h.turnaroundHours,
        }),
        ...endpointTexts(h.label, base),
        "held.pay": `eip155:${chainId}:${token}`,
        "held.record": JSON.stringify(h.record),
      },
      datas: { "payment-preference": erc7930(chainId, token) },
    });
  }
  return out;
}

export async function waitTx(hash: Hex, label: string) {
  const r = await publicClient.waitForTransactionReceipt({ hash, timeout: 180_000 });
  console.log(`  ${label}: ${r.status} ${tx(hash)}`);
  if (r.status !== "success") throw new Error(`${label} reverted: ${hash}`);
  return r;
}

// ---------- Read a record straight from our resolver (not through the UR) ----------
import { decodeFunctionResult, encodeFunctionData, namehash, type Hex as _Hex } from "viem";

export async function readDirect(resolver: Address, name: string, kind: "addr" | "text" | "data", key: string | bigint): Promise<_Hex | string> {
  const node = namehash(normalize(name));
  const data =
    kind === "addr"
      ? encodeFunctionData({ abi: profileAbi, functionName: "addr", args: [node, key as bigint] })
      : encodeFunctionData({ abi: profileAbi, functionName: kind, args: [node, key as string] });
  const raw = await publicClient.readContract({ address: resolver, abi: resolverAbi, functionName: "resolve", args: [dnsEncode(name), data] });
  const r = decodeFunctionResult({ abi: profileAbi, functionName: kind, data: raw }) as string;
  return r;
}

/** Setter calls for every record in `want` whose current value differs. */
export async function diffCalls(resolver: Address, want: NameRecords, force = false): Promise<{ calls: _Hex[]; changes: string[] }> {
  const deployed = (await publicClient.getCode({ address: resolver })) ?? "0x";
  const live = deployed !== "0x";
  const dns = dnsEncode(want.name);
  const calls: _Hex[] = [];
  const changes: string[] = [];
  for (const a of want.addrs) {
    const cur = live && !force ? ((await readDirect(resolver, want.name, "addr", a.coinType)) as string) : "0x";
    if (cur.toLowerCase() !== a.address.toLowerCase()) {
      calls.push(encodeFunctionData({ abi: resolverAbi, functionName: "setAddress", args: [dns, a.coinType, a.address] }));
      changes.push(`addr(${a.coinType}) = ${a.address}`);
    }
  }
  for (const [k, v] of Object.entries(want.texts)) {
    const cur = live && !force ? await readDirect(resolver, want.name, "text", k) : "";
    if (cur !== v) {
      calls.push(encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dns, k, v] }));
      changes.push(`text ${k} = ${v}`);
    }
  }
  for (const [k, v] of Object.entries(want.datas)) {
    const cur = live && !force ? ((await readDirect(resolver, want.name, "data", k)) as string) : "0x";
    if (cur.toLowerCase() !== v.toLowerCase()) {
      calls.push(encodeFunctionData({ abi: resolverAbi, functionName: "setData", args: [dns, k, v] }));
      changes.push(`data ${k} = ${v}`);
    }
  }
  return { calls, changes };
}

/** One multicall on the resolver from key `index`. Simulates first; returns the hash or null on dry-run. */
export async function sendMulticall(index: number, resolver: Address, calls: _Hex[], label: string, dry: boolean) {
  const me = account(index);
  const deployed = ((await publicClient.getCode({ address: resolver })) ?? "0x") !== "0x";
  if (!deployed) {
    console.log(`  [skip] ${label}: resolver ${resolver} not deployed yet (${calls.length} calls ready)`);
    return null;
  }
  const { request } = await publicClient.simulateContract({ account: me, address: resolver, abi: resolverAbi, functionName: "multicall", args: [calls] });
  if (dry) {
    console.log(`  [dry-run] ${label}: ${calls.length} calls simulate ok`);
    return null;
  }
  const hash = await wallet(index).writeContract(request as any);
  await waitTx(hash, label);
  return hash;
}

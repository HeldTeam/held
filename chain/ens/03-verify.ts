// Read every record back THROUGH THE UNIVERSAL RESOLVER, the way a stranger would
// (viem getEnsAddress / getEnsText; the data record via the UR's resolve()). Exits 1 on any mismatch.
//   bun run chain/ens/03-verify.ts            (no secrets needed)
import { decodeFunctionResult, encodeFunctionData, getAddress, namehash, parseAbi, type Hex } from "viem";
import { normalize } from "viem/ens";
import { sepolia } from "viem/chains";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HELPERS, desiredRecords, dnsEncode, profileAbi, publicClient, readParent, ROOT, erc7930 } from "./lib";

const urAbi = parseAbi(["function resolve(bytes name, bytes data) view returns (bytes, address)"]);
const p = readParent();
const rows: { name: string; record: string; got: string; ok: boolean }[] = [];
const add = (name: string, record: string, got: string | null, ok: boolean) => rows.push({ name, record, got: got ?? "(none)", ok });

async function data(name: string, key: string): Promise<Hex | null> {
  const call = encodeFunctionData({ abi: profileAbi, functionName: "data", args: [namehash(normalize(name)), key] });
  const [raw] = await publicClient.readContract({
    address: sepolia.contracts.ensUniversalResolver.address, abi: urAbi, functionName: "resolve", args: [dnsEncode(name), call],
  });
  const v = decodeFunctionResult({ abi: profileAbi, functionName: "data", data: raw }) as Hex;
  return v === "0x" ? null : v;
}

// Control: the ENSv2 readiness name.
const ctl = await publicClient.getEnsAddress({ name: "ur.integration-tests.eth" });
add("ur.integration-tests.eth", "addr (control)", ctl, ctl?.toLowerCase() === "0x2222222222222222222222222222222222222222");

const resolver = await publicClient.getEnsResolver({ name: p.parent });
add(p.parent, "resolver", resolver, resolver?.toLowerCase() === p.resolver.toLowerCase());

for (const want of desiredRecords(p.parent, "https://x")) {
  const n = want.name;
  for (const a of want.addrs) {
    const got = a.coinType === 60n
      ? await publicClient.getEnsAddress({ name: n })
      : await publicClient.getEnsAddress({ name: n, coinType: a.coinType });
    add(n, `addr(${a.coinType})`, got, !!got && got.toLowerCase() === a.address.toLowerCase());
  }
  for (const [k, v] of Object.entries(want.texts)) {
    const got = await publicClient.getEnsText({ name: n, key: k });
    let ok: boolean;
    if (k.startsWith("agent-endpoint[")) {
      // The host changes with the Worker URL; the path must match.
      const path = new URL(v).pathname;
      ok = !!got && /^https?:\/\//.test(got) && new URL(got).pathname === path;
    } else if (k === "held.record") {
      // Written back after each settlement, so check the shape, not the starting value.
      try { const j = JSON.parse(got ?? ""); ok = Number.isInteger(j.done) && Number.isInteger(j.disputed); } catch { ok = false; }
    } else ok = got === v;
    add(n, k, got, ok);
  }
  for (const [k, v] of Object.entries(want.datas)) {
    const got = await data(n, k);
    add(n, `${k} (data)`, got, !!got && got.toLowerCase() === v.toLowerCase());
  }
}

// held.helpers must list three helpers.
const list = (await publicClient.getEnsText({ name: p.parent, key: "held.helpers" })) ?? "";
add(p.parent, "held.helpers count", String(list.split(",").filter(Boolean).length), list.split(",").filter(Boolean).length === HELPERS.length);

// Priority-1 records, only if the Hedera lane's files exist.
const idFile = join(ROOT, "chain/hedera/identity.json");
if (existsSync(idFile)) {
  const id = JSON.parse(readFileSync(idFile, "utf8"));
  const key = `agent-registration[${erc7930(296, getAddress(id.registry))}][${id.agentId}]`;
  const got = await publicClient.getEnsText({ name: `agent.${p.parent}`, key });
  add(`agent.${p.parent}`, key, got, got === "1");
}
const topicFile = join(ROOT, "chain/hedera/topic.json");
if (existsSync(topicFile)) {
  const t = JSON.parse(readFileSync(topicFile, "utf8"));
  const topicId = t.topicId ?? t.topic ?? t.id;
  const got = await publicClient.getEnsText({ name: `agent.${p.parent}`, key: "held.log" });
  add(`agent.${p.parent}`, "held.log", got, got === String(topicId));
}

const w = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));
console.log(`${w("name", 26)} ${w("record", 30)} ${w("value (read via Universal Resolver)", 80)} ok`);
for (const r of rows) console.log(`${w(r.name, 26)} ${w(r.record, 30)} ${w(r.got, 80)} ${r.ok ? "PASS" : "FAIL"}`);
const bad = rows.filter((r) => !r.ok).length;
console.log(bad ? `\n${bad} FAILED of ${rows.length}` : `\nall ${rows.length} checks passed`);
process.exit(bad ? 1 : 0);

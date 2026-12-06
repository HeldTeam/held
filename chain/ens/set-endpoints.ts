// Rewrite every agent-endpoint[...] record for a new Worker URL.
//   set -a; . ./.env; set +a; bun run chain/ens/set-endpoints.ts https://held.example.workers.dev [--dry-run]
import { HELPERS, dnsEncode, endpointTexts, readParent, readDirect, resolverAbi, sendMulticall } from "./lib";
import { encodeFunctionData, type Hex } from "viem";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const base = args.find((a) => !a.startsWith("--"));
if (!base || !/^https?:\/\/[^/]+/.test(base)) {
  console.error("usage: bun run chain/ens/set-endpoints.ts <base-url> [--dry-run]");
  process.exit(2);
}
const p = readParent();
const calls: Hex[] = [];
for (const label of ["agent", ...HELPERS.map((h) => h.label)]) {
  const name = `${label}.${p.parent}`;
  for (const [k, v] of Object.entries(endpointTexts(label, base))) {
    const cur = await readDirect(p.resolver, name, "text", k);
    console.log(`${name} ${k}: ${cur || "(none)"} -> ${v}${cur === v ? "  (same)" : ""}`);
    if (cur !== v) calls.push(encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dnsEncode(name), k, v] }));
  }
}
if (!calls.length) console.log("nothing to change");
else await sendMulticall(11, p.resolver, calls, "multicall endpoints", DRY);

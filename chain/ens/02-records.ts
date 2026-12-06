// Write every record in shared/names.md for the parent, agent, mira, sam and jo.
// Only records whose value differs are written, one resolver multicall per name.
//   set -a; . ./.env; set +a; bun run chain/ens/02-records.ts [--dry-run] [--base https://worker.example] [--force]
import { PLACEHOLDER_BASE, desiredRecords, diffCalls, readParent, sendMulticall } from "./lib";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const FORCE = args.includes("--force");
const bi = args.indexOf("--base");
const BASE = bi >= 0 ? args[bi + 1] : PLACEHOLDER_BASE;

const p = readParent();
console.log(`parent ${p.parent}, resolver ${p.resolver}, endpoint base ${BASE}${DRY ? "  [dry-run]" : ""}`);
const hashes: string[] = [];
for (const want of desiredRecords(p.parent, BASE)) {
  const { calls, changes } = await diffCalls(p.resolver, want, FORCE);
  console.log(`${want.name}: ${changes.length ? changes.length + " to write" : "up to date"}`);
  for (const c of changes) console.log(`    ${c}`);
  if (!calls.length) continue;
  const h = await sendMulticall(11, p.resolver, calls, `multicall ${want.name}`, DRY);
  if (h) hashes.push(h);
}
console.log(hashes.length ? `done: ${hashes.length} transactions` : "nothing sent");

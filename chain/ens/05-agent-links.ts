// Link agent.<parent> to the Hedera lane's outputs, if they exist:
//   - ENSIP-25 `agent-registration[<registry as ERC-7930 on chain 296>][<agentId>]` = "1"  (chain/hedera/identity.json)
//   - `held.log` = the task log's topic id                                               (chain/hedera/topic.json)
// Safe to run twice; writes only what differs.
//   set -a; . ./.env; set +a; bun run chain/ens/05-agent-links.ts [--dry-run]
import { encodeFunctionData, getAddress, type Hex } from "viem";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, dnsEncode, erc7930, readDirect, readParent, resolverAbi, sendMulticall } from "./lib";

const DRY = process.argv.includes("--dry-run");
const p = readParent();
const agent = `agent.${p.parent}`;
const want: Record<string, string> = {};

const idFile = join(ROOT, "chain/hedera/identity.json");
if (existsSync(idFile)) {
  const id = JSON.parse(readFileSync(idFile, "utf8"));
  want[`agent-registration[${erc7930(296, getAddress(id.registry))}][${id.agentId}]`] = "1";
} else console.log("chain/hedera/identity.json not there yet: skipping agent-registration");

const topicFile = join(ROOT, "chain/hedera/topic.json");
if (existsSync(topicFile)) {
  const t = JSON.parse(readFileSync(topicFile, "utf8"));
  const topicId = t.topicId ?? t.topic ?? t.id;
  if (!/^\d+\.\d+\.\d+$/.test(String(topicId))) throw new Error(`topic.json has no topic id: ${JSON.stringify(t)}`);
  want["held.log"] = String(topicId);
} else console.log("chain/hedera/topic.json not there yet: skipping held.log");

const calls: Hex[] = [];
for (const [k, v] of Object.entries(want)) {
  const cur = await readDirect(p.resolver, agent, "text", k);
  console.log(`${agent} ${k}: ${cur || "(none)"} -> ${v}${cur === v ? "  (same)" : ""}`);
  if (cur !== v) calls.push(encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dnsEncode(agent), k, v] }));
}
if (calls.length) await sendMulticall(11, p.resolver, calls, `multicall ${agent} links`, DRY);
else console.log("nothing to write");

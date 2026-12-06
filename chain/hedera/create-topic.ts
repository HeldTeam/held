// Creates the task log's Consensus Service topic. Operator and submit key = key 1 (HELD's server key).
// No admin key: nobody can change or delete the topic.
// Run from chain/:  bun --env-file=../.env hedera/create-topic.ts
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { AccountId, Client, PrivateKey, TopicCreateTransaction } from "@hiero-ledger/sdk";
import { accountId, key } from "./keys";

const out = new URL("./topic.json", import.meta.url);
if (existsSync(out) && !process.argv.includes("--force")) {
  console.log("topic.json exists:", readFileSync(out, "utf8").trim(), "(pass --force to make another)");
  process.exit(0);
}

const k1 = key(1);
const acct = await accountId(k1.address);
if (!acct.completed) throw new Error(`key 1 (${acct.id}) is a hollow account: send one EVM transaction from it first`);
const pk = PrivateKey.fromStringECDSA(k1.privateKeyHex);
const client = Client.forTestnet().setOperator(AccountId.fromString(acct.id), pk);

const resp = await new TopicCreateTransaction()
  .setTopicMemo("HELD decisions")
  .setSubmitKey(pk.publicKey)
  .execute(client);
const receipt = await resp.getReceipt(client);
const topicId = receipt.topicId!.toString();
writeFileSync(out, JSON.stringify({ topicId }, null, 2) + "\n");
console.log(JSON.stringify({ topicId, operator: acct.id, tx: resp.transactionId.toString(), hashscan: `https://hashscan.io/testnet/topic/${topicId}` }));
client.close();

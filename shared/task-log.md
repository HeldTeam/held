# The task log

One Hedera Consensus Service topic. One message per decision, for tasks on either chain. The reasons and the fallbacks are in [03-crypto.md](../.devdocs/plans/03-crypto.md).

## Entry

JSON, UTF-8, at most 1,000 bytes. Longer reasons are cut by the writer.

```json
{
  "v": 1,
  "task": "0x7c1f…",
  "step": "funding.decided",
  "rail": "hedera",
  "tier": "server",
  "facts": { "need": "35.00", "have": "10.00", "shortfall": "25.00", "quote": "10.37 HBAR", "maxIn": "10.58 HBAR", "weekLeft": "100.00" },
  "decision": "fund",
  "reason": "Lowest fee that meets the deadline. Price is inside the limit.",
  "tx": "0x…",
  "at": "2026-12-06T09:14:03Z"
}
```

| Field | Required | Notes |
|---|---|---|
| `v` | yes | 1 |
| `task` | yes | The task id, 0x-prefixed 32 bytes |
| `step` | yes | One of the steps below |
| `rail` | when known | `sepolia` or `hedera` |
| `tier` | when funding | `phone` or `server` |
| `facts` | no | String values only. Numbers as the user would read them. |
| `decision` | when a choice was made | `fund`, `wait`, `hold`, `decline`, `release`, `refund`, or a helper's name for `bid.chosen` |
| `reason` | when a choice was made | One or two sentences, at most 240 characters |
| `tx` | when a transaction was sent | Hash on the task's own chain |
| `at` | yes | The runtime's clock, ISO 8601. The network's own timestamp is the authority. |

Steps: `task.posted`, `bid.chosen`, `funding.decided`, `funding.sent`, `funding.held`, `funding.refused` (the vault reverted), `evidence.weighed`, `settlement.proposed`, `settlement.settled`, `continuation.started`, `continuation.ended`.

**Never in an entry:** who the user is, the biller's reference, any message text, any token name read from a chain.

## Writing

- The topic's submit key is key 1. Its id is in the Worker variable `LOG_TOPIC_ID` and in `chain/hedera/topic.json` as `{ "topicId": "0.0.…" }`.
- Submit each entry once. If the submit call throws, **do not retry**. Look for the entry on the mirror node first: a known SDK fault throws after the message has been accepted.
- Writing never blocks a task. The runtime queues entries and drains the queue after each step.

## Reading

`GET https://testnet.mirrornode.hedera.com/api/v1/topics/{topicId}/messages?order=desc&limit=50`. Each item's `message` is base64 of the JSON. `sequence_number` and `consensus_timestamp` come from the network.

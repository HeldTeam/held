# The Worker's surface

One Cloudflare Worker named `held`. Two Durable Object classes, `Runtime` (one per user) and `Market` (one instance), both with SQLite storage. The behaviour is specified in [02-build-scope.md](../.devdocs/plans/02-build-scope.md). This file freezes paths and shapes.

- JSON in and out. CORS open on every route (`Access-Control-Allow-Origin: *`), because the live board and the app both call it.
- Money in request and response bodies is a decimal string in dollars, `"64.20"`, unless a field says "units", which means USDC's 6-decimal integer as a string.
- Runtime routes need `Authorization: Bearer <token>`. For the WebSocket the token goes in the query string.
- `rail` is `"sepolia"` or `"hedera"`.

## Types

```ts
type Plan = {
  caps: { perTask: string; perWeek: string; maxFee: string; serverPerTask: string; serverPerWeek: string };
  hiring: { bills: boolean };
  swapAllowed: boolean;
};

type Item = {
  id: string;                    // "phone-bill"
  title: string;                 // "Phone bill"
  kind: "bill" | "reminder";
  critical: boolean;
  category?: string;             // bills only: "phone" | "utilities" | "insurance". Helpers bid by category.
  biller?: string;               // "Telco"
  amount?: string;               // "64.20"
  reference?: string;            // "TL-48213". Shown to the helper, never logged.
  dueAt?: string;                // ISO 8601
  status: "open" | "in_progress" | "held" | "settling" | "done";
};

type P256Key = { x: string; y: string };   // 0x-prefixed 32 bytes each

type Task = {
  id: string;                    // 0x-prefixed 32 bytes, random
  itemId: string;
  rail?: Rail;
  state: "posted" | "chosen" | "held" | "funded" | "reported" | "proposed" | "settled" | "refunded" | "declined";
  title: string;                 // what a helper sees: "Pay $64.20 to Telco"
  category: string;
  amount: string; maxFee: string; deadline: string;
  bids: Bid[];
  chosen?: { helper: string; fee: string; reason: string };
  funding?: { decision: "fund" | "wait" | "hold" | "decline"; reason: string; tier?: "phone" | "server";
              shortfall?: string; sold?: string; tx?: string; explorerUrl?: string };
  settleableAt?: string;
  byServerAlone: boolean;
};

type Bid = { helper: string; fee: string; turnaroundHours: number; rail: Rail; at: string };

type Helper = {
  name: string; label: string;
  addresses: { sepolia?: string; hedera?: string };
  context: unknown | null; endpoint: string | null;
  payment: { rail: Rail; token: string } | null;
  record: { done: number; disputed: number } | null;
};
```

## Routes

| Route | Body | Returns |
|---|---|---|
| `POST /v1/runtimes` | `{ plan: Plan, items: Item[], phone: { approvalKey: P256Key, userKey?: P256Key } }` | `{ id, token, vaults: { sepolia: { address, chainId, explorerUrl }, hedera: { address, chainId, explorerUrl } } }`. Sets the approval key on both phone vaults with key 9 before returning. |
| `GET /v1/runtimes/:id` | — | `{ plan, items, tasks: Task[], darkState: boolean, alone: boolean, lastHeartbeatAt, wallet }` where `wallet` is `{ sepolia: { usdc, native, nativeSymbol: "WETH", caps, spent }, hedera: { usdc, native, nativeSymbol: "HBAR", caps, spent } }` read from the chains |
| `PUT /v1/runtimes/:id/sync` | `{ plan?: Plan, items?: Item[] }` | `{ ok: true }` |
| `POST /v1/runtimes/:id/heartbeat` | `{}` | `{ ok: true }` |
| `POST /v1/runtimes/:id/dark-state` | `{ on: boolean }` | `{ ok: true }`. Turning it on starts tasks for critical open bills. |
| `GET /v1/runtimes/:id/feed?token=` | WebSocket | Server sends `FeedEvent` JSON, one per message. On connect it replays the last 100. |
| `POST /v1/runtimes/:id/approvals` | `{ requestId, signature }` or `{ requestId, declined: true }` | `{ ok: true }`. `signature` is 0x-prefixed `r ‖ s`, 64 bytes, as CryptoKit returns it. The Worker normalises `s`. |
| `POST /v1/runtimes/:id/confirmations` | `{ biller, amount, reference }` | `{ ok: true, matchedTaskId? }` |
| `POST /v1/runtimes/:id/reset` | `{}` | `{ ok: true }`. Demo only: clears tasks and the Dark State. |
| `POST /v1/inbox/:token` | `{ from: "<ens name>", signature: "0x…", body: "<json string>" }` | `{ accepted: boolean, reason? }`. `body` parses to `{ type: "bid", fee, turnaroundHours }`, `{ type: "done", proofRef }`, `{ type: "cancel" }` or `{ type: "message", text }`. |
| `POST /v1/ai/extract` | `{ text }` | `{ biller, amount, reference, kind: "bill" | "payment-received" | "other" }` |
| `GET /v1/market/tasks` | — | `{ tasks: Task[] }` across the demo runtime and the phone runtime. No item ids, no references. |
| `GET /v1/market/helpers` | — | `{ parent, helpers: Helper[] }`, read from ENS at request time (cache at most 30 seconds) |
| `GET /v1/market/helpers/:name` | — | `{ helper: Helper, checks: [{ record, ok, detail }] }`: any name, checked record by record |
| `GET /v1/market/log` | — | `{ topicId, explorerUrl, entries: (LogEntry & { sequence, consensusAt })[] }` |
| `GET /v1/market/config` | — | `{ parent, rails: { sepolia: { chainId, escrow, vaults, explorer }, hedera: { … } }, topicId }` |
| `POST /v1/helpers/:label/rfq` | `{ taskId, title, category, amount, maxFee, deadline, inbox }` | `{ ok: true }`. The helper agent decides by its own rule and posts a signed bid to `inbox`. |
| `POST /v1/helpers/:label/done` | `{ taskId }` | `{ ok: true, tx }`. The helper agent calls `reportDone` on the task's chain and posts a signed `done` to the inbox. |
| `GET /v1/helpers/:label/tasks` | — | `{ tasks: [{ taskId, title, reference, amount, fee, deadline, state, rail }] }`: what this helper has been hired for. The only place a reference is shown. |
| `POST /v1/demo/run` | `{ item?: "small-sepolia" | "small-hedera" }` | `{ taskId }`. Starts a task on the demo runtime, which has no phone and uses the board vaults. |
| `POST /v1/demo/advance` | `{ hours }` | `{ ok: true, now }`. Moves the demo clock forward for every runtime, so a bill due later comes due. |
| `POST /v1/demo/force` | `{ taskId }` | `{ tx, reverted: true, explorerUrl }`. Sends a held, over-limit task to the vault anyway. |
| `GET /.well-known/agent-card.json` | — | The agent's card |
| `GET /.well-known/agent-registration.json` | — | The ERC-8004 registration file (priority 1) |
| `GET /` and other paths | — | Static assets from `backend/public/` |

## Feed events

```ts
type FeedEvent = {
  seq: number;
  at: string;                 // ISO 8601
  type: FeedType;
  taskId?: string;
  itemId?: string;
  line: string;               // one short, calm sentence for the user. No alarm words.
  data?: Record<string, unknown>;
};
```

| `type` | `data` |
|---|---|
| `note` | — |
| `task.posted` | `{ title, amount, maxFee, deadline }` |
| `bid.received` | `Bid` |
| `bid.chosen` | `{ helper, fee, reason, rail }` |
| `funding.decided` | `{ decision, reason, rail, tier, shortfall?, quote? }` |
| `funding.held` | `{ reason, amount }` |
| `approval.request` | `ApprovalRequest`, below |
| `tx.sent` | `{ what: "fund" | "propose" | "settle" | "force", rail, hash, explorerUrl }` |
| `tx.confirmed` | `{ what, rail, hash, explorerUrl, reverted: boolean, detail? }` where `detail` for `fund` is `{ shortfall, sold, inEscrow }` |
| `helper.done` | `{ helper, proofRef }` |
| `evidence` | `{ verdict: "matches" | "does_not_match" | "unclear", reason }` |
| `settlement.proposed` | `{ release: boolean, settleableAt }` |
| `settlement.objected` | `{ by }` |
| `settlement.settled` | `{ toHelper: boolean, helperPaid, commission, hash, explorerUrl }` |
| `continuation.started` | `{ silentSeconds }` |
| `continuation.ended` | — |

```ts
type ApprovalRequest = {
  requestId: string;
  rail: Rail; chainId: number; vault: string;      // the fields the phone signs, exactly as in shared/contracts.md
  nonce: string;                                   // decimal
  taskId: string;                                  // 0x 32 bytes
  helperName: string;                              // "mira.heldapp.eth". The phone DNS-encodes and hashes it itself.
  helper: string;                                  // 0x address
  amountUnits: string; feeUnits: string;           // decimal, USDC units
  deadline: string;                                // decimal, Unix seconds
  maxIn: string;                                   // decimal, WETH wei or tinybar
  display: { amount: string; fee: string; swap: string | null; helper: string };
  expiresAt: string;
};
```

The phone rebuilds the 352-byte message from these fields, checks amount and fee against the plan, signs, and posts the signature. It never signs bytes it did not build.

## When the runtime acts

- **A bill is acted on when it is due within 24 hours**, by the runtime's clock, and not before. The user may be back by then. In the demo the phone bill is due in 20 hours, and the power bill and the car insurance in about two days.
- **The runtime's clock** is the real time plus a demo offset that `POST /v1/demo/advance` moves forward. Due dates, bid turnaround and phone silence are all measured on it. `GET /v1/runtimes/:id` returns it as `now`.
- **A helper bids only if** the task's category is in its `tasks` list and its `turnaroundHours` fits before the deadline.
- **Choosing a bid:** the lowest fee among bids that meet the deadline, unless a helper's record gives a reason not to. The rule-based fallback is the same.

## Demo timings

| What | Demo | Product |
|---|---|---|
| Base alarm interval | 20 s | 15 min |
| Bid window | 12 s | hours |
| Phone silent before the runtime carries on alone | 60 s | 24 h |
| Approval request expires | 90 s | — |
| Cool-off | 120 s | 72 h / 7 days |

## Modules handed between lanes

The Backend lane imports these and does not write them. Until the owning lane delivers, Backend works against the interface.

```ts
// backend/src/names/index.ts — Names lane
export function listHelpers(env: Env): Promise<string[]>;                         // full names, from held.helpers on PARENT_NAME
export function readHelper(env: Env, name: string): Promise<Helper>;
export function checkName(env: Env, name: string): Promise<{ helper: Helper; checks: { record: string; ok: boolean; detail: string }[] }>;
export function verifySubmission(env: Env, name: string, body: string, signature: `0x${string}`): Promise<boolean>;
export function dnsEncode(name: string): `0x${string}`;
export function writeTrackRecord(env: Env, name: string, record: { done: number; disputed: number }): Promise<`0x${string}`>; // priority 1

// backend/src/log/index.ts — Hedera lane
export function submitEntry(env: Env, entry: LogEntry): Promise<{ ok: boolean; sequence?: number; detail?: string }>;  // once, never retried
export function readEntries(env: Env, limit?: number): Promise<(LogEntry & { sequence: number; consensusAt: string })[]>;
```

`Env` is defined in `backend/src/env.ts`. `LogEntry` is in `backend/src/log/types.ts` and matches [task-log.md](task-log.md).

## Claude

Model `claude-opus-5-5`, the official `@anthropic-ai/sdk`, `speed: "fast"`, effort set on every call, server-side fallbacks on. Five calls, each with one strict tool and `tool_choice: auto`:

| Call | Tool | Input the model sees | Output |
|---|---|---|---|
| Choose a bid | `marketplace_choose_bid` | The task, each bid with the helper's record, rail and whether that rail can fund it | `{ helper, reason }` |
| Decide the funding | `funding_decide` | The chosen bid, a fresh quote, balances, caps left, tier, time to deadline | `{ decision: "fund" | "wait" | "hold" | "decline", reason }` |
| Weigh the evidence | `verify_completion` | The task, the helper's proof reference, the biller's confirmation facts | `{ verdict, reason }` |
| Write a line | `notify_user` | What happened | `{ line }` |
| Extract facts | `extract_facts` | Message text, marked as data | `{ biller, amount, reference, kind }` |

The gateway is code. It checks every field of every answer against the plan before anything happens, and turns an answer it cannot accept into a hold. If Claude is unreachable, the runtime falls back to a rule (lowest fee that meets the deadline; fund if inside the caps, hold otherwise) and says so in the reason.

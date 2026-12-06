# What we are building

[← Plan index](README.md)

## The demo in one paragraph

Two real tasks, end to end, driven from an iPhone and kept going by a server when the phone is away. They are scenario B from the knowledge base. The user goes quiet and HELD asks. A helper pays the $64.20 phone bill, approved by the phone and funded on Ethereum Sepolia, and the money waits in escrow until the payment is confirmed and the cool-off has passed. Then the phone goes off. The server carries on alone with the $30 power bill, chooses a helper who is paid on Hedera, funds it there inside lower limits, and holds a larger bill for the user. Every money step is a real transaction a judge can open on a block explorer, and every decision is an entry in a public log. A public web page, the live board, shows the same tasks from the market's side and lets a judge run one.

We are not building the eleven life areas, the crisis pathway, identity checks, encrypted sync or dispute arbitration. Compliance and safety work comes after the hackathon.

## The four things that get built

| Thing | What it is |
|---|---|
| **iOS app** | Native SwiftUI. The user's view: ledger, plan, wallet, the ask, live activity, welcome back. Holds the approval key in the Secure Enclave. |
| **HELD runtime** | One Durable Object per user on Cloudflare, created at onboarding. It wakes on an alarm, checks progress and moves each task forward. It has an endpoint other agents submit to. It carries on alone if the phone dies. It writes the task log. |
| **Contracts** | The vault and the escrow on two chains, plus the helper names, the two swap routes and the task log they plug into. See [03-crypto.md](03-crypto.md). |
| **Live board** | A public page on the same Worker: helpers resolved from their names, tasks, bids, escrow state, the agent's decisions with their reasons, a helper's console, and **Run a demo task**. It is the live demo link the ENS prize requires. |

## The HELD runtime

This is the server-side half of HELD. The phone is the user's face and the approver. The runtime is the engine and the backup.

**Created at onboarding.** When the user finishes setup, the app calls `POST /v1/runtimes` with the plan, the critical tasks, the vaults' addresses and the phone's public keys. The Worker creates that user's Durable Object, stores the copy and sets the first alarm. From then on the runtime exists whether or not the app is open.

**It wakes on an alarm.** A Durable Object has one alarm. The runtime always sets it to the next moment something is due, or to the base interval if nothing is (20 seconds in the demo, 15 minutes in the product). Each time it wakes, in this order:

1. **Is the phone alive?** It compares the last heartbeat with the threshold: 60 seconds in the demo, 24 hours in the product (decision 30). If the user is in a Dark State and the phone has been silent that long, the runtime switches to carrying on alone.
2. **Is a critical task slipping?** Ordinary code lists what is due and unhandled. If the plan allows hiring for it, the runtime starts a task.
3. **Where is each open task?** It reads the escrow's state from the chain, then takes the next step for that task and no more:

   | The task is | The runtime |
   |---|---|
   | Posted, bid window open | Waits |
   | Posted, bid window closed | Reads each bidder's name: record, payment preference, address. Gets the balances and a live quote on each rail. Asks Claude to choose a bid, then checks the choice against the plan. |
   | Chosen | Gets a fresh quote and asks Claude to decide the funding: fund, wait, hold for the phone, or decline. To fund, it asks the phone to approve. If the runtime is carrying on alone, it funds within the server caps, and holds anything larger. |
   | Funded, not reported, before the deadline | Waits |
   | Funded, deadline passed | Proposes a refund |
   | Reported done | Looks for the biller's confirmation, asks Claude what the evidence shows, proposes release |
   | Proposed, cooling off | Waits. Tells the phone how long is left. |
   | Proposed, cool-off over | Settles |
4. **Sets the next alarm.**

Alarms can fire twice or late, so every step is safe to repeat: the runtime decides from the task's recorded state and the chain, never from "what I did last time".

**Other agents submit to it.** Each task gets an unguessable reply address, `POST /v1/inbox/:token`. Helper agents send bids, "done" reports, cancellations and questions there. Every submission names the sender's ENS name and carries a signature. The runtime resolves the name and accepts the submission only if the signature matches the address the name resolves to. An accepted submission wakes the runtime straight away. What a helper writes is passed to Claude as data, never as an instruction. Because the address is per task, a helper cannot tell that two tasks belong to the same person.

**If the phone dies.** The runtime carries on with critical tasks only. It cannot get a phone approval, so the vault applies the lower server caps. A task over those caps is held for the user, not attempted. It makes no settings changes and switches nothing on. When the phone comes back, the phone approves again and the welcome-back screen shows what the server did and what it held (decision 30). Stopping new hires after 14 days is written into the runtime but not shown in the demo.

**It keeps the task log.** Every decision goes to a Hedera Consensus Service topic, with the facts it was made from and the reason, for tasks on either chain. Entries are queued and sent after the step they describe, so a task never waits on the log. The format and the rules for writing it are in [03-crypto.md](03-crypto.md).

## What a judge sees

The video must be between two and four minutes, narrated by a person, recorded from the screen (the Simulator, not a filmed phone), and not sped up. Waiting may be cut, so the 2-minute cool-off and the minute of phone silence are cut and each cut is stated on screen.

| Time | Screen | What happens | What it shows |
|---|---|---|---|
| 0:00 | iPhone: Home | A Normal day. Four items: meds, phone bill ($64.20, due tomorrow), power bill ($30), car insurance ($58). | The person and the problem. Reminder mode. |
| 0:15 | iPhone: Plan and Wallet | Limits: $150 per task, $400 per week, helper fee up to $10, and $50 per task when the phone is off. Two balances: USDC and WETH on Sepolia, USDC and HBAR on Hedera. "HELD's key can only fund a task." | Limits are set on a good day and live on-chain |
| 0:30 | iPhone: lock screen | The phone goes quiet. One notification: "You've been quiet for a bit. Want me to take a few things off your plate?" **Yes, take over**. | Notice, then ask. The screen says 20 seconds stands in for two days. |
| 0:45 | iPhone: Activity, and the live board | The phone bill is posted. Three helpers, found by name, bid. HELD picks the $6 bid and says why in one line. | An agent hiring in a market, inside the user's caps |
| 1:05 | iPhone: Activity | The phone approves. The vault swaps exactly the $30.20 shortfall on Uniswap and moves $70.20 into escrow. Etherscan link. | The scoped key, the swap, the escrow, in one transaction |
| 1:25 | Live board: helper console | The helper sees "Pay $64.20 to the telco, ref ####" and nothing about the user. They mark it paid. | Helpers see only what the task needs |
| 1:40 | iPhone: Activity | The telco's "Payment received" message arrives. HELD matches amount and reference and proposes release. Countdown. | An independent check before any release |
| 1:55 | iPhone: Activity | The cool-off ends. The escrow pays the helper less the commission. The helper's track record updates on their name. | HELD never touches the money |
| 2:10 | iPhone, then the live board | The phone goes offline. A minute later the runtime wakes on its alarm and carries on alone with the power bill. The best bid is from `jo`, whose name says "pay me in USDC on Hedera". The board shows the facts, the live quote, the choice and the reason. | The backup when the phone dies. The name decides the chain. An agent making a decision. |
| 2:35 | HashScan | One transaction: about 10 HBAR sold on SaucerSwap for exactly the $25 shortfall, and $35 into escrow. Then the topic, with the decision entries in order. | A DeFi action on Hedera, and the audit trail |
| 2:55 | Live board, then HashScan | The car insurance is $58, which with the helper's fee is over the server's limit. HELD holds it: "Too large for me alone. I'll wait for you." We force the runtime to try anyway, and the vault reverts it. | A person approves large moves. The chain refuses, whatever the model says. |
| 3:15 | iPhone: Welcome back | The phone comes back. "Welcome back. Nothing is on fire." **What I did** (the power bill is marked "while your phone was off"), **Settling**, **What's waiting** (the car insurance, with **Approve**). | The calm return |
| 3:35 | Slide | One architecture picture, the three partners, what is a stand-in. | |

This runs to about 3:55. The limit is 4:00, so it is rehearsed against a timer and the Plan and Wallet shot is the first to shorten.

## The pieces, by lane

Five lanes run in parallel once the interfaces are frozen. Priority 0 is the demo. Priority 1 goes in if the lane is on time. Priority 2 only if everything else is done.

| # | Piece | Lane | Priority |
|---|---|---|---|
| 1 | HeldEscrow, with tests | Contracts | 0 |
| 2 | HeldVaultBase: caps, tiers, phone approval check, the two hooks, with tests | Contracts | 0 |
| 3 | HeldVaultSepolia: name resolution and the Uniswap shortfall swap, with tests on a Sepolia fork | Contracts | 0 |
| 4 | Deploy, fund and verify on Sepolia; addresses file | Contracts | 0 |
| 5 | Parent name, resolver, records for the agent and three helpers, one of them paid on Hedera | Names | 0 |
| 6 | Name-reading module for the Worker: list helpers, read records, payment preference and the Hedera address, check a signature against a name | Names | 0 |
| 7 | Track record written back after settlement, with a key that can write that one record | Names | 1 |
| 8 | Hedera funding, first transactions, and one exact-output swap on SaucerSwap from our key | Hedera | 0 |
| 9 | Task log: the topic, the writer inside the Worker, the mirror-node reader | Hedera | 0 |
| 10 | HeldVaultHedera: SaucerSwap hook, tinybar amounts, token association, with tests on mocks | Hedera | 0 |
| 11 | Deploy the escrow and vaults on Hedera testnet; associate, fund and verify | Hedera | 0 |
| 12 | The hold for the phone, and the forced over-limit attempt the vault reverts | Hedera, Backend | 0 |
| 13 | The agent's ERC-8004 identity on Hedera, linked from its ENS name | Hedera, Names | 1 |
| 14 | A phone-approved run on the Hedera rail | Hedera, App | 1 |
| 15 | Paying for one data call with x402 | Hedera | 2 |
| 16 | Runtime: onboarding, storage, alarm loop, task state machine, feed to the phone | Backend | 0 |
| 17 | Runtime: inbox for signed submissions from other agents | Backend | 0 |
| 18 | Runtime: carrying on alone when the phone is silent | Backend | 0 |
| 19 | Marketplace: post a task, find helpers by name, send bid requests, list tasks | Backend | 0 |
| 20 | Three helper agents, each with its own rule and key | Backend | 0 |
| 21 | Chain client for both rails: quote, fund, propose, settle | Backend, Hedera | 0 |
| 22 | Claude calls: choose a bid, decide the funding, weigh the evidence, write the lines, extract facts from a message | Backend | 0 |
| 23 | Live board page, with the decision log, the helper console and **Run a demo task** | App | 0 |
| 24 | iOS: Home, Plan, Wallet with both rails, Activity, Welcome back, onboarding call | App | 0 |
| 25 | iOS: approval key in the Secure Enclave, gateway check, signing | App | 0 |
| 26 | iOS: detector, the ask as a local notification with three buttons | App | 0 |
| 27 | iOS: demo inbox for the biller's message, demo controls | App | 0 |
| 28 | iOS: **Something's wrong** and **Pause HELD**, signed with the user's own key | App, Contracts | 1 |
| 29 | Raising a cap with the vault's delay | App, Contracts | 1 |
| 30 | iOS: a Shortcuts action that takes real SMS text on a device | App | 2 |

## What is real and what is a stand-in

| In the demo | Real | Stand-in, and what replaces it later |
|---|---|---|
| Vault, caps, swap, escrow, cool-off, payout | Yes, on Sepolia and on Hedera testnet | Test tokens. The cool-off is 2 minutes (decision 39). On Hedera the stablecoin is SaucerSwap's test USDC, not Circle's. |
| Helper names and records | Yes, ENSv2 on Sepolia | Three test helpers we created |
| Choosing the chain from the helper's name | Yes | On Hedera the runtime, not the vault, turns the name into an address |
| Bids | Yes: three separate helper agents answer bid requests and sign their bids | We run all three. Real helpers run their own. |
| Bid choice, funding decision, evidence check, wording | Yes: Claude | Prices on the two test pools are arbitrary, so the agent does not compare swap cost across chains yet |
| The task log | Yes, a Hedera Consensus Service topic | Entries are readable by anyone and hold no personal data. Later, hashes only. |
| The runtime, its alarm, the inbox, carrying on alone | Yes | Seconds stand in for hours |
| The phone's approval | Yes: Secure Enclave key, checked on-chain | In the Simulator the key is a software P-256 key in the Keychain |
| Paying the telco | No | The helper presses "mark as paid". A real helper pays with their own money. |
| The telco's "Payment received" SMS | No | A demo inbox in the app. On a device, a Shortcuts automation delivers the real SMS. |
| Dark State detection | Runs for real on app opens | Seconds stand in for days. No Screen Time data yet. |
| Sync to the server | Yes | Not encrypted in the demo. Called out in the README. |
| Identity checks, police checks, AML monitoring, the crisis pathway | No | After the hackathon |

## Repository layout

```
contracts/      Foundry: src/HeldEscrow.sol, src/HeldVaultBase.sol, src/HeldVaultSepolia.sol, src/HeldVaultHedera.sol,
                test/, script/, deployments/sepolia.json, deployments/hedera-testnet.json
chain/          TypeScript setup scripts: ENS names and records, Hedera funding and topic, the agent's identity
backend/        One Cloudflare Worker: src/runtime (Durable Object), src/market, src/helpers, src/chain (both rails),
                src/log (the task log), src/ai; public/ (live board)
ios/            SwiftUI app: project.yml (XcodeGen), Held/ (App, Screens, Core, Approval, API)
shared/         Frozen before the lanes start: abi/*.json, api.md, approval-message.md, names.md, task-log.md
FEEDBACK.md     Required by the Uniswap prize
README.md       What it is, how to run it, how the agent decides, addresses and transactions, what is a stand-in,
                security note, AI attribution
```

`shared/` is the contract between the lanes. It is written first and changed only by agreement.

## App screens

| Screen | Contents |
|---|---|
| **Home** | State line ("Normal" or "I've got the essentials"). Critical items with one calm line each. A **Take over** button. No red, no "overdue", no counts. |
| **Plan** | Critical tasks. What a helper may be hired for and the highest fee. Wallet limits, including the lower ones for when the phone is off. Agent switches for Bills and Helpers. |
| **Wallet** | Both vaults' addresses and balances, the caps read from each chain, what HELD's key can do, **Pause HELD**. |
| **Ask** | The notification and its in-app sheet: **Yes, take over · I'm OK · Not now**. |
| **Activity** | The live feed during a Dark State, one line per step, each money step with an explorer link for its chain. A countdown while a settlement cools off. |
| **Welcome back** | "Nothing is on fire." Then **What I did**, **Settling** (with **Something's wrong**), **What's waiting** (at most three, with **Approve** on anything the server held). Collapsed until tapped. Says which steps the server took alone. |
| **Demo controls** | Behind a long press: go quiet now, deliver the telco message, go offline, come back, reset. |

The voice follows [principles-and-voice.md](../kb/principles-and-voice.md): short, calm, no alarm words.

## Backend surface

One Worker. Two Durable Object classes: `Runtime` (one per user) and `Market` (one). Both use SQLite storage.

| Path | Who calls it | Purpose |
|---|---|---|
| `POST /v1/runtimes` | App, at onboarding | Create the user's runtime, store the plan and keys, set the first alarm. Returns the runtime's id and a token. |
| `PUT /v1/runtimes/:id/sync` | App | Update the plan, critical tasks and state |
| `POST /v1/runtimes/:id/heartbeat` | App | "The phone is alive" |
| `POST /v1/runtimes/:id/dark-state` | App | Enter or leave a Dark State |
| `GET /v1/runtimes/:id/feed` | App | WebSocket: live events and approval requests |
| `POST /v1/runtimes/:id/approvals` | App | A signed approval for a funding request, or one of the user's own actions |
| `POST /v1/runtimes/:id/confirmations` | App | Facts from a biller's message: biller, amount, reference |
| `POST /v1/inbox/:token` | Other agents | Signed submissions for one task: bid, done, cancel, message |
| `POST /v1/ai/extract` | App | The relay: message text in, structured facts out, nothing stored |
| `GET /v1/market/tasks`, `GET /v1/market/helpers` | Live board | Tasks, bids and helpers as resolved from their names |
| `GET /v1/market/log` | Live board, app | The task log, read from the mirror node and decoded |
| `POST /v1/helpers/:name/rfq` | Marketplace | A helper agent's bid endpoint, as published in its name's records |
| `POST /v1/helpers/:name/done` | Live board (helper console) | The human helper marks a task paid; their agent signs and submits it |
| `POST /v1/demo/run` | Live board | Start a task on the demo runtime with no phone attached |
| `POST /v1/demo/force` | Live board | Make the demo runtime send a held, over-limit task anyway, so the vault's refusal can be seen |
| `GET /.well-known/agent-card.json` | Other agents | What HELD's agent is and how to submit to it |
| `GET /.well-known/agent-registration.json` | The ERC-8004 registry's readers | The agent's registration file (priority 1) |
| `GET /` | Browser | The live board |

Feed events: `note`, `task.posted`, `bid.received`, `bid.chosen`, `funding.decided`, `funding.held`, `approval.request`, `tx.sent`, `tx.confirmed`, `helper.done`, `evidence`, `settlement.proposed`, `settlement.objected`, `settlement.settled`, `continuation.started`, `continuation.ended`.

The runtime id and token are random and unguessable. Proper authentication and device attestation are post-hackathon work.

## Claude's part

- **Decision 12 stands:** our own loop on the Messages API, run by the runtime. Model `claude-opus-5-5` through the official TypeScript SDK.
- **The state machine is code. Claude is called at five points:** choosing a bid, deciding the funding, weighing the evidence that a task was done, writing the lines the user sees, and extracting facts from a message. Each call gets strict tools (`marketplace_choose_bid`, `funding_decide`, `verify_completion`, `escrow_propose_settlement`, `notify_user`) and the gateway checks every field before anything happens. The commission is not visible to it.
- **Settings.** Effort is set on every call, because this model's default is `medium`. Fast mode is on for the demo. Server-side fallbacks are on, so a refusal never reaches the user as an error.
- **Untrusted content.** Helper messages, receipts and biller messages arrive inside tool results, marked as data. Token names and symbols read from any chain or API are never passed to Claude: some Hedera test tokens have names written as instructions to agents. Token ids are constants.
- **Moving the loop onto the phone** is post-hackathon work. The gateway and the key are already there.

## Cut lines

If a lane is late at the two-hour mark, cut in this order: the x402 payment (15), raising a cap (29), a phone-approved run on Hedera (14), the ERC-8004 identity (13), track record write-back (7), **Something's wrong** and **Pause** (28). Never cut the Sepolia swap, the names, the runtime's alarm loop, the live board, the SaucerSwap swap or the task log. See [06-schedule.md](06-schedule.md) for the checkpoints.

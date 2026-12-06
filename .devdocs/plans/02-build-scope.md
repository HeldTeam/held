# What we are building

[← Plan index](README.md)

## The demo in one paragraph

One real task, end to end, on Ethereum Sepolia, driven from an iPhone and kept going by a server when the phone is away. It is scenario B from the knowledge base: the user goes quiet, HELD asks, a helper pays the $64.20 phone bill, and the money waits in escrow until the payment is confirmed and the cool-off has passed. Every money step is a real transaction a judge can open on a block explorer. A public web page, the live board, shows the same task from the market's side and lets a judge run one.

We are not building the eleven life areas, the crisis pathway, identity checks, encrypted sync or dispute arbitration. Compliance and safety work comes after the hackathon.

## The four things that get built

| Thing | What it is |
|---|---|
| **iOS app** | Native SwiftUI. The user's view: ledger, plan, wallet, the ask, live activity, welcome back. Holds the approval key in the Secure Enclave. |
| **HELD runtime** | One Durable Object per user on Cloudflare, created at onboarding. It wakes on an alarm, checks progress and moves each task forward. It has an endpoint other agents submit to. It carries on alone if the phone dies. |
| **Contracts** | The vault and the escrow, plus the governed account, the helper names and the swap route they plug into. See [03-crypto.md](03-crypto.md). |
| **Live board** | A public page on the same Worker: helpers resolved from their names, tasks, bids, escrow state, a helper's console, and **Run a demo task**. It is the live demo link the ENS prize requires. |

## The HELD runtime

This is the server-side half of HELD. The phone is the user's face and the approver. The runtime is the engine and the backup.

**Created at onboarding.** When the user finishes setup, the app calls `POST /v1/runtimes` with the plan, the critical tasks, the vault's address and the phone's public keys. The Worker creates that user's Durable Object, stores the copy and sets the first alarm. From then on the runtime exists whether or not the app is open.

**It wakes on an alarm.** A Durable Object has one alarm. The runtime always sets it to the next moment something is due, or to the base interval if nothing is (20 seconds in the demo, 15 minutes in the product). Each time it wakes, in this order:

1. **Is the phone alive?** It compares the last heartbeat with the threshold: 60 seconds in the demo, 24 hours in the product (decision 30). If the user is in a Dark State and the phone has been silent that long, the runtime switches to carrying on alone.
2. **Is a critical task slipping?** Ordinary code lists what is due and unhandled. If the plan allows hiring for it, the runtime starts a task.
3. **Where is each open task?** It reads the escrow's state from the chain, then takes the next step for that task and no more:

   | The task is | The runtime |
   |---|---|
   | Posted, bid window open | Waits |
   | Posted, bid window closed | Asks Claude to choose a bid, then checks the choice against the plan |
   | Chosen | Asks the phone to approve. If the runtime is carrying on alone, funds within the server caps. |
   | Funded, not reported, before the deadline | Waits |
   | Funded, deadline passed | Proposes a refund |
   | Reported done | Looks for the biller's confirmation, asks Claude what the evidence shows, proposes release |
   | Proposed, cooling off | Waits. Tells the phone how long is left. |
   | Proposed, cool-off over | Settles |
4. **Sets the next alarm.**

Alarms can fire twice or late, so every step is safe to repeat: the runtime decides from the task's recorded state and the chain, never from "what I did last time".

**Other agents submit to it.** Each task gets an unguessable reply address, `POST /v1/inbox/:token`. Helper agents send bids, "done" reports, cancellations and questions there. Every submission names the sender's ENS name and carries a signature. The runtime resolves the name and accepts the submission only if the signature matches the address the name resolves to. An accepted submission wakes the runtime straight away. What a helper writes is passed to Claude as data, never as an instruction. Because the address is per task, a helper cannot tell that two tasks belong to the same person.

**If the phone dies.** The runtime carries on with critical tasks only. It cannot get a phone approval, so the vault applies the lower server caps. It makes no settings changes and switches nothing on. When the phone comes back, the phone approves again and the welcome-back screen shows what the server did (decision 30). Stopping new hires after 14 days is written into the runtime but not shown in the demo.

## What a judge sees

The video must be between two and four minutes, narrated by a person, recorded from the screen (the Simulator, not a filmed phone), and not sped up. Waiting may be cut, so the 2-minute cool-off is cut and the cut is stated on screen.

| Time | Screen | What happens | What it shows |
|---|---|---|---|
| 0:00 | iPhone: Home | A Normal day. Three critical items: meds, phone bill ($64.20, due tomorrow), cat food. | The person and the problem. Reminder mode. |
| 0:15 | iPhone: Plan and Wallet | Caps: $150 per task, $400 per week, helper fee up to $10, ETH may be swapped. The vault holds 40 USDC and some WETH. "HELD's key can only fund a task." | Limits are set on a good day and live on-chain |
| 0:30 | iPhone: lock screen | The phone goes quiet. One notification: "You've been quiet for a bit. Want me to take a few things off your plate?" **Yes, take over**. | Notice, then ask. The screen says 20 seconds stands in for two days. |
| 0:45 | iPhone: Activity, and the live board | The task is posted. Three helpers, found by name, bid. HELD picks the $6 bid and says why in one line. | An agent hiring in a market, inside the user's caps |
| 1:05 | iPhone: Activity | The phone approves. The vault swaps exactly the $30.20 shortfall and moves $70.20 into escrow. Explorer link. | The scoped key, the swap, the escrow, in one transaction |
| 1:25 | Live board: helper console | The helper sees "Pay $64.20 to the telco, ref ####" and nothing about the user. They mark it paid. | Helpers see only what the task needs |
| 1:40 | iPhone: Activity | The telco's "Payment received" message arrives. HELD matches amount and reference and proposes release. Countdown. | An independent check before any release |
| 2:00 | iPhone: Activity | The cool-off ends. The escrow pays the helper less the commission. The helper's track record updates on their name. | HELD never touches the money |
| 2:15 | iPhone: Welcome back | "Welcome back. Nothing is on fire." **What I did**, **Settling**, **What's waiting**. | The calm return |
| 2:30 | Explorer | **Allowed and rejected.** The funding transaction that went through. Then HELD's key tries to send USDC out, and the governed account reverts it. Then a task over the cap, and the vault reverts it. | The chain refuses, whatever the model says. Required by the Bloxchain prize. |
| 2:55 | iPhone and live board | The phone goes offline mid-task. A minute later the runtime carries on by itself, inside the lower server cap. | The backup when the phone dies |
| 3:20 | Slide | One architecture picture, the three partners, what is a stand-in. | |

## The pieces, by lane

Five lanes run in parallel once the interfaces are frozen. Priority 0 is the demo. Priority 1 goes in if the lane is on time.

| # | Piece | Lane | Priority |
|---|---|---|---|
| 1 | HeldEscrow, with tests | Contracts | 0 |
| 2 | HeldVault: caps, phone approval check, name resolution, shortfall swap, with tests on a Sepolia fork | Contracts | 0 |
| 3 | Deploy, fund and verify on Sepolia; addresses file | Contracts | 0 |
| 4 | Parent name, resolver, records for the agent and three helpers | Names | 0 |
| 5 | Name-reading module for the Worker (list helpers, read records, check a signature against a name) | Names | 0 |
| 6 | Track record written back after settlement, with a key that can write that one record | Names | 1 |
| 7 | Governed account: create, register the function, create the role, point the vault at it | Governance | 0 |
| 8 | Allowed and rejected transactions through the account, and the Worker's signing path | Governance | 0 |
| 9 | A time-locked request shown pending | Governance | 1 |
| 10 | Runtime: onboarding, storage, alarm loop, task state machine, feed to the phone | Backend | 0 |
| 11 | Runtime: inbox for signed submissions from other agents | Backend | 0 |
| 12 | Runtime: carrying on alone when the phone is silent | Backend | 0 |
| 13 | Marketplace: post a task, find helpers by name, send bid requests, list tasks | Backend | 0 |
| 14 | Three helper agents, each with its own rule and key | Backend | 0 |
| 15 | Chain client and relayer: quote, fund, propose, settle | Backend | 0 |
| 16 | Claude calls: choose a bid, weigh the evidence, write the lines, extract facts from a message | Backend | 0 |
| 17 | Live board page, with the helper console and **Run a demo task** | App | 0 |
| 18 | iOS: Home, Plan, Wallet, Activity, Welcome back, onboarding call | App | 0 |
| 19 | iOS: approval key in the Secure Enclave, gateway check, signing | App | 0 |
| 20 | iOS: detector, the ask as a local notification with three buttons | App | 0 |
| 21 | iOS: demo inbox for the biller's message, demo controls | App | 0 |
| 22 | iOS: **Something's wrong** and **Pause HELD**, signed with the user's own key | App, Contracts | 1 |
| 23 | Raising a cap with the vault's delay | App, Contracts | 1 |
| 24 | iOS: a Shortcuts action that takes real SMS text on a device | App | 2 |

## What is real and what is a stand-in

| In the demo | Real | Stand-in, and what replaces it later |
|---|---|---|
| Vault, caps, swap, escrow, cool-off, payout | Yes, on Sepolia | Test tokens. The cool-off is 2 minutes (decision 39). |
| The governed account and the agent's role | Yes, the official Bloxchain deployment | The owner key is a setup key. Later, the user's passkey. |
| Helper names and records | Yes, ENSv2 on Sepolia | Three test helpers we created |
| Bids | Yes: three separate helper agents answer bid requests and sign their bids | We run all three. Real helpers run their own. |
| Bid choice, evidence check, wording | Yes: Claude | — |
| The runtime, its alarm, the inbox, carrying on alone | Yes | Seconds stand in for hours |
| The phone's approval | Yes: Secure Enclave key, checked on-chain | In the Simulator the key is a software P-256 key in the Keychain |
| Paying the telco | No | The helper presses "mark as paid". A real helper pays with their own money. |
| The telco's "Payment received" SMS | No | A demo inbox in the app. On a device, a Shortcuts automation delivers the real SMS. |
| Dark State detection | Runs for real on app opens | Seconds stand in for days. No Screen Time data yet. |
| Sync to the server | Yes | Not encrypted in the demo. Called out in the README. |
| Identity checks, police checks, AML monitoring, the crisis pathway | No | After the hackathon |

## Repository layout

```
contracts/      Foundry: src/HeldVault.sol, src/HeldEscrow.sol, test/, script/, deployments/sepolia.json
chain/          TypeScript setup scripts: ENS names and records, governed account, allowed and rejected runs
backend/        One Cloudflare Worker: src/runtime (Durable Object), src/market, src/helpers, src/chain, src/ai; public/ (live board)
ios/            SwiftUI app: project.yml (XcodeGen), Held/ (App, Screens, Core, Approval, API)
shared/         Frozen before the lanes start: abi/*.json, api.md, approval-message.md, names.md
FEEDBACK.md     Required by the Bloxchain and Uniswap prizes
README.md       What it is, how to run it, addresses and transactions, what is a stand-in, security note, AI attribution
```

`shared/` is the contract between the lanes. It is written first and changed only by agreement.

## App screens

| Screen | Contents |
|---|---|
| **Home** | State line ("Normal" or "I've got the essentials"). Critical items with one calm line each. A **Take over** button. No red, no "overdue", no counts. |
| **Plan** | Critical tasks. What a helper may be hired for and the highest fee. Wallet limits. Agent switches for Bills and Helpers. |
| **Wallet** | The vault's address and balances, the caps read from the chain, what HELD's key can do, **Pause HELD**. |
| **Ask** | The notification and its in-app sheet: **Yes, take over · I'm OK · Not now**. |
| **Activity** | The live feed during a Dark State, one line per step, each money step with an explorer link. A countdown while a settlement cools off. |
| **Welcome back** | "Nothing is on fire." Then **What I did**, **Settling** (with **Something's wrong**), **What's waiting** (at most three). Collapsed until tapped. Says which steps the server took alone. |
| **Demo controls** | Behind a long press: go quiet now, deliver the telco message, go offline, reset. |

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
| `POST /v1/helpers/:name/rfq` | Marketplace | A helper agent's bid endpoint, as published in its name's records |
| `POST /v1/helpers/:name/done` | Live board (helper console) | The human helper marks a task paid; their agent signs and submits it |
| `POST /v1/demo/run` | Live board | Start a task on the demo runtime with no phone attached |
| `GET /.well-known/agent-card.json` | Other agents | What HELD's agent is and how to submit to it |
| `GET /` | Browser | The live board |

Feed events: `note`, `task.posted`, `bid.received`, `bid.chosen`, `approval.request`, `tx.sent`, `tx.confirmed`, `helper.done`, `evidence`, `settlement.proposed`, `settlement.objected`, `settlement.settled`, `continuation.started`, `continuation.ended`.

The runtime id and token are random and unguessable. Proper authentication and device attestation are post-hackathon work.

## Claude's part

- **Decision 12 stands:** our own loop on the Messages API, run by the runtime. Model `claude-opus-5-5` through the official TypeScript SDK.
- **The state machine is code. Claude is called at four points:** choosing a bid, weighing the evidence that a task was done, writing the lines the user sees, and extracting facts from a message. Each call gets strict tools (`marketplace_choose_bid`, `verify_completion`, `escrow_propose_settlement`, `notify_user`) and the gateway checks every field before anything happens. The commission is not visible to it.
- **Settings.** Effort is set on every call, because this model's default is `medium`. Fast mode is on for the demo. Server-side fallbacks are on, so a refusal never reaches the user as an error.
- **Untrusted content.** Helper messages, receipts and biller messages arrive inside tool results, marked as data.
- **Moving the loop onto the phone** is post-hackathon work. The gateway and the key are already there.

## Cut lines

If a lane is late at the two-hour mark, cut in this order: raising a cap (23), the pending time-lock (9), track record write-back (6), **Something's wrong** and **Pause** (22). Never cut the swap, the names, the runtime's alarm loop or the live board. See [06-schedule.md](06-schedule.md) for the checkpoints.

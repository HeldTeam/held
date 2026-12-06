# How the final service works

[← Plan index](README.md)

This page describes the product as it would run for real users. The demo is a cut-down version of the same system. [02-build-scope.md](02-build-scope.md) says which parts are real in the demo and which are stand-ins.

## In one paragraph

HELD is an iOS app, a server-side runtime for each user, and a few on-chain pieces. The app keeps the user's ledger and handoff plan, notices when they go quiet, and holds a key that can do exactly one thing with their wallet: approve funding a task. The runtime is created when the user is onboarded. It wakes on a timer, checks how each task is going, takes submissions from helpers' agents, and carries on alone if the phone goes dead. On-chain, the user's own wallet holds the money and enforces the spending caps, and an escrow contract holds each task's money until the work is checked and a cool-off has passed. A helper says in their public name how they want to be paid, and HELD pays on that chain. Every decision the agent makes is written, with its reason, to a public log nobody can reorder. HELD never holds the user's funds and has no way to send them anywhere except a chosen helper or back to the user.

## The parts

| Part | Runs on | What it does | What it can't do |
|---|---|---|---|
| **HELD app** | The user's iPhone | Keeps the ledger and the plan. Detects a Dark State. Checks every action against the plan (the permission gateway). Holds the phone key. Shows the crisis pathway offline. | Move money anywhere except into escrow for a task the plan allows |
| **HELD runtime** | Cloudflare, one Durable Object per user, created at onboarding | Keeps the encrypted copy of the critical tasks, plan and task log. Wakes on an alarm, checks each task's progress and takes its next step. Receives signed submissions from other agents. Carries on by itself if the phone has been silent for 24 hours, with its own key and lower caps. | Switch on agents, change settings or raise limits |
| **User's wallet** | Each chain the user keeps money on | A vault that holds the user's stablecoins and other tokens and has one spending function. It checks the per-task, daily and weekly caps and the fee cap, swaps only the shortfall into stablecoins, then pays into escrow. | Pay anyone directly. Its only destination is the escrow contract, and HELD's keys can call that one function and nothing else. |
| **Escrow contract** | The same chains | Holds each task's bill amount plus the helper's fee. Pays the helper or refunds the user, and only after a cool-off. | Be upgraded, paused or redirected. It has no owner. |
| **Helper registry** | ENS | One name per helper, carrying their payout addresses, the chain and token they want to be paid in, where to send bid requests, their skills and their track record | Reveal anything about users. It only describes helpers. |
| **Task log** | Hedera Consensus Service | One entry per decision: what the agent knew, what it chose and why, in an order and with a time the network sets. The user, a helper or an arbitrator can check it afterwards. | Be edited or reordered by HELD. It holds no personal details: hashes on the topic, readable copies in the runtime. |
| **Marketplace service** | Cloudflare | Posts tasks, finds helpers by name, sends them bid requests, runs helper checks | See the ledger, the plan or any health information |
| **AI relay** | Cloudflare Worker | Adds the API key and forwards requests to Claude. Stores nothing. | Act. It has no keys and no state. |
| **Helper app and helper agent** | Helper's phone or browser | The helper sets their own rules (task types, lowest fee, hours). Their agent answers bid requests within those rules. The helper does the task and reports it with proof. | See who the user is or why they need help |

## One task, start to finish

The example is the phone bill from scenario B in the knowledge base: $64.20 due tomorrow, wallet holding $40 in stablecoins and some ETH.

1. **Notice.** The app sees phone use and app opens well below the user's baseline and asks once: "You've been quiet for a bit. Want me to take a few things off your plate?" The user taps **Yes, take over**.
2. **Find what's slipping.** Ordinary code lists the critical tasks that are due and unpaid. The phone bill needs a fiat payment, so it needs a person.
3. **Post.** The agent posts only what a helper needs: pay $64.20 to the telco, reference, by 5 pm tomorrow, fee up to $10.
4. **Bids.** The marketplace looks up helpers in the registry and sends each one's bid endpoint a request. Helper agents answer by submitting a signed bid to the task's reply address on the user's runtime. Three bids come back: $6, $8, and $5 with a two-day turnaround.
5. **Choose.** The agent picks the $6 bid, because it meets the deadline and the helper has a good record. The gateway checks the fee against the plan's cap before anything else happens.
6. **Fund.** The phone key approves one instruction: fund this task with $64.20 plus $6 for this helper. The wallet checks the approval and the caps, swaps just enough ETH to cover the missing $30.20, and moves $70.20 into escrow. Nothing else leaves the wallet.
7. **Do.** The helper pays the bill with their own money and their agent submits a "done" report, with a receipt reference.
8. **Check.** The telco's "payment received" message reaches the user's phone. The app matches the amount and reference. That is HELD's independent check.
9. **Propose.** HELD proposes release. The cool-off starts: 72 hours when HELD checked the work itself, 7 days when it didn't.
10. **Settle.** If nobody objects, anyone can trigger the payout once the cool-off ends. The helper receives $70.20 less HELD's flat commission, and the commission goes to HELD. If the user or the helper objects, the funds freeze and the dispute route in decision 26 applies.
11. **Come back.** The user opens the app: "Welcome back. Nothing is on fire." The bill shows under **What I did** or **Settling**, with a **Something's wrong** button.

## Payment rails

A helper chooses how they are paid. Their name carries a payment preference: a token on a chain. The demo has two rails, Ethereum and Hedera, and the design allows more.

- **The rail is part of choosing a bid.** A bid can only win if the user's vault on that helper's chain can cover it inside the caps.
- **Each rail has the same two contracts**, a vault and an escrow, with the same limits and the same cool-off. Only the swap route differs: Uniswap on Ethereum, SaucerSwap on Hedera.
- **Before funding, the agent decides** from a live price: fund now, wait and price again, hold for the user, or decline. Code checks that answer against the plan, and the vault checks the caps again.
- **Large moves wait for a person.** When the phone is silent, anything over the lower server limit is held until the user is back.
- **Why Hedera as a rail:** fees are small and fixed in dollar terms, payments are final in seconds, and its Consensus Service gives the task log an order and a clock that HELD does not control.

## Who can move money

| Key or role | What it may do | What stops it doing more |
|---|---|---|
| **The user** (wallet owner) | Anything with their own wallet. Revoke HELD's keys at once. Object to a settlement. | Raising a cap or switching an agent on waits 24 hours |
| **HELD's phone key** | Approve one specific funding request | The wallet checks the approval and enforces the plan's caps |
| **HELD's server key** | Carry a funding request to the wallet. Without the phone's approval the wallet applies lower caps. | The wallet lets it call that one function only. Acting alone starts after 24 hours without the phone and stops hiring after 14 days. |
| **HELD's settlement role** | Propose a release or a refund on a funded task | The escrow contract makes every proposal wait out the cool-off, and offers only two destinations |
| **The helper** | Report a task done. Object to a refund. | Can't release funds to themselves |
| **The arbitrator** | Decide a task that is still disputed | Can only choose the helper or the user |
| **Anyone** | Trigger a payout once the cool-off has ended | The contract checks the time and the state |

The model never holds a key. A compromised model, phone or server can at worst fund a task within the caps, and that money still sits in escrow through a cool-off the user can object to.

## What the AI does and what code does

| Ordinary code | The AI (Claude, through the relay) |
|---|---|
| Dark State detection and the ask | Reading a bill or a confirmation message and pulling out the facts |
| Due dates, critical tasks, what's slipping | Choosing between bids, with a reason, inside the caps |
| Reading names, balances and live prices | Deciding whether to fund now, wait for a better price, or hold for the user |
| Permissions, caps, cool-offs, quiet hours | Comparing a helper's proof with the biller's confirmation and saying what the evidence shows |
| Signing and sending transactions | Writing the short, calm lines the user sees, and the summary when they come back |
| Crisis routing | Nothing in the crisis pathway. It is fixed and works offline. |

Each AI answer goes through the gateway as structured data. If a field is outside the plan, the action is refused or becomes a draft for the user.

## What changes because it's an iPhone

The knowledge base set platform limits aside (decision 19). These are the ones that shape an iOS build, and how the product handles each.

| The knowledge base says | iOS allows | What HELD does on iOS |
|---|---|---|
| Read SMS for bills and payment confirmations | Apps can't read the SMS inbox | A Shortcuts automation hands messages from chosen billers to HELD, and the user can share a message into HELD. Email carries most bills and receipts. |
| Read the call log | Not available to apps | Dropped on iOS. Missed-call follow-ups come from voicemail emails or the user. |
| Read email | Available through Gmail and Outlook sign-in, or a forwarding address | Extraction still happens on the phone |
| Detect inactivity from phone use | Only through the Screen Time (Device Activity) entitlement, which Apple must approve | App opens and slipping critical tasks first. Screen Time data once the entitlement is granted. |
| Run regularly in the background | Background time is short and not guaranteed | The runtime keeps time with its alarm and sends a push when something needs the phone's key |

## How HELD earns money

A flat commission per task, fixed in the escrow contract when it is deployed and taken from the helper's payout at release (decision 23). Refunds carry no commission. Users pay HELD nothing. Because the commission is flat, which bid wins makes no difference to HELD's income.

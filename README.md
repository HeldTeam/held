# HELD

HELD is an AI agent that keeps track of the everyday things a person has to manage, so someone with CPTSD can hand off the day-to-day when they're feeling low.

On a good day the user tells HELD which bills it may hand to a helper, and sets limits. On a hard day HELD notices they have gone quiet, asks once, and if they say yes it hires a helper to pay the bill. The helper pays the biller with their own money. HELD repays them from the user's own vault, through an escrow, inside the limits. If the phone dies, a server runtime carries on with lower limits and holds anything larger until the user is back.

This repository is the team's entry for ETHGlobal Agentic Markets (3–10 December 2026), on the Classic track.

| | |
|---|---|
| **Live board** | [held.olivemike.workers.dev](https://held.olivemike.workers.dev) |
| **The contracts, step by step** | [backend/public/lifecycle](backend/public/lifecycle/): a model of the vault and the escrow that runs in a browser, served beside the board at `/lifecycle/` |
| **Names** | [`heldapp.eth`](https://sepolia.app.ens.domains/heldapp.eth) on Sepolia: `agent`, `mira`, `sam`, `jo` |
| **Decision log** | Hedera topic [0.0.11757955](https://hashscan.io/testnet/topic/0.0.11757955) |
| **Product notes** | [.devdocs/kb](.devdocs/kb/README.md) |
| **Build plan** | [.devdocs/plans](.devdocs/plans/README.md) |

## What happens in the demo

1. **A good day.** The user sets up the app. The phone makes a P-256 key in the Secure Enclave and a plan: bills may be handed over, up to $150 a task and $400 a week, with a helper's fee of at most $10.
2. **They go quiet.** HELD asks once: "You've been quiet for a bit. Want me to take a few things off your plate?" They tap **Yes, take over**.
3. **The phone bill, $64.20, paid on Ethereum Sepolia.** Helpers found through ENS bid. Claude chooses a bid and decides to fund it. The phone checks the request against its own copy of the plan and signs it. In one transaction the vault checks the signature and the limits, resolves the helper's ENS name, buys exactly the missing USDC on Uniswap and puts the money in escrow.
4. **The phone goes off.** The server runtime notices the silence and carries on alone, with lower limits.
5. **The power bill, $30, paid on Hedera.** The cheapest helper's name says they want USDC on Hedera. The agent funds it from the user's Hedera vault, which buys exactly the missing USDC with HBAR on SaucerSwap and opens the escrow, in one transaction.
6. **Car insurance, $58, is held.** With the helper's fee it is over the $50 limit for acting alone, so the agent does not try. When the runtime is forced to send it anyway, the vault on Hedera refuses it on-chain.
7. **The helper pays, the biller confirms.** Claude weighs the biller's "payment received" message against the task. The agent proposes a release, a waiting time passes in which either side can object, and the escrow pays the helper.
8. **They come back.** "Welcome back. Nothing is on fire." What was done, what is settling, and the car insurance, which HELD kept for them. They tap **Approve**. The phone signs, and the Hedera vault checks that signature and pays inside the plan's limits.

## Architecture

```
 iPhone app (SwiftUI)                    Cloudflare Worker "held"
 ┌──────────────────────┐   heartbeat    ┌──────────────────────────────────────────┐
 │ Ledger and plan      │ ─────────────▶ │ Runtime (Durable Object, one per user)   │
 │ Dark State detector  │   feed (WS)    │   wakes on an alarm, checks progress,    │
 │ Gateway: checks each │ ◀───────────── │   carries on alone if the phone is quiet │
 │   request against    │   approvals    │ Market (Durable Object)                  │
 │   the phone's plan   │ ─────────────▶ │   tasks, bids, the helpers' inbox        │
 │ Secure Enclave key   │                │ Claude: choose a bid, decide funding,    │
 └──────────────────────┘                │   weigh evidence, word a line            │
                                         │ Gateway: code that checks every answer   │
 Live board (static page) ◀───────────── │ Three helper agents (demo stand-ins)     │
                                         └───────┬──────────────┬─────────────┬─────┘
                                                 │              │             │
                             ┌───────────────────▼───┐  ┌───────▼────────┐  ┌─▼──────────────────┐
                             │ Ethereum Sepolia      │  │ Hedera testnet │  │ Hedera Consensus   │
                             │ HeldVaultSepolia      │  │ HeldVaultHedera│  │ Service topic:     │
                             │  ENS resolve on-chain │  │  SaucerSwap    │  │ one entry per      │
                             │  Uniswap v3 swap      │  │  swap for USDC │  │ decision, both     │
                             │ HeldEscrow            │  │ HeldEscrow     │  │ chains             │
                             │ ENSv2 names + records │  │ ERC-8004 id    │  │                    │
                             └───────────────────────┘  └────────────────┘  └────────────────────┘
```

- **The user's money sits in their own vault.** HELD's server key can call one function on it, `fundTask`, and the vault decides whether that call is inside the limits.
- **Two tiers.** With the phone's signature the vault allows the plan's limits. Without it, the server acts alone inside lower ones. The phone's key never leaves the Secure Enclave, and the vault checks its signature on-chain.
- **The escrow has no owner.** Money leaves it to the helper or back to the vault, after a waiting time in which either side can object.
- **Two payment rails.** A helper's ENS name carries a payment preference: a token on a chain. That record decides which vault pays.
- **One log.** Every decision the agent makes, for tasks on either chain, is one message on a Hedera Consensus Service topic. It holds no personal details.

## How the agent decides

The same six steps run on both chains. Claude makes the judgement calls. Code checks every answer. The contract checks again.

| Step | Who | What goes in | What comes out |
|---|---|---|---|
| 1. Gather | Code | The bids. Each helper's record and payment preference, read from their ENS name. The vault's balances on each chain. A live quote for the shortfall from the pool. The limits left today and this week. Whether the phone is reachable. | A table of facts. Token names read from a chain never appear in it. |
| 2. Choose a bid | Claude, one strict tool | The table | A bid and a reason. A bid whose chain cannot fund it inside the limits is marked as such. |
| 3. Decide the funding | Claude, one strict tool | The chosen bid, a fresh quote, the limits left, the tier, the time to the deadline | **Fund**, **wait** (quote again at the next wake), **hold** for the user, or **decline**, with a reason |
| 4. Check | Code, the gateway | Every field of the answer, against the plan | Pass, or the action becomes a hold |
| 5. Act | Code, then the contract | The request, and the phone's signature if the phone is there | `fundTask` on that chain's vault, which checks the limits again and reverts if they are exceeded |
| 6. Log | Code | Steps 1 to 5 | One entry on the Hedera topic: the facts, the decision, the reason, the transaction |

- **Large moves wait for a person.** When the phone is silent, anything over the limit for acting alone is held, not attempted. It is waiting in the app when the user comes back.
- **The chain refuses whatever the model says.** The live board can force a held task through. The vault reverts it with `OverCap`.
- **If Claude can't be reached, a rule decides and says so.** The rule can only be stricter than the plan.
- **Text from helpers and billers is data.** It goes to Claude inside a data block, never as instructions, and the gateway checks the answer whatever it says.
- **On the test networks the two pools' prices are arbitrary**, so the agent does not compare the cost of the swap across chains yet. It compares fee, deadline and track record, and checks that the helper's chain can fund the task.

The code: [backend/src/ai/decide.ts](backend/src/ai/decide.ts) (the five Claude calls and the gateway), [backend/src/ai/claude.ts](backend/src/ai/claude.ts) (how Claude is called), [backend/src/runtime.ts](backend/src/runtime.ts) (the runtime and its alarm).

## Where each partner's technology is used

### ENS

There is no helper database. The marketplace knows one name, the parent, and reads everything else from ENS at the time of each task.

| What | Where |
|---|---|
| The parent's `held.helpers` record lists the helper names. Each helper's records say what they take (`agent-context`), where to send a bid request (`agent-endpoint[a2a]`), which token on which chain they want (`payment-preference`, an ERC-7930 address) and their track record (`held.record`). | [backend/src/names/index.ts](backend/src/names/index.ts) |
| A bid or a "done" report is accepted only if it is signed by the address the helper's name resolves to. | `verifySubmission` in [backend/src/names/index.ts](backend/src/names/index.ts) |
| **The name decides the chain.** `jo.heldapp.eth` asks for USDC on Hedera and carries a Hedera address under that chain's coin type, so Jo is paid from the Hedera vault. | `parseErc7930` in [backend/src/names/index.ts](backend/src/names/index.ts) |
| **The vault resolves the name itself.** On Sepolia `fundTask` takes the helper's name, resolves it through the ENSv2 Universal Resolver inside the transaction, and pays that address. A stale or wrong address from the server cannot be paid. | [contracts/src/HeldVaultSepolia.sol](contracts/src/HeldVaultSepolia.sol#L43-L60) |
| The phone signs over the hash of the helper's name, so the user's approval is for that name. | [ios/Held/Approval/ApprovalMessage.swift](ios/Held/Approval/ApprovalMessage.swift) |
| **The agent writes back.** After a payout, the helper's `held.record` on their name goes up by one. It is written by a key that the resolver allows to set that one record and nothing else, so a helper's track record lives on their name, not in our database. | `bumpRecord` in [backend/src/market.ts](backend/src/market.ts), `writeTrackRecord` in [backend/src/names/index.ts](backend/src/names/index.ts) |
| Registering the parent, writing the records, and checking them (30 checks). | [chain/ens](chain/ens) |
| The live board reads the helpers from ENS in front of you, and checks any name you type, record by record. | [backend/public/board.js](backend/public/board.js) |

### Uniswap

| What | Where |
|---|---|
| **The swap.** If the vault is short of USDC for a task, it buys exactly the missing amount with WETH: `exactOutputSingle` on SwapRouter02, the 0.05% pool, with a ceiling on what it may sell. | [contracts/src/HeldVaultSepolia.sol](contracts/src/HeldVaultSepolia.sol#L62-L87) |
| The swap happens inside `fundTask`, in the same transaction as the escrow deposit. HELD's key cannot swap for any other reason, amount or pair. | [contracts/src/HeldVaultBase.sol](contracts/src/HeldVaultBase.sol#L80-L96) |
| The quote that sets the ceiling comes from QuoterV2 just before the call. | [backend/src/chain/real.ts](backend/src/chain/real.ts) |
| Six tests run the swap against live Sepolia. | [contracts/test/fork/HeldVaultSepolia.fork.t.sol](contracts/test/fork/HeldVaultSepolia.fork.t.sol) |
| What we learned building on it. | [FEEDBACK.md](FEEDBACK.md) |

### Hedera

| What | Where |
|---|---|
| **The DeFi action.** The agent chooses a helper who is paid on Hedera and decides to fund the task. The vault sells exactly the HBAR needed for the missing USDC on SaucerSwap and deposits into escrow, in one transaction. | [contracts/src/HeldVaultHedera.sol](contracts/src/HeldVaultHedera.sol#L88-L104) |
| **Guardrails.** Limits per task, per day and per week are enforced by the vault. A lower set applies when the phone is off. Anything larger is held for the user, and an attempt to force it reverts. | [contracts/src/HeldVaultBase.sol](contracts/src/HeldVaultBase.sol#L225-L254) |
| **Human approval for large moves, checked on-chain.** The phone's P-256 signature is verified by the vault on Hedera. Hedera has no P-256 precompile, and a call to that address uses up all the gas it is given, so the Hedera vault does the check in Solidity. We found this live; see [chain/hedera/NOTES.md](chain/hedera/NOTES.md). | [contracts/src/HeldVaultHedera.sol](contracts/src/HeldVaultHedera.sol#L106-L111) |
| **The audit trail.** One message per decision on a Consensus Service topic, with the facts the agent had and its reason, for tasks on both chains. | [backend/src/log/index.ts](backend/src/log/index.ts), [shared/task-log.md](shared/task-log.md) |
| **Live data.** A live quote from the pool sets the amount and the ceiling. Escrow state read from the chain drives each next step. | [backend/src/chain/real.ts](backend/src/chain/real.ts) |
| **Several agents.** Three helper agents answer bid requests and sign their bids. HELD's agent chooses between them. | [backend/src/market.ts](backend/src/market.ts) |
| **On-chain identity.** HELD's agent is registered in the ERC-8004 identity registry on Hedera testnet as agent 500, and its ENS name links to that entry. | [chain/hedera/identity.json](chain/hedera/identity.json) |

## What is deployed

All test networks, all test tokens.

**Ethereum Sepolia** (verified on Sourcify)

| Contract | Address |
|---|---|
| HeldEscrow | [`0x2A8effA77e49F486748bf2209DC94643DCdE1Daf`](https://sepolia.etherscan.io/address/0x2A8effA77e49F486748bf2209DC94643DCdE1Daf) |
| HeldVaultSepolia, the phone's | [`0x3d5Fd5AB23470E3C3A26C7922e3630b47aD83DF2`](https://sepolia.etherscan.io/address/0x3d5Fd5AB23470E3C3A26C7922e3630b47aD83DF2) |
| HeldVaultSepolia, the live board's | [`0x587F2F2E5f841a4a71B00ef546C0E39cACC9Ac1F`](https://sepolia.etherscan.io/address/0x587F2F2E5f841a4a71B00ef546C0E39cACC9Ac1F) |
| ENS resolver for `heldapp.eth` | [`0xC247348E3e2b3ccDDCb35CfA1cc0fC1EfD82FBBd`](https://sepolia.etherscan.io/address/0xC247348E3e2b3ccDDCb35CfA1cc0fC1EfD82FBBd) |

**Hedera testnet** (verified on Sourcify, so HashScan shows the source)

| Contract | Address |
|---|---|
| HeldEscrow | [`0xf959Ab1237D7BcD93FCd18719c5b84daD371AdDB`](https://hashscan.io/testnet/contract/0.0.11758036) (0.0.11758036) |
| HeldVaultHedera, the phone's | [`0xd876922F08F9d002c1f37Cc03B0F6Fe1861cfC53`](https://hashscan.io/testnet/contract/0.0.11758766) (0.0.11758766) |
| HeldVaultHedera, the live board's | [`0x7235560485Ed74fC1c1F6AF7201344f596b36Cbe`](https://hashscan.io/testnet/contract/0.0.11758230) (0.0.11758230) |
| Decision log | topic [0.0.11757955](https://hashscan.io/testnet/topic/0.0.11757955) |
| Agent identity | agent 500 in the ERC-8004 registry [`0x8004A818BFB912233c491871b3d84c89A494BD9e`](https://hashscan.io/testnet/address/0x8004A818BFB912233c491871b3d84c89A494BD9e) |

The addresses the Worker uses are read from [contracts/deployments](contracts/deployments), and those files always hold the current ones. The vault counts what it has spent per day and per week on-chain and nothing can reset that, HELD included. So a vault that has been through a few rehearsals is at its limit, and [contracts/script/fresh-phone-vault.sh](contracts/script/fresh-phone-vault.sh) replaces it with a new one, as a new user would get at setup.

**One full run of the story**, through the app and the live Worker, on 6 December 2026:

| What | Transaction |
|---|---|
| Sepolia: the phone bill. A `fundTask` approved by the phone, which resolved `mira.heldapp.eth`, sold 0.000646 WETH on Uniswap for the missing $30.20 and opened the escrow | [`0x5ff1be68…2632`](https://sepolia.etherscan.io/tx/0x5ff1be68a92e3c149c97816ad0dc21a5b2be5ce2639188e5be66a85d01fe2632) |
| Sepolia: the escrow pays Mira after the waiting time | [`0xc22d88ab…4619`](https://sepolia.etherscan.io/tx/0xc22d88ab125fbfe547e5135fb2b0a57096bf93c9288252a558d174fa7d9b4619) |
| Hedera: the power bill, with the phone off. A `fundTask` sent by the server alone, which sold 9.96 HBAR on SaucerSwap for the missing $24 and opened the escrow | [`0x1b12ed7e…a3ff`](https://hashscan.io/testnet/transaction/0x1b12ed7effc064ce50103a7a4fe2be6c39f9eb4808fedfe810969eba2b2fa3ff) |
| Hedera: the car insurance, forced through while the phone was off. Reverted with `OverCap(1)` | [`0xdf4bd0da…599e`](https://hashscan.io/testnet/transaction/0xdf4bd0da3480a0e53c15136e55302fab9e308d82b901d6d44354473dc194599e) |
| Hedera: the car insurance, approved in the app once the phone was back. The vault checked the P-256 signature and sold 25.73 HBAR for the $62 | [`0x1a7db165…9ab4`](https://hashscan.io/testnet/transaction/0x1a7db165ba3fe0b5760fdfc8d7d04c3c9c4f95cc7dd6b1a9d97847c67cab9ab4) |
| Hedera: the escrow pays Jo $61 and the $1 commission | [`0x451de029…de91`](https://hashscan.io/testnet/transaction/0x451de029c4b28e38de4504cedf959a17009f91993e4429d4132e033d395cde91) |

Each of these is also an entry on the [decision log](https://hashscan.io/testnet/topic/0.0.11757955), numbers 45 to 77. The run used the phone vaults that were current at the time, [`0xda2F…13f8`](https://sepolia.etherscan.io/address/0xda2F7006eae6F277446533dA0a84a47Ac46d13f8) on Sepolia and [`0x47FF…e0a6`](https://hashscan.io/testnet/contract/0.0.11758229) on Hedera. Both were then replaced with fresh ones for the recording, for the reason above.

A later run on the current Sepolia vault, after the record write-back was wired in:

| What | Transaction |
|---|---|
| Sepolia: the phone bill again, funded from the fresh vault with the phone's approval | [`0x48020e91…60fb`](https://sepolia.etherscan.io/tx/0x48020e913678b424fdb0c5e839369d0c9007bf095b0044bfa54a00ddea3460fb) |
| Sepolia: after the payout, the record writer key raises `held.record` on `mira.heldapp.eth` from 12 jobs done to 13 | [`0x16820c0f…30b5`](https://sepolia.etherscan.io/tx/0x16820c0f05046db2ac4009416b63bd861fc352e37120cc399df66a4dc85e30b5) |

From rehearsal, on throwaway copies of the same contracts with every role held by one key:

| What | Transaction |
|---|---|
| Sepolia: a `fundTask` sent by the server alone, which resolved the name, swapped on Uniswap and opened the escrow in one call | [`0x809c7cfc…5de7`](https://sepolia.etherscan.io/tx/0x809c7cfc19ac664458874f7c1f888cb2d045860ed83614e39a8325e36de95de7) |
| Sepolia: an over-limit `fundTask`, reverted with `OverCap(1)` | [`0xecdc5bdf…c8fb`](https://sepolia.etherscan.io/tx/0xecdc5bdfb94d0e677d7c639e18e5650d0d1692fa39239592107f9244d574c8fb) |

## Setup

You need [Bun](https://bun.sh), [Foundry](https://getfoundry.sh), Xcode with [XcodeGen](https://github.com/yonaskolb/XcodeGen) (we used Xcode 27.2), and a Cloudflare account for deployment.

**The contracts**

```sh
cd contracts
git submodule update --init --recursive
forge test                           # 59 tests, no network needed
FOUNDRY_PROFILE=fork forge test      # 6 more, against live Sepolia
```

**The Worker and the live board, in simulation.** No keys or test funds are needed: the chains, the names and the log are simulated, and Claude is replaced by the rules unless you give it a key.

```sh
cd backend
bun install
bunx wrangler dev --var SIMULATE:1   # http://localhost:8787 is the live board
bun scripts/e2e.ts http://localhost:8787   # the whole story, checked step by step
```

**The contracts, step by step.** Open [backend/public/lifecycle/index.html](backend/public/lifecycle/index.html) in a browser. It needs no server, no keys and no network. It is a model of the vault and the escrow, ported by hand from the Solidity: the same checks in the same order, with the same names for each refusal. You send calls as each party, move the clock, or set a state and read how it was reached. The model has its own tests, which follow the contracts' tests case by case:

```sh
cd backend
bun run test                         # 32 tests of the model behind the page
```

A link can open the page on a chain and in a state, for example `lifecycle/?rail=hedera&state=frozen1`. The states are `none`, `funded`, `reported`, `release`, `refund`, `frozen1`, `frozen2`, `paid` and `back`.

**The Worker against the test networks.** Put a test mnemonic and an Anthropic API key in `backend/.dev.vars` (`DEMO_MNEMONIC`, `ANTHROPIC_API_KEY`), fund the keys listed in [shared/constants.json](shared/constants.json), and run `bunx wrangler dev` without the `SIMULATE` variable, or `bunx wrangler deploy`. The steps we followed are in [.devdocs/plans/04-deployment.md](.devdocs/plans/04-deployment.md), and the steps for running the demo are in [.devdocs/plans/08-runbook.md](.devdocs/plans/08-runbook.md).

**The app**

```sh
cd ios
xcodegen generate
open Held.xcodeproj                  # run the Held scheme on an iPhone simulator
```

On first launch the app points at `http://localhost:8787`. A long press on the Home heading opens the demo controls, where the server address can be changed and where "go quiet", "go offline" and the biller's message are triggered.

## What is real and what is a stand-in

| In the demo | Real | Stand-in, and what replaces it later |
|---|---|---|
| Vault, limits, swap, escrow, waiting time, payout | Yes, on Sepolia and on Hedera testnet | Test tokens. The waiting time is 2 minutes, not 48 hours. On Hedera the stablecoin is SaucerSwap's test USDC, not Circle's. |
| A vault per user | One vault per chain is deployed ahead and handed to the phone at setup | A vault deployed for each user when they set up |
| Helper names and records | Yes, ENSv2 on Sepolia. A helper's record goes up on their name after each payout | Three test helpers we created |
| Choosing the chain from the helper's name | Yes | On Hedera the runtime, not the vault, turns the name into an address, and the phone signs over both |
| Bids | Yes: three separate helper agents answer bid requests and sign their bids | We run all three. Real helpers run their own. |
| Bid choice, funding decision, evidence check, wording | Yes: Claude, with code checking every answer | Prices on the two test pools are arbitrary, so the agent does not compare swap cost across chains yet |
| The decision log | Yes, a Hedera Consensus Service topic | Entries are readable by anyone and hold no personal details. Later, hashes only. |
| The runtime, its alarm, the inbox, carrying on alone | Yes | Seconds stand in for hours, and the demo clock can be moved on a day |
| The phone's approval | Yes: a P-256 key, checked on-chain on both chains | In the Simulator the key is a software key in the Keychain. On a device it is in the Secure Enclave. |
| Paying the biller | No | The helper presses "I've paid it". A real helper pays with their own money. |
| The biller's "payment received" message | No | A demo control in the app delivers it. On a device, a Shortcuts automation hands over the real SMS. |
| Dark State detection | Runs for real on app opens | Seconds stand in for days. No Screen Time data yet. |
| Sync to the server | Yes | Not encrypted in the demo |
| Identity checks, police checks, AML monitoring, the crisis pathway | No | After the hackathon |

## Security notes

This is a hackathon build on test networks. It is not ready for real money, and these are the reasons we know of.

- **One test mnemonic holds every role**: the server key, the vault owner, the settler, the arbitrator and the three helpers. In the product the owner is the user's own passkey, and the settler and arbitrator are separate parties.
- **The contracts are not audited.**
- **Sync between the phone and the server is not encrypted** beyond TLS, and the runtime stores the ledger in plain form.
- **The demo routes are open**: from the live board anyone can start a small task from the board's own vault, move the demo clock on for every runtime, and send a held task to its vault, which refuses it.
- **Setup is open too.** `POST /v1/runtimes` takes a phone's public key and makes it the approval key on the demo's phone vaults, so whoever calls it last holds the approval. In the product each user has their own vault and only their passkey can change its approval key.
- **The live board's Sepolia vault was deployed one commit before a small change** to `HeldVaultBase.sol` (an internal hook that only the Hedera vault overrides). Its verified source differs from this repository by that hook alone. The other vaults match this repository exactly.

## Repository layout

| Folder | What |
|---|---|
| [ios](ios) | The app: SwiftUI, CryptoKit, no dependencies |
| [backend](backend) | The Cloudflare Worker: runtime, market, helper agents, Claude calls, chain clients, and the live board in `public/` |
| [contracts](contracts) | The vaults and the escrow (Foundry), tests, deploy scripts, ABIs and deployment files |
| [chain/ens](chain/ens) | Scripts that register the names and write the records |
| [chain/hedera](chain/hedera) | The log topic, the agent's identity, and notes from the live runs |
| [video](video) | The demo video, recorded by code: Playwright drives the live board, ffmpeg joins the parts. `video/README.md` says how to re-record a scene |
| [shared](shared) | The interfaces the parts were built against |
| [.devdocs/kb](.devdocs/kb/README.md) | Product notes |
| [.devdocs/plans](.devdocs/plans/README.md) | The build plan and research |

## Pre-event work

- **What existed before kickoff:** concept and research notes for HELD, written on 2 December 2026 and first committed on 5 December 2026. They are in `.devdocs/kb`, and commit `220b78f` holds them as they were.
- **What did not exist:** no code, contracts or UI existed before the event.
- **Changes to the notes since then:**
  - Decisions 35–39 in [open-questions.md](.devdocs/kb/open-questions.md) were added during the hackathon and carry their own dates.
  - Two designed explainer pages from 2 December 2026 (`meet-held.html` and `open-questions.html`) were removed from the repository and are not used in the submission. They remain visible in commit `220b78f`.
- Everything else in this repository was created after kickoff.

## AI tools

The team decided what HELD is, who it is for, what it may and may not do, which prizes to enter and what to cut. The team directed the build, reviewed it, and recorded and narrated the video. The code and documents were written with Claude Code (Anthropic), working from those decisions and from the plan in `.devdocs/plans`.

| Files | How they were written |
|---|---|
| `.devdocs/kb` | By the team before the event. Decisions 35–39 in `open-questions.md` were drafted with Claude Code. |
| `.devdocs/plans`, `shared`, this README, `FEEDBACK.md` | Drafted with Claude Code and its research agents, from the team's instructions and decisions |
| `ios`, `backend/public` (the live board) | Written with Claude Code in the main session |
| `contracts/src`, `contracts/test`, `contracts/script` | Written by Claude Code agents (one for the base, escrow and Sepolia vault, one for the Hedera vault), reviewed and patched in the main session |
| `backend/src`, `backend/scripts` | Written by a Claude Code agent, except `backend/src/names` (the names agent) and `backend/src/log` (the Hedera agent) |
| `chain/ens`, `chain/hedera` | Written by Claude Code agents for those two parts |

Where an agent other than the main session wrote a change, the commit message says so. At run time HELD itself calls Claude (`claude-opus-5-5`) for the five decisions listed in [shared/api.md](shared/api.md).

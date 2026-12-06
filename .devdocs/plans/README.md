# HELD: hackathon build plan

Written on 6 December 2026 for ETHGlobal Agentic Markets, during the hackathon. The plan files and the notes in `research/` were drafted with Claude Code and its research agents, from the founder's instructions and decisions. They are in the repository because ETHGlobal asks for planning files to be part of the submission.

## Read this first

1. **The deadline is today at 22:30 IST** (17:00 UTC). The "3 to 10 December" dates include judging. A four-hour build starting at noon leaves about four and a half hours of slack after the video and the forms. Our own deadline is 21:00 IST. See [06-schedule.md](06-schedule.md).
2. **Three things only the founder can do, and they come first:** send an Anthropic API key, fund the deployer address with about 0.2 Sepolia ETH, and check the Hacker Dashboard for our track. The full list is in [04-deployment.md](04-deployment.md).
3. **Six decisions are open.** They are listed below with a recommendation each.

## The eight questions

| # | Question | Answer | Detail |
|---|---|---|---|
| 1 | Does an ETHGlobal project already work the same way? | **No direct conflict**, at about 75% confidence. No project found combines noticing a low-capacity state, hiring a human to pay the user's own fiat bills, and a cool-off escrow. But "an agent hires humans and pays from escrow" is crowded: at least six 2026 entries do it. Lead with the person and the safety design, and name the prior art first. | [research/01-prior-art-conflicts.md](research/01-prior-art-conflicts.md) |
| 2 | How would the final service work? | An iOS app, a server-side runtime per user, and on-chain: the user's wallet with caps, an escrow with two exits, helper names, one swap route. | [01-service.md](01-service.md) |
| 3 | What are we building? | One real task end to end on Sepolia: an iOS app, the runtime, two contracts, and a public live board. | [02-build-scope.md](02-build-scope.md) |
| 4 | How is the crypto side handled? | A vault of ours holds the money and enforces caps. A Bloxchain governed account is the only thing that can call it. The phone approves with a Secure Enclave key that the chain verifies. The swap is Uniswap v3, exact-output. Helpers are ENSv2 names. | [03-crypto.md](03-crypto.md) |
| 5 | What is needed for a testnet deployment and a demo server? | Five things deployed by us on Sepolia, one Cloudflare Worker with two Durable Object classes, one API key, a little test ETH. | [04-deployment.md](04-deployment.md) |
| 6 | Can all compute stay on Cloudflare? | **Yes.** One Worker, Durable Objects with alarms and SQLite storage, static assets for the live board. The only outside services are the chain, the Claude API and the explorer. | [04-deployment.md](04-deployment.md) |
| 7 | Which partner prizes? | **ENS** ($5,000, four places), **ParticleCS / Bloxchain** ($1,750, three places), **Uniswap Foundation** ($3,000, three places). All on Sepolia. All three earlier choices hold. Tachi replaces ParticleCS if the Bloxchain work is late. | [05-partner-prizes.md](05-partner-prizes.md) |
| 8 | Native iOS or React Native? | **Native Swift.** The app's crypto is one P-256 key and one signature, both from Apple's CryptoKit, with no third-party library. React Native would save nothing. | [03-crypto.md](03-crypto.md) |

**Added during planning:** the HELD runtime. A Durable Object per user, created at onboarding, that wakes on an alarm to check progress, takes signed submissions from other agents at its own endpoint, and carries on if the phone dies. It is specified in [02-build-scope.md](02-build-scope.md) and is priority 0.

## Open decisions

| | Decision | Recommendation | Why it matters |
|---|---|---|---|
| **A** | Should these plans be in the submitted repository? | **Decided on 6 December: yes.** The folder is committed. | ETHGlobal's rules: with spec-driven development "you must include all spec files, prompts, and planning artifacts in your submission repository". |
| **B** | Accept the wallet shape: a vault of ours, controlled by the Bloxchain governed account? | **Yes.** | It changes how decision 36 is carried out. The account decides who may call what, the vault holds the money and the caps, and the demo still works if the Bloxchain lane is cut. |
| **C** | Submission option | **Finalist and Partner Prizes** | Partners judge either way. It means presenting live on Monday at 22:30 IST if selected. |
| **D** | Which Cloudflare account? | `ScaleXY`, unless there is a better home | The login has 33 accounts |
| **E** | The parent ENS name | `heldapp.eth`, or the first free alternative | It appears in the video and the README |
| **F** | If Bloxchain is not working at the three-hour mark, switch the third entry to Tachi? | **Yes**, decided at checkpoint B | An hour of slack buys a third entry that is certain |

## Proposed additions to the knowledge base

Decisions 35 to 39 already cover the demo's chain, wallet, registry, swap and cool-off. These would follow them in `open-questions.md`. Nothing has been written to the knowledge base yet.

| # | Question | Proposed decision |
|---|---|---|
| 40 | The server side | A runtime per user, created at onboarding, on Cloudflare Durable Objects. It wakes on an alarm, takes signed submissions from other agents, and carries on if the phone is silent: 60 seconds in the demo, 24 hours in the product (decision 30). |
| 41 | The demo wallet's shape | A vault that holds the funds, enforces the caps and has one spending function, with the Bloxchain governed account as its only controller. Makes decision 36 specific. |
| 42 | The phone's key in the demo | A P-256 key in the Secure Enclave. It approves each funding request and the vault verifies it on-chain. Without an approval, the vault applies lower server caps. |
| 43 | Helper names in the demo | ENSv2 on Sepolia. Subnames are records on our own resolver. Records follow ENSIP-26 and ENSIP-31. Makes decision 37 specific. |
| 44 | The swap route in the demo | Uniswap v3, the 0.05% WETH/USDC pool, exact-output through SwapRouter02. Makes decision 38 specific. |
| 45 | The public demo | A live board on the same Worker, where anyone can run a task with no phone attached |
| 46 | Where the agent loop runs in the demo | In the runtime. Moving it onto the phone is post-hackathon work. |

## Files

| File | What it answers |
|---|---|
| [01-service.md](01-service.md) | How the final service works |
| [02-build-scope.md](02-build-scope.md) | What we build, the runtime, the video script, what is a stand-in |
| [03-crypto.md](03-crypto.md) | Keys, the vault, the escrow, the governed account, the swap, the names |
| [04-deployment.md](04-deployment.md) | Parts list, what the founder supplies, deploy steps |
| [05-partner-prizes.md](05-partner-prizes.md) | The three prizes, what each requires, the rules that bind us |
| [06-schedule.md](06-schedule.md) | The clock, the lanes, the checkpoints, the video, the submission pack, the risks |
| [research/01-prior-art-conflicts.md](research/01-prior-art-conflicts.md) | Fifteen closest ETHGlobal projects and how to position against them |
| [research/02-partner-prizes.md](research/02-partner-prizes.md) | Every prize and rule, quoted from ethglobal.com |
| [research/03-crypto-stack-feasibility.md](research/03-crypto-stack-feasibility.md) | Addresses and calls, checked live on Sepolia |
| [research/04-ensv2-notes.md](research/04-ensv2-notes.md) | ENSv2 on Sepolia and the agent record standards |

## How sure we are

| Checked with live calls on Sepolia | Read from official docs, not yet run | Not checked |
|---|---|---|
| The Uniswap pools and a quote for 30 USDC | Writing ENSv2 records and resolving subnames by wildcard | Our track on the Hacker Dashboard |
| The ENSv2 registrar's wait, price and accepted tokens | Creating and configuring a Bloxchain governed account | `@bloxchain/sdk` inside a Cloudflare Worker |
| The Universal Resolver answering as ENSv2 | Resolving a name from inside a contract | Secure Enclave keys in the Simulator |
| The P-256 precompile, with a test vector | The ENSIP-31 payment record's exact bytes for Sepolia | Faucet limits for Sepolia ETH |
| Test USDC, WETH, gas price, the block gas limit | | The Claude SDK inside a Worker (expected to work; confirm in the first ten minutes) |

The prize rules and the deadline were read directly from ethglobal.com. The prior-art search covered about 85 keyword searches and 40 project pages, but the showcase search only matches names and taglines, so a close project under an unrelated name could have been missed.

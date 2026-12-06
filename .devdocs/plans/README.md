# HELD: hackathon build plan

Written on 6 December 2026 for ETHGlobal Agentic Markets, during the hackathon. The plan files and the notes in `research/` were drafted with Claude Code and its research agents, from the founder's instructions and decisions. They are in the repository because ETHGlobal asks for planning files to be part of the submission.

## Read this first

1. **The deadline is today at 22:30 IST** (17:00 UTC). The "3 to 10 December" dates include judging. The build, the video and the forms take six hours, and our own deadline is 21:00 IST, so the build has to start by 15:00 IST. See [06-schedule.md](06-schedule.md).
2. **The plan changed on 6 December.** The founder dropped the Bloxchain governed account and chose Hedera over Tachi as the third partner. The wallet is now a vault whose only controller is HELD's server key, and there is a second payment rail on Hedera with the task log on Hedera Consensus Service.
3. **Two things the founder still has to do:** send Sepolia ETH to the deployer address, and get test HBAR from Hedera's faucet for two addresses. The full list is in [04-deployment.md](04-deployment.md).

## The eight questions

| # | Question | Answer | Detail |
|---|---|---|---|
| 1 | Does an ETHGlobal project already work the same way? | **No direct conflict**, at about 75% confidence. No project found combines noticing a low-capacity state, hiring a human to pay the user's own fiat bills, and a cool-off escrow. But "an agent hires humans and pays from escrow" is crowded: at least six 2026 entries do it. Lead with the person and the safety design, and name the prior art first. | [research/01-prior-art-conflicts.md](research/01-prior-art-conflicts.md) |
| 2 | How would the final service work? | An iOS app, a server-side runtime per user, and on-chain: the user's wallet with caps, an escrow with two exits, helper names that say how each helper is paid, a swap route per chain, and a public log of the agent's decisions. | [01-service.md](01-service.md) |
| 3 | What are we building? | Two real tasks end to end: one approved by the phone on Sepolia, one made by the server alone on Hedera. An iOS app, the runtime, the contracts on both chains, and a public live board. | [02-build-scope.md](02-build-scope.md) |
| 4 | How is the crypto side handled? | A vault of ours holds the money and enforces caps, one per chain. HELD's server key can call its one function. The phone approves with a Secure Enclave key that the chain verifies. The swap is exact-output: Uniswap v3 on Sepolia, SaucerSwap on Hedera. Helpers are ENSv2 names. Decisions are logged to a Hedera Consensus Service topic. | [03-crypto.md](03-crypto.md) |
| 5 | What is needed for a testnet deployment and a demo server? | On Sepolia: an escrow, two vaults, a resolver and a name. On Hedera testnet: an escrow, two vaults and a topic. One Cloudflare Worker with two Durable Object classes, one API key, a little test ETH and test HBAR. | [04-deployment.md](04-deployment.md) |
| 6 | Can all compute stay on Cloudflare? | **Yes**, with one caveat. One Worker, Durable Objects with alarms and SQLite storage, static assets for the live board. If the Hedera SDK will not submit log messages from a Worker, a script does that one job for the demo. | [04-deployment.md](04-deployment.md) |
| 7 | Which partner prizes? | **ENS** ($5,000, four places), **Uniswap Foundation** ($3,000, three places), **Hedera: Smartest DeFi Agent** ($7,000, three places). ENS and Uniswap on Sepolia, Hedera on its testnet. | [05-partner-prizes.md](05-partner-prizes.md) |
| 8 | Native iOS or React Native? | **Native Swift.** The app's crypto is one P-256 key and one signature, both from Apple's CryptoKit, with no third-party library. React Native would save nothing. | [03-crypto.md](03-crypto.md) |

**Added during planning:** the HELD runtime. A Durable Object per user, created at onboarding, that wakes on an alarm to check progress, takes signed submissions from other agents at its own endpoint, and carries on if the phone dies. It is specified in [02-build-scope.md](02-build-scope.md) and is priority 0.

## Is Hedera feasible?

**Yes, as its own lane.** The trade and the tokens were checked with live read calls: buying exactly 30 test USDC on SaucerSwap costs 12.45 HBAR today. The estimate is 2 to 2.5 hours of work, and nothing has been sent on Hedera yet.

| Finding | What it means for us |
|---|---|
| The deep test pool trades SaucerSwap's own test USDC, not Circle's | The Hedera rail settles in that token on testnet. The README says so. |
| Hedera has no P-256 precompile | The phone's approval is checked in Solidity there, through OpenZeppelin's library, at more gas |
| HBAR amounts inside a contract are in 8 decimals, not 18 | The Hedera vault is its own small subclass |
| The Hedera SDK has a same-day report of working in a Worker with a one-line shim | Tried in the first half hour. A script is the fallback. |
| The faucet gives 100 test HBAR per address with no sign-up | Two requests cover the build |
| The prize's examples are trading agents, and it is the largest pool | Expect it to be the most contested of the three. We lead with guardrails, a reasoned decision and the log, which are four of its six extra points. |

If the Hedera vault is not working at the three-hour checkpoint, the entry shrinks to a swap made by the agent's own key with the decision logged. That still qualifies. Details in [research/05-hedera-feasibility.md](research/05-hedera-feasibility.md).

## Decisions

| | Decision | Status |
|---|---|---|
| **A** | Should these plans be in the submitted repository? | **Decided: yes.** The folder is committed. |
| **B** | The wallet's shape | **Decided: a vault with one spending function, controlled by HELD's server key.** No governed account. |
| **C** | The third partner | **Decided: Hedera.** Bloxchain and Tachi are out. |
| **D** | Which Cloudflare account | **Decided.** Named by the founder. |
| **E** | The track, and the note about the 2 December research | **Decided: Classic.** The README's note stands as the disclosure. |
| **F** | How to commit | **Decided: logically, section by section.** |
| **G** | Submission option | Open. Recommended: **Finalist and Partner Prizes**. Partners judge either way. It means presenting live on Monday at 22:30 IST if selected. |
| **H** | The parent ENS name | Open. Recommended: `heldapp.eth`, or the first free alternative. It appears in the video and the README. |
| **I** | Pushing, and which branch | Open. The work is on the branch `hackathon-plan` and nothing has been pushed. ETHGlobal needs a public repository with the whole history. |

## Proposed changes to the knowledge base

Decisions 35 to 39 cover the demo's chain, wallet, registry, swap and cool-off. Two of them no longer match the plan, and nine would follow them in `open-questions.md`. Nothing has been written to the knowledge base yet.

| # | Question | Proposed decision |
|---|---|---|
| 35, amended | The demo's chains | Two rails: Ethereum Sepolia and Hedera testnet. A helper's name says which one they are paid on. |
| 36, amended | The demo wallet | A vault per rail that holds the funds, enforces the caps and has one spending function. HELD's server key is its only controller. No Bloxchain governed account. |
| 40 | The server side | A runtime per user, created at onboarding, on Cloudflare Durable Objects. It wakes on an alarm, takes signed submissions from other agents, and carries on if the phone is silent: 60 seconds in the demo, 24 hours in the product (decision 30). |
| 41 | The phone's key in the demo | A P-256 key in the Secure Enclave. It approves each funding request and the vault verifies it on-chain. Without an approval, the vault applies lower server caps, and anything larger is held for the user. |
| 42 | Helper names in the demo | ENSv2 on Sepolia. Subnames are records on our own resolver. Records follow ENSIP-26 and ENSIP-31. Makes decision 37 specific. |
| 43 | The swap routes in the demo | Exact-output for the shortfall only. Uniswap v3, the 0.05% WETH/USDC pool, on Sepolia. SaucerSwap V1, HBAR to USDC, on Hedera. Makes decision 38 specific. |
| 44 | The task log in the demo | A Hedera Consensus Service topic. One entry per decision with its facts and reason, for tasks on either rail, with no personal data. |
| 45 | The funding decision | Before funding, the agent decides from a live price: fund, wait, hold for the user, or decline. Code checks the answer against the plan. |
| 46 | The agent's identity | An ERC-8004 registration on Hedera testnet, linked from the agent's ENS name |
| 47 | The public demo | A live board on the same Worker, where anyone can run a task with no phone attached |
| 48 | Where the agent loop runs in the demo | In the runtime. Moving it onto the phone is post-hackathon work. |

## Files

| File | What it answers |
|---|---|
| [01-service.md](01-service.md) | How the final service works |
| [02-build-scope.md](02-build-scope.md) | What we build, the runtime, the video script, what is a stand-in |
| [03-crypto.md](03-crypto.md) | Keys, the vault, the escrow, the two rails, the swaps, the task log, how the agent decides, the names |
| [04-deployment.md](04-deployment.md) | Parts list, what the founder supplies, deploy steps |
| [05-partner-prizes.md](05-partner-prizes.md) | The three prizes, what each requires, the rules that bind us |
| [06-schedule.md](06-schedule.md) | The clock, the lanes, the checkpoints, the video, the submission pack, the risks |
| [07-submission.md](07-submission.md) | The text for the ETHGlobal form and the three prize write-ups, and the checks before sending |
| [08-runbook.md](08-runbook.md) | How to run the demo on the live system: the steps, the waits, fresh vaults, the video shots |
| [research/01-prior-art-conflicts.md](research/01-prior-art-conflicts.md) | Fifteen closest ETHGlobal projects and how to position against them |
| [research/02-partner-prizes.md](research/02-partner-prizes.md) | Every prize and rule, quoted from ethglobal.com. Written before the change of partner. |
| [research/03-crypto-stack-feasibility.md](research/03-crypto-stack-feasibility.md) | Addresses and calls, checked live on Sepolia. Its Bloxchain section no longer applies. |
| [research/04-ensv2-notes.md](research/04-ensv2-notes.md) | ENSv2 on Sepolia and the agent record standards |
| [research/05-hedera-feasibility.md](research/05-hedera-feasibility.md) | The Hedera prize quoted in full, and the testnet checked with live read calls |

## How sure we are

| Checked with live calls | Read from official docs, not yet run | Not checked |
|---|---|---|
| Sepolia: the Uniswap pools and a quote for 30 USDC | Writing ENSv2 records and resolving subnames by wildcard | Secure Enclave keys in the Simulator |
| Sepolia: the ENSv2 registrar's wait, price and accepted tokens | Resolving a name from inside a contract | Faucet limits for Sepolia ETH |
| Sepolia: the Universal Resolver answering as ENSv2 | The payment-preference record's exact bytes for each chain | The Claude SDK inside a Worker (expected to work; confirm in the first ten minutes) |
| Sepolia: the P-256 precompile, with a test vector | Token association and the ERC-20 face of Hedera tokens | The Hedera SDK inside a Worker |
| Sepolia: test USDC, WETH, gas price, the block gas limit | The SaucerSwap exact-output call from a contract | Gas on Hedera for the swap, the association and the P-256 check |
| Hedera: the SaucerSwap pools and a quote for 30 USDC | The ERC-8004 registry's `register` call | Whether a Foundry fork can run Hedera's token service |
| Hedera: no P-256 precompile, with the same test vector | | How many Hedera tracks one project may enter (we enter one) |
| Hedera: Cancun opcodes, both RPC endpoints, the mirror node | | |

The prize rules and the deadline were read directly from ethglobal.com. The prior-art search covered about 85 keyword searches and 40 project pages, but the showcase search only matches names and taglines, so a close project under an unrelated name could have been missed.

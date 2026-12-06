# Partner prizes

[← Plan index](README.md)

Sources: [research/02-partner-prizes.md](research/02-partner-prizes.md) and [research/05-hedera-feasibility.md](research/05-hedera-feasibility.md), read from ethglobal.com on 6 December 2026. Requirement text in quotes is word for word from the prize pages.

**Changed on 6 December:** the founder dropped ParticleCS (Bloxchain) and chose Hedera over Tachi as the third partner.

## The three we enter

ETHGlobal allows at most three partner prizes per project.

| # | Partner and track | Prize | What earns it in HELD |
|---|---|---|---|
| 1 | **ENS**: Best Integration of AI Agents with ENSv2 | $5,000 over four places ($2,000 / $1,500 / $1,000 / $500) | Helpers and HELD's agent are names. HELD finds helpers, reads how to reach them and how they want to be paid, and pays the address the name resolves to. The name decides which chain a helper is paid on. |
| 2 | **Uniswap Foundation**: Build with Uniswap | $3,000 over three places ($1,500 / $1,000 / $500) | The exact-shortfall swap from WETH to USDC, made inside the funding step on Sepolia |
| 3 | **Hedera**: Smartest DeFi Agent | $7,000 over three places ($4,000 / $2,000 / $1,000) | When a helper wants paying on Hedera, the agent decides whether and how to fund the task, sells exactly the HBAR shortfall on SaucerSwap inside on-chain limits, and writes each decision and its reason to a Consensus Service topic |

ENS and Uniswap run on Ethereum Sepolia. Hedera runs on Hedera testnet. The pool across the three is $15,000.

**Not entering:**
- **ParticleCS (Bloxchain)**, $1,750. Dropped by the founder. The wallet no longer has a governed account in front of it.
- **Tachi**, $1,750. The founder chose Hedera.
- **Hedera: Most Profitable Agent**, $7,000. "Revenue must come from counterparties other than the builder. Payments from your own wallets do not count." Our demo helpers are our own wallets.
- **Hedera: Built on Hedera**, $1,000. Continuity track only, for projects that already existed on Hedera.

**How the three compare.** ENS and Uniswap were checked live and sit on the main demo path. Hedera is the largest single pool and likely the most contested, and it adds a second chain. It runs in its own lane, the Sepolia demo never waits on it, and it can fall back to a smaller entry that still qualifies. See the fallback below and [06-schedule.md](06-schedule.md).

## 1. ENS

**The rule that shapes the build:** "Demo must be functional (no hard-coded values). Submit with a link to a working live demo, as a video alone won't qualify." A native iOS app can't be that link, so the submission needs a public web page.

| To qualify | How |
|---|---|
| "Your agents' names must be registered on Sepolia or Mainnet and resolve" | One parent name on Sepolia. A subname for HELD's agent and one for each of three helpers. |
| "It should be obvious how ENS improves your agent's identity or discoverability, not just a cosmetic add-on" | The marketplace has no helper database. It lists the helper subnames, reads each one's records and sends the bid request to the endpoint it finds there. A bid or a "done" report is accepted only if it is signed by the address the helper's name resolves to. The vault resolves the winning helper's name on-chain and pays that address. |
| "no hard-coded values" | No helper address or endpoint appears in code or config. Only the parent name does. |
| "a link to a working live demo" | The **live board**: a public page on our Worker. It resolves the helper names in front of the judge, shows tasks, bids and escrow state with explorer links, and has a **Run a demo task** button that runs the loop with the server's key. |

**To place, not just qualify:**
- Use the records the prize page names: `agent-context` and `agent-endpoint[...]` (ENSIP-26) for what a helper does and where to send a bid request, and the payment-preference record (ENSIP-31) for the token and chain the helper wants.
- **Let the name decide the chain.** One helper's payment preference is USDC on Hedera, and their name carries a Hedera address under that chain's coin type. HELD reads both and pays on that rail. The record changes what the agent does with real money, on a second chain.
- Write the track record back to the helper's name after each settlement, so the name carries a live reputation that the next bid choice reads. ENSv2's resolver can grant a key the right to write one record and nothing else, so HELD can update a track record and can never touch a payout address. That is the same idea as HELD's wallet key, applied to names.
- Give HELD's own agent a name whose records say what it does, where other agents submit to it and where its task log is. If the ERC-8004 identity is registered, link it from the name with an ENSIP-25 `agent-registration[...]` record.
- Let a judge type any name into the live board and see whether it qualifies as a helper, record by record.
- The names are ENSv2 names without any extra work: Sepolia runs ENSv2 only, and the old contracts there are marked legacy. See [research/04-ensv2-notes.md](research/04-ensv2-notes.md).

**Submit:** the live board link, the list of names, and a README section on how ENS is used.

## 2. Uniswap Foundation

The bar to qualify is paperwork, so the swap itself has to be good.

| To qualify | How |
|---|---|
| "Build on or integrate any part of the Uniswap stack" | An exact-output swap, WETH to USDC, for exactly the task's shortfall, on Sepolia |
| "A public GitHub repository with open-source code, a FEEDBACK.md file" | Root `FEEDBACK.md` |
| "a completed submission to the Uniswap Developer Feedback Form ... that includes the link to your FEEDBACK.md file" | https://developers.uniswap.org/hackathon-feedback |
| "Make sure your README clearly points to the relevant contracts and lines of code" | README links to the lines in the vault that swap, the lines in the Worker that quote, and the swap transaction |

**To place:**
- The swap is exact-output with a maximum input, so the user never sells more than the plan allows and never ends up holding spare stablecoins they didn't ask for.
- The swap happens inside the funding call, in the same transaction as the escrow deposit. HELD's key cannot swap for any other reason, any other amount or any other pair. That is decision 22 enforced on-chain.
- The pool and the quote were checked live: the 0.05% WETH/USDC pool on Sepolia holds 54 million test USDC, and buying exactly 30 USDC quoted at 0.000642 WETH.
- Quote first, and record the amount sold in the task log for the user's tax records.

## 3. Hedera: Smartest DeFi Agent

**What the track is judged on:** "We're judging how smart and useful your agent is, not how much it makes." The example entries are trading agents. Ours is a different kind: an agent that spends carefully for someone who can't watch it. The decision has to be visible and reasoned, or this reads as a payment script.

| To qualify | How |
|---|---|
| "An AI agent that decides on and executes at least one DeFi action on Hedera testnet or mainnet, such as a trade, order, deposit, repayment or vote." | The agent chooses a bid from a helper who is paid on Hedera, decides to fund it, and the vault sells exactly the HBAR shortfall for USDC on SaucerSwap and deposits into escrow. One transaction on HashScan holds the trade and the deposit. |
| "Public GitHub repo with a README covering setup, architecture and how the agent makes its decisions." | A README section with that title, taken from "How the agent decides" in [03-crypto.md](03-crypto.md) |
| "Demo video of five minutes or less showing the agent making a decision and acting on it." | The 2:10 to 3:15 part of the video: the phone is off, the runtime wakes, decides, and acts on Hedera. ETHGlobal's own limit is four minutes, and one video serves both. |

The extra points, from the prize page, and which we claim:

| Extra point | Claim | With what |
|---|---|---|
| "Guardrails like spending limits or human approval for large moves" | **Yes, the core of the entry** | Limits enforced by the vault on Hedera. A lower set when the phone is off. Anything larger is held for the phone. An over-limit attempt reverts on HashScan. |
| "Useful decision audit trail on HCS" | **Yes** | Every decision with its facts and reason on one topic, for tasks on both chains. Shown on the live board and on HashScan. |
| "Reacts to live data such as oracle prices, news or onchain events" | **Yes** | A live quote from the pool sets the amount and the limit. The agent can wait and quote again, or hold. Escrow state read from the chain drives each next step. |
| "Multiple agents coordinating or competing" | **Yes** | Three helper agents bid against each other. HELD's agent chooses. |
| "On-chain agent identity using ERC-8004 or HCS-14" | Priority 1 | One registration in the ERC-8004 registry on Hedera testnet, linked from the agent's ENS name. About 20 minutes. |
| "Pays for its own data via x402" | Priority 2 | Only if everything else is done. Paying our own endpoint would be weak evidence. |

**To place:**
- Show the reasoning, not just the transaction. The live board prints the facts the agent had, what it chose and why, and each line links to its entry on the topic.
- Show a decision not to act. The same run holds a larger task for the phone and says why. Then the vault refuses it on-chain when forced.
- Make the use real. Someone is unwell, their phone is off, a bill is due, and the agent pays it inside limits they set on a good day. No other entry in this track is likely to open that way.
- Put HashScan links in the README for the vault, the escrow, the swap transaction, the reverted transaction, the topic and the agent's account.
- Say plainly that testnet settles in SaucerSwap's test USDC, and that mainnet would use Circle's.

**The fallback, if the Hedera vault is not working at the three-hour checkpoint.** The entry shrinks to the part proven in the first half hour: the agent decides, its own key makes the exact-shortfall swap on SaucerSwap, the limits are checked by the gateway instead of a vault, and the decision goes to the topic. That still qualifies, with a weaker guardrail story. The video's server-alone run then happens on Sepolia.

**If Hedera's testnet is down on the day,** the prize also accepts mainnet. A few real HBAR would cover one small run. The founder decides.

**Submit:** the README sections, the HashScan links, the video. No form.

## What goes in the ETHGlobal submission

| Item | Decision |
|---|---|
| Submission option | **Finalist and Partner Prizes**. Partners judge asynchronously either way. Finalists present live on 7 December at 17:00 UTC (22:30 IST): four minutes of demo and three of questions. |
| Partner prizes | ENS, Uniswap Foundation, Hedera. The form will ask which Hedera track: Smartest DeFi Agent. |
| Video | Two to four minutes or the upload is rejected. 720p or better. A screen recording, never a filmed phone. A person narrates: no synthetic voice, no music with captions. Not sped up. Cutting out waiting is allowed, so the 2-minute cool-off is cut. |
| Live demo link | The live board on the Worker |
| Repository | Public, with small commits made all through the build. "Submissions with large single commits or missing histories may be disqualified." |
| AI attribution | The README says which files were written or assisted by AI |

## Three rules the team has to act on

1. **Pre-existing work.** The research notes were written on 2 December, a day before the hackathon started. On the Classic track, "prior project-specific code, designs, or assets are not allowed", and projects built before the event "won't qualify for partner prizes or the Finalist category". The notes are research rather than code or design, and the README already discloses them. Decided by the founder on 6 December: we are on the Classic track, the README's note on pre-event work stands as the disclosure, and no separate note is sent to ETHGlobal.
2. **Plans in the repository.** The rules say that with spec-driven development "you must include all spec files, prompts, and planning artifacts in your submission repository". Decided on 6 December: this folder is committed.
3. **Meaningful human contribution.** "Submissions that rely entirely on AI without meaningful contributions from team members may not be eligible." The product decisions, the direction of the build and the narrated video are the team's. The README should say so plainly.

## How we talk about it

From [research/01-prior-art-conflicts.md](research/01-prior-art-conflicts.md): no earlier ETHGlobal project does what HELD does as a whole, but "an agent hires a human and pays from escrow" is crowded this year.

- **Lead with the person and the moment.** "When someone with CPTSD goes dark, the bills still come due."
- **Make the safety design the technical story.** A key that can only fund escrow, an escrow with two exits, a check that comes from the biller and not the helper, and a cool-off where either side can object.
- **Name the prior art in one line** before a judge does: Human as a Service, hands for ai, RentAHuman.
- **Don't claim as new:** agents hiring humans, escrow with disputes, spending caps for agents, paying bills with crypto, or inactivity switches.

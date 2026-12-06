# Partner prizes

[← Plan index](README.md)

Source: [research/02-partner-prizes.md](research/02-partner-prizes.md), read from ethglobal.com on 6 December 2026. Requirement text in quotes is word for word from the prize pages.

## The three we enter

All three run on Ethereum Sepolia, so the whole loop stays on one chain. ETHGlobal allows at most three partner prizes per project.

| # | Partner and track | Prize | What earns it in HELD |
|---|---|---|---|
| 1 | **ENS**: Best Integration of AI Agents with ENSv2 | $5,000 over four places ($2,000 / $1,500 / $1,000 / $500) | Helpers and HELD's agent are names. HELD finds helpers, reads how to reach them and how they want to be paid, and pays the address the name resolves to. |
| 2 | **ParticleCS**: Best Governed Agentic App with Bloxchain Protocol | $1,750 over three places ($1,000 / $500 / $250) | A Bloxchain governed account, owned by the user, is the only thing that can call the user's vault. HELD's key holds a role on it that can fund a task and nothing else. Widening that role waits in the time-lock. |
| 3 | **Uniswap Foundation**: Build with Uniswap | $3,000 over three places ($1,500 / $1,000 / $500) | The exact-shortfall swap from WETH to USDC, made inside the funding step |

The earlier choices in decisions 35 to 38 all hold. Nothing needs to change chain or partner.

**Not entering:** Hedera ($14,000 across two tracks) needs the whole loop rebuilt on Hedera.

**The replacement:** Tachi ($1,750 over three places). Its suggested project is close to our marketplace and escrow, and the cost is a second escrow deployment on Tachi's Bitcoin Signet plus a README section and a security note, about an hour. It replaces **ParticleCS** if the Bloxchain work is not on the explorer by the three-hour checkpoint. Bloxchain is the riskiest of the three: the research estimate for a first integration was four to eight hours for a wider scope than ours. The Uniswap pools were checked live and are deep, so Uniswap is not the one at risk.

## 1. ENS

**The rule that shapes the build:** "Demo must be functional (no hard-coded values). Submit with a link to a working live demo, as a video alone won't qualify." A native iOS app can't be that link, so the submission needs a public web page.

| To qualify | How |
|---|---|
| "Your agents' names must be registered on Sepolia or Mainnet and resolve" | One parent name on Sepolia. A subname for HELD's agent and one for each of three helpers. |
| "It should be obvious how ENS improves your agent's identity or discoverability, not just a cosmetic add-on" | The marketplace has no helper database. It lists the helper subnames, reads each one's records and sends the bid request to the endpoint it finds there. A bid or a "done" report is accepted only if it is signed by the address the helper's name resolves to. The vault resolves the winning helper's name on-chain and pays that address. |
| "no hard-coded values" | No helper address or endpoint appears in code or config. Only the parent name does. |
| "a link to a working live demo" | The **live board**: a public page on our Worker. It resolves the helper names in front of the judge, shows tasks, bids and escrow state with explorer links, and has a **Run a demo task** button that runs the loop with the server's key. |

**To place, not just qualify:**
- Use the records the prize page names: `agent-context` and `agent-endpoint[...]` (ENSIP-26) for what a helper does and where to send a bid request, and the payment-preference record (ENSIP-31) for the token and chain the helper wants. HELD reads the preference and funds escrow in that token.
- Write the track record back to the helper's name after each settlement, so the name carries a live reputation that the next bid choice reads. ENSv2's resolver can grant a key the right to write one record and nothing else, so HELD can update a track record and can never touch a payout address. That is the same idea as HELD's wallet key, applied to names.
- Give HELD's own agent a name whose records say what it does and where other agents submit to it.
- Let a judge type any name into the live board and see whether it qualifies as a helper, record by record.
- The names are ENSv2 names without any extra work: Sepolia runs ENSv2 only, and the old contracts there are marked legacy. See [research/04-ensv2-notes.md](research/04-ensv2-notes.md).

**Submit:** the live board link, the list of names, and a README section on how ENS is used.

## 2. ParticleCS (Bloxchain)

**The rule that shapes the build:** the video must show "both an allowed and a rejected action enforced on-chain".

| To qualify | How |
|---|---|
| "Build with the latest public @bloxchain/contracts and @bloxchain/sdk using the current official deployment addresses" | `@bloxchain/contracts` 2.0.0 and `@bloxchain/sdk` 2.0.2, with the official Sepolia addresses |
| "Deploy on any officially supported network with at least one governed Account" | One governed account on Sepolia, created through the official factory and owned by the user. It is the sole controller of the user's vault. The prize page says extending the Account contract "is optional and not required to win", and we don't. |
| "a 2–4 minute demo video showing both an allowed and a rejected action enforced on-chain" | Allowed: HELD's key funds the phone-bill task through the account. Rejected: the same key asks the account to send the user's USDC straight to an address, and the account reverts it. Both transactions are shown on the explorer. |
| "Submit a public GitHub repo (setup, architecture, and explorer/tx links)" | README sections with those names |
| "Include a root-level FEEDBACK.md", complete the form "with your repo URL and the link to that file, and note Form completion in your submission write-up" | Root `FEEDBACK.md` with a Bloxchain section. Form: https://forms.gle/DKkTisEkeEeh7nay7. One line in the write-up. |

**To place:**
- Show the time-lock doing real work: a request to widen the agent's role sits pending for a day while normal funding goes through at once. The official account's time-lock cannot be shorter than a day, so the video shows it pending.
- Show a second rejection that comes from our own vault (a task over the per-task cap), and say plainly which layer refused which action. Bloxchain decides who may call what. It has no notion of amounts, so the caps are ours.
- Explain in the README why a check in the Worker would not be enough: the model, the phone and the server can all be compromised, and the account still refuses.

## 3. Uniswap Foundation

The bar to qualify is paperwork, so the swap itself has to be good.

| To qualify | How |
|---|---|
| "Build on or integrate any part of the Uniswap stack" | An exact-output swap, WETH to USDC, for exactly the task's shortfall, on Sepolia |
| "A public GitHub repository with open-source code, a FEEDBACK.md file" | Root `FEEDBACK.md` with a Uniswap section |
| "a completed submission to the Uniswap Developer Feedback Form ... that includes the link to your FEEDBACK.md file" | https://developers.uniswap.org/hackathon-feedback |
| "Make sure your README clearly points to the relevant contracts and lines of code" | README links to the lines in the vault that swap, the lines in the Worker that quote, and the swap transaction |

**To place:**
- The swap is exact-output with a maximum input, so the user never sells more than the plan allows and never ends up holding spare stablecoins they didn't ask for.
- The swap happens inside the governed funding call, in the same transaction as the escrow deposit. HELD's key cannot swap for any other reason, any other amount or any other pair. That is decision 22 enforced on-chain, and it is one story with the Bloxchain prize.
- The pool and the quote were checked live: the 0.05% WETH/USDC pool on Sepolia holds 54 million test USDC, and buying exactly 30 USDC quoted at 0.000642 WETH.
- Quote first, and record the amount sold in the task log for the user's tax records.

## What goes in the ETHGlobal submission

| Item | Decision |
|---|---|
| Submission option | **Finalist and Partner Prizes**. Partners judge asynchronously either way. Finalists present live on 7 December at 17:00 UTC (22:30 IST): four minutes of demo and three of questions. |
| Partner prizes | ENS, ParticleCS, Uniswap Foundation |
| Video | Two to four minutes or the upload is rejected. 720p or better. A screen recording, never a filmed phone. A person narrates: no synthetic voice, no music with captions. Not sped up. Cutting out waiting is allowed, so the 2-minute cool-off is cut. |
| Live demo link | The live board on the Worker |
| Repository | Public, with small commits made all through the build. "Submissions with large single commits or missing histories may be disqualified." |
| AI attribution | The README says which files were written or assisted by AI |

## Three rules the team has to act on

1. **Pre-existing work.** The research notes were written on 2 December, a day before the hackathon started. On the Classic track, "prior project-specific code, designs, or assets are not allowed", and projects built before the event "won't qualify for partner prizes or the Finalist category". The notes are research rather than code or design, and the README already discloses them. Two things remain: check in the Hacker Dashboard which track we are on, and send ETHGlobal the written disclosure the global rules ask for.
2. **Plans in the repository.** The rules say that with spec-driven development "you must include all spec files, prompts, and planning artifacts in your submission repository". This folder is git-ignored at the founder's request. If the build is driven from these plans, they belong in the submission. See the open decisions in the [plan index](README.md).
3. **Meaningful human contribution.** "Submissions that rely entirely on AI without meaningful contributions from team members may not be eligible." The product decisions, the direction of the build and the narrated video are the team's. The README should say so plainly.

## How we talk about it

From [research/01-prior-art-conflicts.md](research/01-prior-art-conflicts.md): no earlier ETHGlobal project does what HELD does as a whole, but "an agent hires a human and pays from escrow" is crowded this year.

- **Lead with the person and the moment.** "When someone with CPTSD goes dark, the bills still come due."
- **Make the safety design the technical story.** A key that can only fund escrow, an escrow with two exits, a check that comes from the biller and not the helper, and a cool-off where either side can object.
- **Name the prior art in one line** before a judge does: Human as a Service, hands for ai, RentAHuman.
- **Don't claim as new:** agents hiring humans, escrow with disputes, spending caps for agents, paying bills with crypto, or inactivity switches.

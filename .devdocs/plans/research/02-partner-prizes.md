# 02 — Partner prizes for ETHGlobal Agentic Markets

Researched 6 December 2026, about 05:30–06:00 UTC. All of the ETHGlobal pages below were opened and read in a browser. Their text came back in full, and requirement text is quoted from it word for word. Anything inferred rather than read is marked **[inferred]**.

> **Read this first: the deadline is today.** Submissions close **Sunday 6 December 2026 at 12:00 pm EST (17:00 UTC, 22:30 IST)**. At the time of writing that is about 11 hours away. "3–10 December" is the whole event window: judging and the closing ceremony fall after the deadline.

---

## 1. Event facts and rules

| Item | Value | Source |
|---|---|---|
| Name | **Agentic Markets** (slug `agenticmarkets`) | https://ethglobal.com/events/agenticmarkets |
| Format | "Async hackathon", online, December 3 – 10, 2026. The page claims "800+ Attendees". | event page |
| Hacking began | 2026-12-03 17:00 UTC | event schedule (embedded JSON) |
| Deadline to apply | 2026-12-02 17:00 UTC (**already passed**; we assume the team is registered) | event schedule |
| **Submission deadline** | "All projects must be submitted by **Sunday, December 6th 2026 at 12:00 pm EST**. Late submissions won't be accepted". In the page data: `submissionDeadline: 2026-12-06T17:00:00.000Z` | https://ethglobal.com/events/agenticmarkets/info/details |
| Judging round 1 | 2026-12-06 20:00 UTC, "Async Project Judging" | schedule |
| Judging round 2 | 2026-12-07 17:00 UTC, "Live Project Judging" (finalists) | schedule |
| Closing ceremony | 2026-12-10 17:00 UTC | schedule |
| Total prizes | "$50,000 Available in prizes": Hedera $15,000, Uniswap Foundation $5,000, ENS $5,000, Tachi $1,750, ParticleCS (Bloxchain) $1,750 | event page |
| Team size | `team_size: 1–5` | event page |
| Partner prize cap | "you can select **up to 3 Partner Prizes** to apply for. If a partner has multiple tracks, you can be eligible for all of them while only counting as 1 Partner Prize." The event page also says `sponsor_sdks: up to three`. | info/details |

### Event-wide rules that affect us (quoted from https://ethglobal.com/events/agenticmarkets/info/details unless noted)

- **Two submission options.** "1. Finalist and Partner Prizes — Opting for this will require you to present your project to judges in the Finalist judging session. Partners will be judging your project asynchronously." / "2. Partner Prizes Only — You can select up to 3 Partner Prizes during submission. For each partner prize, you'll need to explain how you've used or integrated their tools, provide feedback, and share relevant comments." You do **not** have to choose between finalist judging and partner prizes: option 1 includes both.
- **Demo video.** "You are required to submit a 2-4 minute demo video". "Videos under 2 minutes or over 4 minutes will be automatically rejected during upload." Other rules on that page:
  - "DO NOT export the video in any resolution less than 720p"
  - "DO NOT speed up the video to fit under the time limit"
  - "DO NOT play music with text on the video describing your project (instead of talking)"
  - "DO NOT use mobile phones to record the video submission"
  - "DO NOT use a text to speech synthesizer / AI Voiceover"
  - Editing out waiting time is allowed: "The video can be edited to remove any unnecessary waiting".
  - **Effect on HELD:** the iPhone demo must be captured from the Simulator or by screen-mirroring to a Mac, never by filming the phone. A human must narrate, and the 2-minute cool-off must be edited out rather than sped up.
- **Pre-existing work (Classic track).** "If you're entering the Classic "From Scratch" track, all work on your project must begin after the hackathon officially starts. Any prior project-specific code, designs, or assets are not allowed unless they're from public libraries or starter kits. Projects built before the event may still participate but **won't qualify for partner prizes or the Finalist category**."
- **Continuity tracks.** "Continuity submissions must clearly document pre-existing work and include new features or functionality developed during the hackathon; eligibility for partner prizes may vary by event and partner." The global rules (https://ethglobal.com/rules) add: "you must disclose any pre-existing work in writing to the ETHGlobal team".
- **Version control.** "Submissions with large single commits or missing histories may be disqualified". The global rules add: "Any repositories with single commits of large files without proper history will be default assumed to be unqualified unless proven otherwise." **Effect on HELD:** commit small and often from now until submission.
- **AI tools.** These are permitted, with conditions:
  - "Attribution: Clearly document in your submission where and how AI tools were used … which parts of the code, specific files, or assets were generated or assisted by AI."
  - "Submissions that rely entirely on AI without meaningful contributions from team members may not be eligible for partner prizes or finalist consideration."
  - "Spec-Driven Development … you must include all spec files, prompts, and planning artifacts in your submission repository."
  - **Effect on HELD:** `.devdocs/plans/` is git-ignored. If the build is driven by these plans and briefs, the rule says they must go into the submitted repository. Decide this deliberately.
- **Live judging, if we are a finalist.** "Each team has 7 minutes to present: 4 minutes for the demo, followed by 3 minutes for Q&A". The async first round screens projects ("Typically, only the top 20% of projects advance"). "At most async events, the majority of prizes are paid out to projects that do not advance to the live judging."
- **Judging criteria** (finalist): Technicality, Originality, Practicality, Usability (UI/UX/DX), WOW Factor.
- **Live or deployed demo.** ETHGlobal itself does not require one. **ENS does**: see its prize below.

### Pre-existing-work risk for HELD (rule-driven, not inferred)

Our README says the concept and research notes in `.devdocs/kb` were "written on 2 December 2026". That is **before** the 3 December 17:00 UTC kickoff. Under the Classic track, "prior project-specific … designs, or assets are not allowed", and a breach costs **all partner prizes and finalist eligibility**. The README already discloses this well. Before submitting, the team must:
- confirm in the Hacker Dashboard which track we registered on (Classic or Continuity);
- send the written disclosure to the ETHGlobal team (Discord or email), as the global rules require.

I could not see our dashboard. Notes and research are arguably not "code, designs, or assets", but `meet-held.html` (a designed page) was one, which is presumably why it was removed. **[inferred]**

---

## 2. Every partner prize

Source for every row: https://ethglobal.com/events/agenticmarkets/prizes (per-partner pages at `/prizes/<partner>`). "Ranked" means fixed places; "pool" means split among all qualifying projects.

| Partner | Track | Amount and structure | Requirements (quoted) | Chain | Deliverables | Docs |
|---|---|---|---|---|---|---|
| **ENS** | 🤖 Best Integration of AI Agents with ENSv2 | **$5,000, ranked**: 1st $2,000 / 2nd $1,500 / 3rd $1,000 / 4th $500 | "It should be obvious how ENS improves your agent's identity or discoverability, not just a cosmetic add-on. Your agents' names must be registered on Sepolia or Mainnet and resolve, with bonus points for Mainnet. Demo must be functional (no hard-coded values). Submit with a link to a working live demo, as a video alone won't qualify." | **Sepolia** or Mainnet (for the names) | Names registered and resolving; **link to a working live demo**; video | ENSIP-25 https://docs.ens.domains/ensip/25 · ENSIP-26 https://docs.ens.domains/ensip/26 · ENSIP-28 https://docs.ens.domains/ensip/28 · ENSIP-31 https://docs.ens.domains/ensip/31 · ENSv2 https://docs.ens.domains/ensv2/overview · CLI https://github.com/ensdomains/ens-cli · https://docs.ens.domains/building-with-ai/ · workshop https://www.youtube.com/watch?v=sCr12VXB-Ek **[inferred: video order on page]** |
| **ParticleCS (Bloxchain)** | 🛡️ Best Governed Agentic App with Bloxchain Protocol | **$1,750, ranked**: 1st $1,000 / 2nd $500 / 3rd $250 | "Build with the latest public @bloxchain/contracts and @bloxchain/sdk using the current official deployment addresses" · "Deploy on any officially supported network with at least one governed Account" · "Submit a public GitHub repo (setup, architecture, and explorer/tx links) and a 2–4 minute demo video showing both an allowed and a rejected action enforced on-chain" · "Include a root-level FEEDBACK.md in that repository, complete the Bloxchain Builder Feedback Form with your repo URL and the link to that file, and note Form completion in your submission write-up". The page also says: "Extending an Account contract is optional and not required to win." | Any official network; **Sepolia is official** (see §4) | Repo with setup, architecture and tx links; video showing an **allowed and a rejected** on-chain action; root `FEEDBACK.md`; feedback form https://forms.gle/DKkTisEkeEeh7nay7; a line in the write-up saying the form is done | https://docs.bloxchain.app/developers · https://github.com/PracticalParticle/Bloxchain-Protocol · addresses https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json · npm `@bloxchain/sdk` (latest 2.0.2), `@bloxchain/contracts` (latest 2.0.0) · workshop https://www.youtube.com/watch?v=VQoCB836xfA **[inferred: video order]** |
| **Uniswap Foundation** | 🦄 Build with Uniswap | **$3,000, ranked**: 1st $1,500 / 2nd $1,000 / 3rd $500 | Description: "Build on or integrate any part of the Uniswap stack, including the Uniswap API, the Uniswap AMM (v2, v3, or v4), CCA, or any other Uniswap protocol." Requirement: "A public GitHub repository with open-source code, a FEEDBACK.md file, and a completed submission to the Uniswap Developer Feedback Form (https://developers.uniswap.org/hackathon-feedback) that includes the link to your FEEDBACK.md file." · "Make sure your README clearly points to the relevant contracts and lines of code so we can verify your integration." | Not stated: any chain Uniswap is on | Open-source repo; `FEEDBACK.md`; Uniswap feedback form; README pointing to the exact lines | Workshop https://www.youtube.com/watch?v=QTiIJqsh2Vg **[inferred: video order]**. No docs links are given on the prize page. |
| Uniswap Foundation | 🦄 Build with Uniswap (Continuity) | $2,000, ranked: 1st $1,000 / 2nd $1,000 | Same text, and "This prize is only available to Continuity Track participants" | — | same | — |
| **Hedera** | 🧠 Smartest DeFi Agent | **$7,000, ranked**: $4,000 / $2,000 / $1,000 | "An AI agent that decides on and executes at least one DeFi action on Hedera testnet or mainnet, such as a trade, order, deposit, repayment or vote." · "Public GitHub repo with a README covering setup, architecture and how the agent makes its decisions." · "Demo video of five minutes or less showing the agent making a decision and acting on it." Extra points: "Guardrails like spending limits or human approval for large moves", "Pays for its own data via x402", "On-chain agent identity using ERC-8004 or HCS-14", "Useful decision audit trail on HCS". | **Hedera** testnet or mainnet | Repo and README; video | https://docs.hedera.com/ · https://docs.hedera.com/solutions/tools/scaffold-hbar · https://hedera.com/discord |
| Hedera | 💰 Most Profitable Agent | $7,000, ranked: $4,000 / $2,000 / $1,000 | "An agent with its own Hedera account that both earns and spends. It must receive at least one payment for work done and pay for at least one of its own inputs." · "A revenue and cost ledger covering the demo period, with transactions viewable on HashScan." · "Revenue must come from counterparties other than the builder. Payments from your own wallets do not count." · plus a repo and a video of 5 minutes or less | Hedera | Ledger on HashScan; external revenue | https://github.com/hashgraph/hedera-agent-kit-js · https://blocky402.com/ |
| Hedera | ♻️ Built on Hedera (Continuity) | $1,000, **pool** ("Split evenly between all qualifying projects") | "The project must have been built for a previous hackathon or already exist in some form on Hedera." Continuity Track only. | Hedera | — | — |
| **Tachi** | 🤖 Best Agentic App on Bitcoin with Tachi | **$1,750, ranked**: $1,000 / $500 / $250 | "A public repo with setup instructions, and a short demo video showing the full flow." · "Contract address(es) on Tachi on Bitcoin Signet, with links to successful transactions on signet.tachibtcscan.com." · "A README section explaining what the agent does autonomously, where Tachi is used, and what is mocked or runs offchain." · "A short security note covering key custody, spending controls, trusted services, and known limitations." One suggested idea is almost HELD exactly: "Discover & hire agents: ERC-8004 … Stretch goal: ERC-8183-inspired test-token escrow with a designated evaluator to approve/reject work". | **Tachi Bitcoin Signet** (EVM via SatVM) | Contracts on Tachi Signet; tx links; README section; security note | https://docs.tachibtc.com/evm · https://remix.tachibtc.com/ · https://faucet.tachibtc.com/signet · https://signet.tachibtcscan.com/ |
| ETHGlobal | Agentic Markets Finalist (top 10) | Per person: solo 250 USDC; team of 2: 250 USDC + 250 USDC travel; team of 3–5: 1,000 USDC + 500 USDC travel; plus a hoodie, $828 off ETHGlobal Plus and $10,000 in AWS credits | Choose "Finalist and Partner Prizes" at submission and present live on 7 Dec | — | — | info/details |

**What is not on the list:**
- No Cloudflare prize.
- No embedded-wallet or account-abstraction sponsor (no Privy, Coinbase CDP, Dynamic or Alchemy).
- No standalone x402 or ERC-8004 sponsor. x402 appears only as a BuidlGuidl workshop on 2 Dec and as Hedera "extra points"; ERC-8004 appears only as Hedera extra points and a Tachi idea.

---

## 3. Recommendation: the best three for HELD, plus two backups

The ranking weighs fit with the existing loop, extra build hours, prize count and structure, and expected crowding **[crowding is inferred]**. All three picks run on **Ethereum Sepolia**, so the whole loop stays on one chain.

### #1 — ENS: Best Integration of AI Agents with ENSv2 ($5,000, 4 ranked places)

- **Why it fits.** The prize text almost describes our marketplace: "Manage your agent fleet as a subtree of your namespace", "Publish what an agent does and how to reach it over MCP or A2A", "declare which assets and chains it prefers to be paid in". HELD's helpers as subnames carrying a payout address, payment preference, bid endpoint, skills and track record is a direct, non-cosmetic use. The agent **finds helpers by name and pays the address their name resolves to**. Four places, the largest number of places among the prizes that suit us.
- **Minimum to qualify.**
  1. Register a parent name on Sepolia (for example `held-demo.eth`). Create 2–3 helper subnames and one name for HELD's agent.
  2. Set records on each name: `addr` (payout address), text records `agent-context` and `agent-endpoint[...]` (ENSIP-26) for the bid endpoint, and skills and track record as text records.
  3. **At runtime** the Worker resolves each helper's endpoint and payout address from ENS when the task is posted, and the escrow pays the resolved address. "no hard-coded values" is a hard rule.
  4. Provide **a working live demo link**. A native iOS app cannot be that link, so host a small public web page on Cloudflare Workers that shows live task and bid state and resolves the helper names. Alternatively, accept a TestFlight link, but it is unclear whether that counts **[inferred]**. "a video alone won't qualify."
- **To win rather than just qualify.**
  - Use ENSIP-31 payment preferences (USDC on Sepolia) to choose the escrow token.
  - Have the agent **write the track record back** after release, for example a `held.completed` count, via ENSv2 Enhanced Access Control. That makes the name a live reputation.
  - Show a helper being added as a subname during the demo.
  - Bonus points apply for Mainnet names. Skip that given the time.
- **Hours:** about 1.0–1.25 h (registration and records about 0.5 h with ens-cli or viem; runtime resolution about 0.25 h; live web page about 0.5 h, shared with the overall demo).
- **Risks.**
  - ENSv2 Sepolia contracts are new (the ENSv2 overview says addresses exist "for both Ethereum Mainnet and Sepolia"). Fallback: v1 Sepolia registry and resolver, which still "resolve". The track title says ENSv2, so v1 may score lower **[inferred]**.
  - Missing the live-demo link disqualifies the entry outright.

### #2 — ParticleCS (Bloxchain): Best Governed Agentic App ($1,750, 3 ranked places)

- **Why it fits.** HELD's scoped key that "can call one function only" maps to Bloxchain's model:
  - a role holding an allowlisted function on an allowlisted destination;
  - "Review-before-settle flows", in which routine operations run under pre-approved rules while sensitive actions wait on hold;
  - "Pair Bloxchain's on-chain guardrails with DeFi protocols, agent identity, payment rails", which is literally Uniswap plus ENS plus escrow.

  This is a small, niche sponsor, so likely few entrants **[inferred]**.
- **Minimum to qualify.**
  1. Use `@bloxchain/sdk@2.0.2` and `@bloxchain/contracts@2.0.0` with the official CreateX catalog addresses on **Sepolia**. Sepolia is listed `"status": "official"` in `official-deployed-addresses.json`, updated 2026-12-02.
  2. Deploy one governed Account (BasicFactory → BasicAccount) owned by the user.
  3. Give HELD's agent key a role allowed to call only `Escrow.fund(...)` (and the token `approve` it needs) through `GuardController`. The allowlist covers the escrow and USDC token targets.
  4. **The video must show an allowed action and a rejected one enforced on-chain**: for example, the agent funds the escrow (allowed), then tries to transfer USDC to itself or to exceed the cap, and the transaction reverts.
  5. Root-level `FEEDBACK.md`, the form at https://forms.gle/DKkTisEkeEeh7nay7, and a line in the write-up: "Bloxchain Builder Feedback Form completed".
  6. Repo README with setup, architecture and **explorer tx links**.
- **To win.**
  - Use the account's own **time-lock** for the risky path. The docs say the "Delayed release" path waits for the time lock, `approveTimeLockExecution` reverts if called early, and "An agent cannot widen its own access … changes are themselves governed requests".
  - Show "raise limit" sitting PENDING in the time-lock while normal funding passes immediately.
  - Explain in the README why an off-chain check in the Worker is not enough.
- **Hours:** about 1.25–1.5 h. This is the riskiest piece of engineering:
  - Bloxchain executions go through a **Broadcaster** role submitting EIP-712 meta-transactions, or through `executeWithTimeLock` plus an approver.
  - The Sepolia account mint is gas-heavy: about 76.7M gas observed, sent with a 100M limit, per the addresses file.

  Use the SDK, not hand-rolled calls.
- **Risks.**
  - The wallet layer is unfamiliar. The SDK is TypeScript, so call it from the Worker; Swift only signs or asks the Worker.
  - 2.0.x was released on 2 Dec, so it is fresh code.
  - Our notes assume a time-lock of at least 1 day. The protocol has a per-account `getTimeLockPeriodSec()`, so set it short enough for the demo. A 1-day lock cannot be shown completing live; showing it PENDING is enough.

### #3 — Uniswap Foundation: Build with Uniswap ($3,000, 3 ranked places)

- **Why it fits.** The exact-shortfall WETH→USDC swap is a real, necessary step in the loop, not decoration. The qualification bar is purely paperwork (open source, `FEEDBACK.md`, form, README pointers).
- **Minimum to qualify.**
  1. A real swap on Sepolia through a Uniswap contract, for example an exact-output swap on the v3 SwapRouter02 or v4 Universal Router, executed from the governed account or the agent path.
  2. A `FEEDBACK.md`.
  3. The Uniswap Developer Feedback Form at https://developers.uniswap.org/hackathon-feedback, submitted with the link to `FEEDBACK.md`.
  4. README lines that point to the exact contract and lines of code that call Uniswap.
- **To win.**
  - Use **exact-output** (`exactOutputSingle`) so the swap delivers exactly the shortfall, with `amountInMaximum` as slippage protection, and quote first via the Quoter.
  - Better still, route the swap **through the Bloxchain allowlist** (Uniswap router as an allowlisted target), so the guardrail and the swap are one story.
  - A v4 hook would score higher but costs too much time.
- **Hours:** about 0.5–0.75 h.
- **Risks.**
  - **Sepolia liquidity for the WETH/USDC pair is thin and may not exist for the test USDC we use [inferred, not checked].** The reliable fallback (+0.25 h) is to create our own v3 or v4 pool for WETH and our chosen USDC and seed it.
  - Uniswap is the most generic track and probably the most crowded of our three **[inferred]**, with only 3 places.
  - The Uniswap API may not serve Sepolia **[not checked]**, so call the contracts directly.

**Total for the three: about 2.75–3.5 h of partner-specific work.** That only fits inside a 4-hour budget if the escrow, Worker and iOS loop are already mostly built or are built in parallel by other people. If time runs short, cut in this order: the ENS write-back of track record, the Bloxchain time-locked "raise limit" demo, then the Uniswap Quoter.

### Backup A — Tachi: Best Agentic App on Bitcoin with Tachi ($1,750, 3 ranked places)

- **Why.** Its suggested idea, "Build a marketplace to discover, evaluate, and hire agents … Stretch goal: ERC-8183-inspired test-token escrow with a designated evaluator to approve/reject work", is HELD's marketplace and escrow almost word for word. It is a niche sponsor, so probably low competition **[inferred]**. It is EVM, so the Solidity and Foundry escrow should deploy unchanged **[inferred]**.
- **Cost.** The escrow must be deployed and exercised on **Tachi Bitcoin Signet**, and neither Bloxchain nor Uniswap are there. We would deploy a second copy of the escrow there and run a fund→release flow (about 1 h), plus a README section and a security note (about 0.25 h).
- **When to use it.** As the replacement for Uniswap if no workable Sepolia pool exists, accepting that the swap step would then not earn a prize.

### Backup B — Hedera: Smartest DeFi Agent ($7,000, 3 ranked places)

- **Why.** It has the largest money. The extra points ("Guardrails like spending limits or human approval for large moves", decision audit trail) suit HELD.
- **Cost.**
  - It requires the DeFi action on **Hedera**. That means moving the swap and escrow to Hedera testnet (SaucerSwap rather than Uniswap) and dropping or duplicating Bloxchain, which is not on Hedera's official list.
  - The judging asks "how smart and useful your agent is", and a bill-paying shortfall swap is a thin DeFi decision.
  - Hedera ran a Claude Code workshop for this event, so expect a crowded track **[inferred]**.
- **Recommendation.** Only if the team decides to rebuild on Hedera, which is not advisable with about 11 hours left. **Most Profitable Agent** does not fit, because it needs revenue from outside counterparties.

---

## 4. Verdict on the tentative choices

| Choice | Verdict | Reason |
|---|---|---|
| **Bloxchain** | **Keep** | A real partner here: "ParticleCS", $1,750, 3 places. Sepolia is an official network. The governed-account, scoped-key and review-before-settle story is exactly the brief. Add the **allowed and rejected on-chain action** to the video (mandatory), the root `FEEDBACK.md` and the feedback form. Our note that "raising a limit goes through Bloxchain's time-lock" matches the docs. The "≥ 1 day" figure is our own setting (`getTimeLockPeriodSec()` is per account), not a Bloxchain constant. |
| **ENS** | **Keep, and rank it first** | $5,000 across 4 places, and the closest fit to the prize text. Our design (helper subnames with payout address, payment preference, bid endpoint, skills and track record) lines up with ENSIP-26, ENSIP-31 and ENSIP-25. **New hard requirements:** a **working live demo link** (a video is not enough) and **no hard-coded values**. Prefer ENSv2 Sepolia contracts. |
| **Uniswap** | **Keep, as third** | $3,000, 3 places, a light qualification bar. Add `FEEDBACK.md`, the Uniswap feedback form and README pointers to code lines. Verify or create Sepolia liquidity first. Tachi is the swap-in if liquidity blocks us. |
| **Ethereum Sepolia** | **Keep** | ENS requires Sepolia or Mainnet names. Bloxchain lists Sepolia as official. Uniswap is deployed there. No chosen prize requires another chain. |

---

## 5. Submission checklist

### ETHGlobal form (Hacker Dashboard), due 6 Dec 12:00 pm EST / 17:00 UTC
- [ ] Project title, short description, description, how it's made.
- [ ] **Public GitHub repo** with a steady commit history (no large single commits).
- [ ] **Demo video, 2–4 minutes**:
  - at least 720p;
  - screen recording, not filmed on a phone;
  - a human voice, with no TTS or AI voiceover and no music-plus-captions;
  - not sped up, with the cool-off cut out by editing instead.

  The same video must show the Bloxchain allowed and rejected actions.
- [ ] Choose **"Finalist and Partner Prizes"**, which keeps both doors open. If we become a finalist, we present on 7 Dec 17:00 UTC: 4 min demo, 3 min Q&A.
- [ ] Select exactly **3 partner prizes: ENS, ParticleCS, Uniswap Foundation**. For each, explain the integration, give feedback and add comments.
- [ ] **Disclose pre-existing work** (the 2 Dec notes) in the submission. Confirm the track (Classic or Continuity) in the dashboard, and send the written disclosure to ETHGlobal.
- [ ] **AI attribution**: which files were AI-generated or AI-assisted. If spec-driven, include spec files, prompts and planning artifacts in the repo (`.devdocs/plans` is currently git-ignored).

### ENS
- [ ] Parent name and helper and agent subnames registered on **Sepolia** (ENSv2 if workable), and they resolve.
- [ ] Records: `addr`, `agent-context`, `agent-endpoint[...]`, payment preference (ENSIP-31), skills and track record text records.
- [ ] The app and Worker resolve names live, with no hard-coded addresses or endpoints.
- [ ] **A working live demo link** in the submission (a public Worker page).
- [ ] The README states how ENS is used and lists the names.

### ParticleCS (Bloxchain)
- [ ] Latest `@bloxchain/contracts` (2.0.0) and `@bloxchain/sdk` (2.0.2), official addresses, Sepolia.
- [ ] At least one governed Account deployed. Its address and the tx links go in the README.
- [ ] README: setup, architecture, explorer and tx links.
- [ ] Video: one **allowed** and one **rejected** action enforced on-chain.
- [ ] **Root-level `FEEDBACK.md`**.
- [ ] Form https://forms.gle/DKkTisEkeEeh7nay7 completed with the repo URL and the `FEEDBACK.md` link.
- [ ] The write-up says the form was completed.

### Uniswap Foundation
- [ ] Open-source public repo.
- [ ] `FEEDBACK.md`. The same root file can cover both partners in separate sections **[inferred: neither page forbids it]**. Safer still: one root `FEEDBACK.md` with a Bloxchain section and a Uniswap section.
- [ ] Form https://developers.uniswap.org/hackathon-feedback submitted **with the link to `FEEDBACK.md`**.
- [ ] README points to the contract and the exact lines that call Uniswap, plus the swap tx link.

---

## 6. What I could not check

- **Our dashboard.** Which track (Classic or Continuity) the team registered on, and whether registration was completed. Applications closed on 2 Dec.
- **Whether the shared ETHGlobal form has extra fields** beyond what the info page describes.
- **Sepolia WETH/USDC liquidity** on Uniswap v3 or v4, and whether the Uniswap API serves Sepolia. The Uniswap prize page links no docs.
- **ENSv2 on Sepolia in practice.** I did not read the deployments list, only the overview sentence saying Sepolia addresses exist. Nor did I check whether ENS judges accept v1 names under an "ENSv2" track title.
- **Workshop videos.** I did not watch them. Their mapping to partners is by page order **[inferred]**.
- **Crowding.** Expected crowding per track is inferred from sponsor size and genericness, not from data. Submission counts are not public before judging.
- **A TestFlight link as the ENS "live demo".** Whether it counts is unknown. A public web page is the safe choice.
- **Bloxchain gas and SDK behaviour** on Sepolia are from the addresses file and docs, not tested.
- **The ETHGlobal Continuity announcement** on X (https://x.com/ETHGlobal/status/2056399209767866682) was not opened.

## Sources

- Event: https://ethglobal.com/events/agenticmarkets
- Prizes: https://ethglobal.com/events/agenticmarkets/prizes
- Event rules and submission info: https://ethglobal.com/events/agenticmarkets/info/details
- Global rules: https://ethglobal.com/rules
- Bloxchain official addresses: https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json
- Bloxchain docs: https://docs.bloxchain.app/llms.txt (how-it-works, for-ai-agents, guides/contract-calls)
- ENS docs: https://docs.ens.domains/ensv2/overview, /ensip/25, /ensip/26, /ensip/31
- npm registry: `@bloxchain/sdk`, `@bloxchain/contracts`

# Decisions and open questions

[← Index](README.md)

Decisions 1–18 were made on 2 December 2026. Decisions 19–24 set out HELD's core loop: the wallet, SMS, email and calls as data sources, Dark State detection, the helper marketplace and escrow. Decisions 25–34 accept the recommended defaults for the questions that loop raised. Decisions 35–39 were made on 5–6 December 2026 for the hackathon demo build, and are listed in their own section below.

## Decisions

| # | Question | Decision | What it changes | See |
|---|---|---|---|---|
| 1 | **Product name** | **HELD** | All pages use the name HELD | [README.md](README.md) |
| 2 | **First launch country** | **Australia**, chosen through research. The UK is the runner-up. | Crisis lines, laws, payments and integrations target Australia first | [launch-country.md](launch-country.md) |
| 3 | **Who it's for, and how it's marketed** | Design with and for CPTSD, with no diagnosis required. Market it as life admin for low-capacity days, not as treatment. | Confirms the recommended default | [vision.md](vision.md) |
| 4 | **Medical device or not** | Not a device. No treatment claims. HELD is just a tool, no different from a smartphone. | Every claim in marketing and app-store copy stays within life admin | [privacy-and-compliance.md](privacy-and-compliance.md) |
| 5 | **Platform** | A native mobile app first | Confirms the recommended default | [architecture.md](architecture.md) |
| 6 | **Agents and check-ins** (originally: a messaging channel for check-ins?) | Agents are a one-click opt-in. Without them, HELD stays in reminder mode. | Reminder mode by default and one-click agents. Daily check-ins are replaced by Dark State prompts (24). No outside messaging channel. | [handoff.md](handoff.md) |
| 7 | **Business model** | HELD earns money only when a task is ordered through the marketplace, as a commission paid by the service provider. Users pay HELD nothing. | Now made specific by 23: a flat commission on each helper task | [marketplace.md](marketplace.md) |
| 8 | **Moving money in the MVP** | Yes. It's the core of the product. | Money moves from the user's own wallet into escrow for helper tasks (19–22) | [marketplace.md](marketplace.md) |
| 9 | **Contacting emergency services** | Never on its own. HELD helps the user call, and notifies their crisis contact only if they opted in. | Confirms the recommended default | [safety.md](safety.md) |
| 10 | **Minimum age** | 18+ | Confirms the recommended default | [privacy-and-compliance.md](privacy-and-compliance.md) |
| 11 | **Where data lives** | On the device for now. Add server-side options later, when possible. Cost is a concern. | Updated by 19: local-first, with an encrypted sync so a server can carry on if the phone stops working | [architecture.md](architecture.md) |
| 12 | **How the AI agent is hosted** | A self-run loop on the Messages API | Confirms the recommended default | [architecture.md](architecture.md) |
| 13 | **How long logs are kept** | Logs of tasks taken. Kept for 3 years by default, the user can change this, stored on the device. | Also part of the encrypted sync, so the server can carry on (19) | [privacy-and-compliance.md](privacy-and-compliance.md) |
| 14 | **What trusted contacts can see** | Nothing | No views or dashboards. People only receive messages the user wrote, plus the crisis alert if the user opted in. | [safety.md](safety.md) |
| 15 | **Supporters as secondary users** | Removed. No such plans. | Removed from the roadmap | [roadmap.md](roadmap.md) |
| 16 | **Clinical advisor and lived-experience panel** | Not needed | Crisis wording follows Mindframe and the crisis line's own guidance. User research continues. | [safety.md](safety.md) |
| 17 | **How long a Dark State lasts by default** | Until the user ends it, with a single question at 7 days | Confirms the recommended default | [handoff.md](handoff.md) |
| 18 | **Clinical and legal review of this knowledgebase** | Before anyone outside the team relies on it | Confirms the recommended default | [cptsd-primer.md](cptsd-primer.md) |
| 19 | **HELD's core loop** | The user connects a wallet (stablecoins and other tokens) plus SMS, email and calls. The agent runs regularly, local-first, with a synced server that carries on if the phone stops working. Normal: reminders only. HELD detects a **Dark State** from inactivity and asks; it acts without asking only if the user set that up. In a Dark State, it does what it can directly, and posts tasks that need a person to the marketplace, where helpers bid. Technical and economic feasibility are set aside for now. | Replaces Steady/Low/Handoff with Normal/Dark State. Adds the data sources, sync, wallet and marketplace. | [handoff.md](handoff.md) |
| 20 | **Who reports that a task is done** | The helper | HELD then checks independently before proposing release, for example by looking for the biller's confirmation SMS or email | [marketplace.md](marketplace.md) |
| 21 | **Escrow** | A smart contract HELD doesn't own. HELD can nudge settlement in either direction, but only after a long cool-off. | Funds can only go to the helper or back to the user. HELD only proposes, and the user or the helper can object during the cool-off. | [marketplace.md](marketplace.md) |
| 22 | **Swapping tokens to fund a task** | Yes: only the amount needed, within the caps | A narrow exception to "never trade". Each swap is recorded for tax. | [handoff.md](handoff.md) |
| 23 | **Commission** | Flat per task. Helpers' fees are set by bidding. | Which bid wins doesn't change what HELD earns, so the agent picks for the user. The commission is taken from the helper's payout. | [marketplace.md](marketplace.md) |
| 24 | **Dark State detection** | On by default. The user can opt in themselves too. | By default, detection asks first. The user can also enter a Dark State with one tap. Acting without asking stays an optional setting, off by default. | [handoff.md](handoff.md) |
| 25 | **How long the escrow cool-off lasts** | 72 hours when HELD verified the work independently, and 7 days when it didn't. Refunds after a missed deadline also wait 72 hours. | Escrow settlements wait out these cool-offs before paying the helper or refunding the user | [marketplace.md](marketplace.md) |
| 26 | **How disputes are resolved** | An objection freezes the funds. HELD reviews the evidence and makes a new proposal with a fresh cool-off. If it's still disputed, an independent arbitrator decides. | Sets the dispute route for objections during a cool-off | [marketplace.md](marketplace.md) |
| 27 | **First helper task types** | Fiat bill payments, grocery and pharmacy runs, simple errands | These are the first task types helpers can bid on | [marketplace.md](marketplace.md) |
| 28 | **Checking helpers, and their limits** | An identity check for every helper; police checks for in-person tasks; limits per helper per day while they're new | Sets the checks and limits for helpers | [safety.md](safety.md) |
| 29 | **Identity checks for users** | Required when the user connects a wallet for escrow, not for reminder mode | Identity checks start at wallet connection; reminder-only users skip them | [privacy-and-compliance.md](privacy-and-compliance.md) |
| 30 | **When the server takes over, and for how long** | After 24 hours with no contact from the phone. Lower limits. It stops hiring after 14 days but keeps settling, and notifies the crisis contact if the user opted in. | Sets when and for how long the server carries on for an unreachable phone | [architecture.md](architecture.md) |
| 31 | **Calls: the call log or the audio?** | The call log only (who called, and when) | HELD reads the call log only, with no recording or transcription | [privacy-and-compliance.md](privacy-and-compliance.md) |
| 32 | **Blockchain, wallet and stablecoins** | One low-fee chain with good smart-wallet support, passkey sign-in and recovery, and both Australian- and US-dollar stablecoins | Sets the criteria for the chain, wallet and stablecoins; the specific picks come in Phase 0 | [architecture.md](architecture.md) |
| 33 | **AI model cost** | Start with Claude Opus 5.5 and measure the cost per user per month. Try a cheaper model on routine tasks only if quality holds up in testing. | Opus 5.5 at launch, with cost tracked per user | [architecture.md](architecture.md) |
| 34 | **Records of crisis events** | Keep nothing beyond the task log, unless Australian counsel advises otherwise | Only the task log is kept; there are no separate crisis records | [privacy-and-compliance.md](privacy-and-compliance.md) |

## Hackathon demo build

Decisions 35–39 cover the demo built for ETHGlobal Agentic Markets (3–10 December 2026). They were proposed in the build plan on 5 December 2026 and accepted on 6 December 2026. They set testnet and demo choices only. No earlier decision changes.

| # | Question | Decision | What it changes | See |
|---|---|---|---|---|
| 35 | **Chain and tokens for the demo** | **Ethereum Sepolia**, a testnet. Test USDC is the stablecoin and WETH is the volatile token. | Makes decision 32 specific for the demo only. The production chain and the Australian-dollar stablecoin are still picked in Phase 0. | [architecture.md](architecture.md) |
| 36 | **Smart wallet for the demo** | A **Bloxchain governed account** that the user owns. HELD's key can call one function only: funding a task. Raising a limit goes through Bloxchain's time-lock, which is at least 1 day. | Implements the scoped key and the 24-hour delay on raising limits. Spending caps live in HELD's own funding contract, because Bloxchain limits which functions a key can call, not amounts. Passkey sign-in is not in the demo. | [handoff.md](handoff.md) |
| 37 | **Helper registry for the demo** | **ENS.** Each helper is an ENS subname on Sepolia that carries their payout address, payment preference, bid endpoint, skills and track record. HELD's agent has its own name. | HELD finds helpers and pays them by resolving their names | [marketplace.md](marketplace.md) |
| 38 | **Swap route for the demo** | **Uniswap**, WETH to USDC, for exactly the amount the task is short | Makes the "one approved route" in decision 22 specific for the demo | [handoff.md](handoff.md) |
| 39 | **Escrow cool-off in the demo** | **2 minutes**, fixed when the demo escrow is deployed | Decision 25 is unchanged: the product's cool-offs stay at 72 hours and 7 days | [marketplace.md](marketplace.md) |

## Still open

Nothing is open right now. New questions will be added here as they come up.

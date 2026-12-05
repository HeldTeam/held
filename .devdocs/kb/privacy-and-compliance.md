# Privacy and compliance

[← Index](README.md)

> **Not legal advice.** This is a map of what to check, as of December 2026. Laws in this area are changing quickly. The escrow model in particular needs **a crypto lawyer's opinion before it's built**. A clinical and legal review of the knowledgebase happens before anyone outside the team relies on it (decision 18).

## Decisions that shape this page

| # | Decision |
|---|---|
| 2 | Launch in **Australia** ([launch-country.md](launch-country.md)) |
| 4 | **Not a medical device.** No treatment claims. HELD is a tool. |
| 10 | **18+ only** |
| 13 | **Logs of tasks taken** kept for 3 years by default, and the user can change this |
| 14 | **Trusted contacts see nothing** |
| 19 | **Wallet; SMS, email and calls as data sources; local-first with encrypted sync; Dark State detection; helper marketplace** |
| 21 | **Escrow is a smart contract HELD doesn't own.** HELD only proposes settlement, after a long cool-off. |
| 22 | **Swaps** only to fund a task, for the amount needed |
| 23 | **A flat commission** on each helper task |

## The data is about as sensitive as it gets

HELD holds or touches:

- mental-health information: that the user has CPTSD, their crisis plan and triggers
- **SMS, email and call data**, including other people's messages and one-time codes
- **phone-use patterns** (for detecting a Dark State)
- a **crypto wallet**, its transactions and tax records
- relationships, routines and the user's address
- **helpers'** identity checks and payouts

## Privacy principles

1. **Collect as little as possible.** No trauma history, diagnosis details or mood scores.
2. **Local-first (decided, 19).** Raw SMS, email and call content, one-time codes and AI chats stay on the phone. Only extracted facts (critical tasks, the plan, limits, the task log, open escrow tasks) sync, encrypted.
3. **Phone-use data stays on the phone.** The detector only shares whether a Dark State is suspected, never the raw usage patterns.
4. **The user owns their data.** Export at any time, and deleting it really deletes it, including the synced copy.
5. **No ads, no selling data, no marketing, no training models on it.**
6. **The AI sees only what it needs.** Account numbers are removed, and the relay stores nothing.
7. **Helpers learn only what the task needs** (see [marketplace.md](marketplace.md)).
8. **Logs (decided, 13):** 3 years by default, on the phone and in the encrypted sync. Decided (34): keep no separate crisis records, unless Australian counsel advises otherwise.
9. **Agree retention with every supplier:** the AI provider, identity-check providers, the swap route and blockchain infrastructure.

**A cautionary case:** in 2023 the US FTC ordered BetterHelp to pay $7.8 million for sharing users' mental-health data with advertisers.

## Australia (launch country)

| Area | What applies | What it means for HELD |
|---|---|---|
| **Anti-money-laundering (AUSTRAC)** | From 31 March 2026, the expanded AML/CTF law covers more virtual-asset services, in line with FATF's list, which includes transferring and safekeeping crypto for others. The travel rule applies to transfers. | HELD's role in escrow and swaps is likely in scope. Expect AUSTRAC enrolment, an AML/CTF programme, identity checks on users (decision 29) and helpers (decision 28), transaction monitoring, and suspicious-matter reporting. **Get a legal opinion.** |
| **Crypto platform licensing** | The Digital Assets Framework Act applies from 9 April 2027. Operators of platforms that hold digital assets for others need an Australian financial services licence. | An escrow contract HELD doesn't own may fall outside this, but HELD's power to propose settlements needs legal analysis |
| **Helpers** | A helper who regularly takes crypto in return for paying fiat bills may be providing an exchange service as a business. Crypto received as payment is income. | Helper terms, limits per helper, guidance on tax and registration |
| **Tax (ATO)** | Disposing of crypto, including spending or swapping it, can be a capital gains tax event | Record every swap and payment with its value and date, and give the user an export |
| **Privacy Act 1988** | Health information is "sensitive information" and needs consent. SMS and email contain other people's personal information. Tranche 2 reforms are in draft (August 2026): a "fair and reasonable" test, 72-hour breach reporting, privacy impact assessments. | Explicit consent for each data source; processing on the phone; a privacy impact assessment before launch; a breach plan covering sync, the relay, the marketplace and identity-check providers |
| **Calls and surveillance** | State surveillance-device laws restrict recording private conversations | Call log only (decision 31). Recording or transcribing calls needs legal advice first. |
| **Medical devices (TGA)** | Software that doesn't diagnose, monitor or treat isn't a medical device. The exclusion for digital mental-health tools is under review. | Decision 4 fits. Describe Dark State detection as noticing inactivity to offer help with life admin, never as monitoring mental health. |
| **Online safety (eSafety)** | Codes in force since 9 March 2026 cover AI chatbots that could produce self-harm content | 18+, not a companion; keep the age gate and crisis pathway strong |
| **Consumer law (ACL)** | Bans misleading claims; covers platforms and pricing | Accurate claims, clear fees, and disclosure of the flat commission |
| **Age** | Decision 10 (18+) | An age gate, plus the identity check when a wallet is connected |

## Other markets, for later

**US state AI and mental-health laws:** a growing patchwork.
- Illinois, Nevada, Tennessee, Maine and Rhode Island ban or restrict AI therapy.
- California and New York regulate companion chatbots.

**EU:**
- The AI Act requires disclosure that the user is dealing with an AI, and bans exploiting vulnerable users.
- GDPR treats health data as special-category data.
- MiCA licenses crypto services.

**UK:**
- The new FCA crypto regime takes effect on 25 October 2027.

## Pre-launch checklist (Australia)

- [ ] A crypto lawyer's opinion on escrow, swaps and settlement proposals, covering AML/CTF, the Digital Assets Framework Act, and what helpers need
- [ ] AUSTRAC enrolment and an AML/CTF programme, if the opinion says HELD is in scope
- [ ] Identity checks for helpers and users with wallets; transaction monitoring
- [ ] Counsel's advice on privacy (SMS, email, calls, phone-use data), eSafety, consumer law and tax records
- [ ] A privacy impact assessment
- [ ] An audit of the escrow contract and the wallet's limits
- [ ] Consent screens for each data source, tested with users
- [ ] Crisis wording following Mindframe, and the Australian crisis line directory checked
- [ ] An incident and breach response plan

Related: [launch-country.md](launch-country.md) · [marketplace.md](marketplace.md) · [safety.md](safety.md)

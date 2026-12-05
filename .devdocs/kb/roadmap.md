# Roadmap

[← Index](README.md)

Phases and contents are **proposed**, except where a decision number is given. Technical and economic feasibility are set aside for now (decision 19).

## Phase 0: legal groundwork, research and setup

- **A crypto lawyer's opinion on the escrow model** before building it. Questions to cover:
  - Is HELD providing regulated virtual-asset services under the expanded AML/CTF law (from 31 March 2026)?
  - Does it need a financial services licence once the Digital Assets Framework Act applies (9 April 2027)?
  - What do helpers need?

  See [privacy-and-compliance.md](privacy-and-compliance.md).
- **Advice from Australian counsel** on privacy (including access to SMS, email and calls), eSafety codes, consumer law and tax records.
- **User research** in Australia with 10–20 people who have CPTSD: paid, with consent and support information to hand. Questions to answer:
  - How do they feel about inactivity-based detection?
  - Would they use a crypto wallet?
  - What would they hire a helper for?
- **Smart wallet and escrow contract:** pick the specific chain, wallet and stablecoins to match decision 32, then design the contract and get it audited.
- **Helper supply:** recruit and check the first helpers in one or two cities.
- **Prototype check:** test the Dark State prompt, the handoff plan, a helper task end to end, and the re-entry screen ("Settling") as clickable mock-ups.

## Phase 1: MVP, "the floor keeper"

**Goal:** show that HELD keeps critical tasks going during a Dark State, with real helpers and real escrow (decision 8: moving money is core).

| Included | Details |
|---|---|
| Normal: reminders | The ledger and reminders, on the phone first (decisions 6 and 19) |
| Data sources | SMS, email and the call log, with extraction on the phone (decision 19) |
| Dark State | Detection on by default, asking first; opting in yourself; "I'm away" (decision 24) |
| One-click agents | Bills, groceries and household, meds and health admin, messages, helpers |
| Handoff plan v1 | Critical tasks, hire rules and fee caps, wallet limits, never list, crisis contact, templates |
| Smart wallet | The user owns it, with passkey sign-in; HELD's scoped key with limits built into the wallet |
| **Marketplace** | Post a task, take bids, choose one (decision 23: flat commission). First task types: fiat bill payments, grocery and pharmacy runs, simple errands (decision 27). |
| **Escrow** | Stablecoin escrow, swapping only what's needed (decision 22), the helper reporting completion (decision 20), checks via biller SMS or email, proposals with a cool-off (decision 21) |
| Sync and continuation | Encrypted sync of critical tasks; continuation on the server with lower limits (decision 19) |
| Re-entry | "Nothing is on fire," plus "Settling" with a **Something's wrong** button |
| Safety | Crisis pathway (Mindframe-aligned, works offline), Australian crisis lines, discreet mode, app lock |
| Compliance | Identity checks for helpers and users, AML monitoring, tax records for each disposal of crypto |

**Exit criteria:**
- Critical tasks kept during Dark States.
- Zero wallet actions outside escrow and approved swaps.
- No release proposed without strong evidence.
- Crisis evals pass.
- Few false alarms from detection.
- No serious marketplace incidents.
- AI cost per user is known.

## Phase 2: deeper

- More task types and cities, and helper tiers based on track record.
- The dispute process (decision 26) tuned from real cases.
- Direct payments where billers accept them, without a helper.
- Bank data through Australia's Consumer Data Right, for stronger checks.
- Scheduled Dark States (anniversaries), and plan reviews and versioning.

## Phase 3: breadth

- All life-ledger areas. See [life-ledger.md](life-ledger.md).
- A second country. The UK is the runner-up (see [launch-country.md](launch-country.md)).
- More languages.

## Deliberately out of scope

- Therapy, coaching or "trauma processing" features
- Diagnosis, symptom scoring, or reading mood from message content
- **Secondary users, supporter views or any shared dashboards** (decisions 14 and 15)
- HELD holding user funds itself: escrow is a smart contract HELD doesn't own (decision 21)
- Investing or trading on the user's behalf. The only swaps fund a task (decision 22).
- Engagement mechanics: streaks, badges, leaderboards, or targets for tasks per user
- Under-18 users (decision 10)

Related: [vision.md](vision.md) · [open-questions.md](open-questions.md)

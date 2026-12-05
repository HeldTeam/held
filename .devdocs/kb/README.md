# HELD: product knowledgebase

**HELD is an AI agent that keeps track of the everyday things a person has to manage, so someone with CPTSD can hand off the day-to-day when they're feeling low.**

- **Status:** concept stage. The product decisions so far are in [open-questions.md](open-questions.md).
- **Launch country:** Australia, chosen through research. See [launch-country.md](launch-country.md).
- **Labels used throughout:**
  - **Decided:** settled by the founder. The number refers to the decision in [open-questions.md](open-questions.md).
  - **Brief:** from the founder's original description.
  - **Proposed:** a recommendation from this knowledgebase. Change it freely.
  - **Open:** still needs a decision. Listed under "Still open" in [open-questions.md](open-questions.md).
- **Caveat:** the clinical and legal sections are background for the team. They get a clinical and legal review before anyone outside the team relies on them (decision 18).

## How HELD works (decision 19)

1. **Setup.** The user installs HELD and connects:
   - a **smart wallet** holding stablecoins and other tokens
   - their **SMS, email and calls**
   
   One click switches on each **agent** (bills, groceries, helpers and so on). On a good day, they write a **handoff plan** with limits.
2. **Normal days.** HELD keeps track of what needs doing and whether it got done, and sends calm reminders. Nothing more.
3. **Spotting a Dark State.** HELD watches for inactivity, in how the phone is used and how often HELD is opened. When it suspects a **Dark State**, it asks: "Want me to take a few things off your plate?" It acts without asking only if the user switched that on (decision 24).
4. **In a Dark State.** HELD watches the critical tasks for anything slipping.
   - If it can do a task directly, it does.
   - If a task needs a person, such as paying a bill in fiat, it posts it to the **marketplace**. **Helpers** bid, and HELD picks a bid based on cost, feasibility, seriousness and urgency.
5. **Escrow.** HELD moves the bill amount plus the helper's fee from the user's wallet into an **escrow smart contract** that HELD doesn't own. The helper does the task and reports it done. HELD checks independently, for example by looking for the biller's "payment received" SMS. It then proposes release, which takes effect after a long **cool-off**.
6. **Coming back.** The user gets a short, calm summary: nothing is on fire, here's what got done, and here's what's still settling.

**Everything runs on the phone first.** An encrypted sync lets a server carry on with critical tasks if the phone stops working.

**How HELD makes money** (decision 23): a flat commission on each helper task, taken from the helper's payout. Users pay HELD nothing.

## Key terms

| Term | Meaning |
|---|---|
| **Dark State** | A period when the user can't manage day-to-day life. HELD detects it from inactivity and asks first, or the user opts in themselves. See [handoff.md](handoff.md). |
| **Normal** | Every other time. HELD only reminds. |
| **Ledger** | HELD's structured record of everything the user has to keep on top of. See [life-ledger.md](life-ledger.md). |
| **Critical tasks** | What must still happen in a Dark State: medication, food, rent, bills, pets |
| **Agent** | A one-click opt-in for one area of life (decision 6). Without agents, HELD stays in reminder mode. |
| **Handoff plan** | The user's rules for a Dark State: what HELD may do, hire for and spend, and what it must never do |
| **Permission level** | Remind, Draft, Do, Hire or Never |
| **Helper** | A person or business who bids for tasks on the marketplace. See [marketplace.md](marketplace.md). |
| **Escrow** | A smart contract holding a task's funds. It can only pay the helper or refund the user (decision 21). |
| **Cool-off** | The long wait before a proposed release or refund takes effect, during which either side can object |
| **Smart wallet** | The user's own crypto wallet. HELD has scoped keys with built-in spending limits. |
| **Continuation** | The server carrying on with critical tasks when the phone is unreachable |
| **Crisis pathway** | A separate safety flow that can start at any time. See [safety.md](safety.md). |

## Principles, one line each

- **Ask less.** Every question costs the user energy.
- **No failure states.** Nothing is ever "overdue", "missed" or a broken streak.
- **Notice, then ask.** By default, HELD only acts in a Dark State once the user says yes.
- **Consent comes first.** Agents are off until the user switches them on. Risky settings take 24 hours to take effect.
- **The code and the wallet enforce limits, not the model.** Neither the agent nor the server can move money outside escrow.
- **HELD can't take the money.** Escrow only pays the helper or refunds the user, after a cool-off.
- **It's a tool, not a therapist or a friend.**

The full set is in [principles-and-voice.md](principles-and-voice.md).

## Pages

| Page | What's in it |
|---|---|
| [vision.md](vision.md) | The problem, the vision, the business model, and how to measure success |
| [cptsd-primer.md](cptsd-primer.md) | What CPTSD is, how it affects daily life, and what that means for the design |
| [users-and-scenarios.md](users-and-scenarios.md) | Who it's for, and walkthroughs including a full Dark State with a helper |
| [principles-and-voice.md](principles-and-voice.md) | Trauma-informed principles turned into product rules, and how HELD should talk |
| [life-ledger.md](life-ledger.md) | Everything an ordinary adult keeps track of, and where the data comes from |
| [handoff.md](handoff.md) | Normal and Dark State, detection, agents, the handoff plan, permission levels, re-entry |
| [marketplace.md](marketplace.md) | Helpers, bids, escrow, checking the work, cool-off and settlement, commission |
| [safety.md](safety.md) | Crisis pathway, detection safeguards, abuse and coercion, marketplace and wallet safety, AI risks |
| [privacy-and-compliance.md](privacy-and-compliance.md) | Data sources and sync, and Australian law: AML/CTF, crypto licensing, privacy, tax |
| [architecture.md](architecture.md) | Local-first with sync, the detector, wallet and keys, escrow contract, AI relay, model, tools, evals |
| [roadmap.md](roadmap.md) | Phases from legal groundwork to MVP to breadth, plus what's out of scope |
| [launch-country.md](launch-country.md) | Why Australia, updated for the escrow model |
| [open-questions.md](open-questions.md) | Decisions 1–34, and anything still open |

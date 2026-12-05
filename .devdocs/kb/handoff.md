# Dark State and handoff

[← Index](README.md)

**Brief:** the user can hand off the day-to-day when they're feeling low.

**Decided (19), the core loop:**
- HELD notices when the user may be in a **Dark State**, and asks whether they want help.
- It keeps track of what needs doing and whether it got done.
- In a Dark State, it does what it can directly, and hires a **helper** through the marketplace for anything that needs a person.
- Detection is on by default, and the user can also opt in themselves (decision 24).

This page covers the two states, detection, agents, the handoff plan, permission levels and coming back. Helpers, bids and escrow are covered in [marketplace.md](marketplace.md).

## Two states

| State | What HELD does |
|---|---|
| **Normal** | Tracks what needs doing and whether it got done. Sends calm reminders. Takes no action in the world. |
| **Dark State** | Watches the critical tasks for anything that's slipping. Does what it can directly, within the plan. Hires a helper for anything that needs a person, such as paying a bill in cash or by card. Asks nothing optional. |

These two states replace the earlier Steady, Low and Handoff states.

**A crisis is not a Dark State.** It's a separate safety pathway that can start at any time. See [safety.md](safety.md).

## Detecting a Dark State

**Decided (24):** detection is on by default, and the user can also opt in themselves.

**Signals (decision 19):**
- phone use compared with the user's own normal pattern (proposed: a personal baseline learned over the first 2–4 weeks)
- how often the user opens HELD
- **Proposed supporting signal:** critical tasks starting to slip, such as meds not marked as taken or a bill still unpaid close to its due date

**Never used to judge mood:** the content of messages, emails or calls. HELD reads those to find tasks and confirm payments, not to read feelings.

**What happens when HELD suspects a Dark State:**

1. **It asks once, gently.** "You've been quiet for a bit. Want me to take a few things off your plate?" with the buttons **Yes, take over · I'm OK · Not now**.
2. **By default, it acts only after a yes.** If there's no answer, it asks once more later (proposed: after 12 hours). Then it goes back to normal reminders.
3. **Acting without asking is an optional setting, off by default.** If the user turns it on, HELD enters a Dark State on its own after a set time without an answer (proposed: 24 hours). This setting can only be switched on in Normal, and it takes effect after a 24-hour cooling-off delay.
4. **"I'm away"** pauses detection, so a quiet holiday isn't mistaken for a Dark State.

**Opting in yourself:**
- one tap on **Take over**, a home-screen widget, or a code word the user picked
- or scheduled ahead, for example for an anniversary week

## Leaving a Dark State

- The user taps **I'm back**, or answers "I'm OK".
- **Take back:** one tap stops all new actions straight away. Escrow settlements already under way keep their cool-off (see [marketplace.md](marketplace.md)).
- **Decided (17):** a Dark State lasts until the user ends it. After 7 days, HELD asks once whether to carry on, and follows whatever the plan says.

## Agents and reminder mode

**Decided (6):** agents are a one-click opt-in. Without them, HELD stays in reminder mode.

- In a Dark State, HELD acts only in areas whose agent is switched on. Everywhere else, it keeps reminding.
- **Proposed set:** Bills · Groceries and household · Meds and health admin · Messages · Work · Pets and dependents · Paperwork · **Helpers** (the marketplace, which needs a connected wallet).
- A newly switched-on agent starts with safe defaults (proposed: Draft only), until the user sets payees, caps or templates.
- Switching an agent **off** takes effect immediately. Switching one **on** follows the cooling-off rule below.

## The handoff plan

The plan is written in Normal, in short sessions, and built up over time. It's modelled on WRAP (the Wellness Recovery Action Plan).

| Section | What goes in it | Example |
|---|---|---|
| 1. Critical tasks | What must keep happening, even in a Dark State | Meds, cat food, rent, phone bill |
| 2. Do on its own | What HELD may do directly | Send the sick-day email; reorder the saved basket |
| 3. Hire a helper for | Which tasks can go to the marketplace, the most each one may cost, and the highest helper fee | Phone bill: up to the bill amount plus a $10 fee |
| 4. Draft for me | What to prepare for one-tap approval | Landlord messages |
| 5. Wallet limits | Caps per task, per day and per week. Which tokens may be swapped into stablecoins (decision 22). | $150 per task, $400 per week; may swap ETH |
| 6. Never | What it must never do, even if I ask during a Dark State | Quit my job; message my ex |
| 7. My people | Messages I wrote, who gets them, and when. They see nothing else in HELD (decision 14). | Sister: my "hard week" message after 48 hours of silence |
| 8. Don't contact | People never to contact, and whose messages to hold back | My ex |
| 9. What helps, what doesn't | In my own words | "Put on the rain playlist"; no motivational quotes |
| 10. Dark State settings | Detection, acting without asking (off by default), "I'm away" | — |
| 11. If my phone stops working | What the server may carry on with, and for how long | Critical tasks only, for up to 14 days |
| 12. Coming back | How I want to be welcomed back | "Good news first" |
| 13. Crisis plan | My safety plan, crisis lines and crisis contact | See [safety.md](safety.md) |

**Locked while in a Dark State (proposed):** the following can only be changed in Normal, and changes take effect after a 24-hour cooling-off delay:
- the never list, my people and don't-contact lists
- any increase to a limit
- switching on "act without asking"
- switching an agent on

This protects the user from decisions made in a crisis, or under pressure from someone else.

## Permission levels

| Level | Meaning | Example |
|---|---|---|
| **Remind** | Tells the user; takes no action | Bin day |
| **Draft** | Prepares it; the user approves with one tap | Reply to the landlord |
| **Do** | Acts directly within the limits, logs it, and reports later | Send the sick-day email; reorder the basket |
| **Hire** | Posts a task to the marketplace, picks a bid and funds escrow, all within the plan's fee and spending caps | Get a helper to pay the phone bill |
| **Never** | Refuses, even during a Dark State | Anything on the never list |

### Hard limits no plan can unlock (proposed)

- Crypto only ever moves from the wallet into the **escrow contract** for an approved task. Tokens are only swapped to fund such a task, and only for the amount needed (decision 22). Nothing else: no transfers to people or new addresses, no loans, no investing or trading.
- Never signs contracts, makes legal declarations or submits official forms (it can draft them)
- Never makes medication decisions, or gives medical or legal advice
- Never contacts anyone on the don't-contact list
- Never posts publicly on social media
- Never deletes accounts or data outside HELD
- Never shares mental-health information with anyone, including helpers

### How Do and Hire are enforced

There are two layers, and neither depends on the AI's judgement:

1. **The permission gateway in code,** on the phone and in the server that carries on if the phone stops working:
   - every action must match a ledger item and a plan rule
   - there are caps per action, per day and per week
   - anything unusual becomes a Draft
   - outgoing messages have a daily cap
2. **The wallet itself.** HELD's key for the user's smart wallet can only pay into the escrow contract and use the approved swap route, up to the wallet limits. It can't send funds anywhere else. Even a compromised agent or server can't empty the wallet. See [architecture.md](architecture.md).

Every action goes into the task log, which is kept for 3 years by default and can be changed by the user (decision 13).

## Check-ins

The "Need help?" prompts from Dark State detection replace daily check-ins. A daily check-in at a time the user chooses is still available, but it's opt-in.

## Re-entry

When the user comes back from a Dark State:

1. **Safety first.** "Nothing is on fire." Or, if something really is time-critical, that one thing, stated calmly.
2. **Then optional layers, collapsed until tapped:**
   - **What I did**, grouped ("Paid 2 bills through helpers · Sent 3 messages")
   - **Settling**: helper tasks still in their cool-off, with a one-tap **Something's wrong** button for each
   - **What's waiting**: at most 3 items, each with the smallest next step
   - **Later**: hidden by default
3. **No counts of missed things** and no backlog of notifications.

Related: [marketplace.md](marketplace.md) · [life-ledger.md](life-ledger.md) · [safety.md](safety.md)

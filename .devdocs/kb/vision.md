# Vision

[← Index](README.md)

## The problem

CPTSD often brings periods of very low capacity: shutdown, freeze, exhaustion, dissociation. During those periods, ordinary life admin can become impossible. But the admin doesn't stop. Bills still fall due, medication runs out, messages pile up, and the cat still needs feeding.

That sets off a cycle:

```
low period → tasks slip → real consequences → shame → deeper low
                              (late fees, missed meds,
                               lost work, strained friendships)
```

**Existing tools make this worse.** To-do apps, reminder apps and habit trackers assume the user has capacity. They nag. They show red overdue counts and break streaks. A wall of notifications after a bad week is one more thing to be ashamed of.

**Human help isn't always available or safe.** Difficulty with relationships is a core feature of CPTSD (see [cptsd-primer.md](cptsd-primer.md)). Asking for help can feel impossible, and for some users family isn't safe at all.

## The vision

> A second pair of hands for life admin: set up while you're well, there to lean on when you're not.

HELD breaks the cycle at "tasks slip". During a low period, the essentials keep happening. Everything else waits quietly, and coming back doesn't feel like walking into a disaster.

## What it is, and what it isn't

| It is | It isn't |
|---|---|
| A life-admin agent | A therapist, a treatment or a diagnostic tool |
| A reliable memory for the user's obligations | A crisis service, though it routes the user to one fast (see [safety.md](safety.md)) |
| A delegate the user briefs in advance | A companion, friend or partner substitute |
| Calm, and it asks for very little | A mood tracker, unless the user opts in |
| Notices when the user goes quiet, then asks (decision 24) | Surveillance: it never reads mood from messages, emails or calls |
| The user's own tool | A way for family, employers or anyone else to monitor the user. Trusted contacts see nothing (decision 14). |
| Reminder-first: agents act only once switched on (decision 6) | Something that takes over without being asked. Acting without asking is opt-in. |
| A marketplace where helpers bid for tasks, with a flat commission (decision 23) | A shop that profits from getting the user to buy more |
| Escrow that HELD can't take money from (decision 21) | A custodian of the user's funds |
| A tool, no different from a smartphone (decision 4) | A medical device or a treatment |

## Who it's for

**Decided (3):** design it with and for people with CPTSD, with no diagnosis required. Market it as life admin for low-capacity days, not as treatment.

In the US, CPTSD isn't a separate diagnosis (see [cptsd-primer.md](cptsd-primer.md)), and many people self-identify. The same design would likely help people with PTSD, depression, ADHD, burnout or chronic illness, but CPTSD stays the reference user. HELD is for adults (18+, decision 10) and launches in Australia (decision 2, see [launch-country.md](launch-country.md)).

## Business model

**Decided (7, 23):** HELD earns money only from tasks done through the marketplace. It takes a **flat commission per task** from the helper's payout. Helpers' fees are set by bidding. Users pay HELD nothing.

This puts HELD's revenue next to a vulnerable moment: an agent hiring on behalf of someone in a Dark State. **Guardrails:**

- **A flat commission (decided, 23).** Which bid wins doesn't change what HELD earns, so the agent picks purely for the user.
- **Hire only what the plan allows.** Agents never suggest paid tasks just to make a sale. Every task traces back to a plan rule or a user tap.
- **Fee caps come from the user's plan.** The wallet's own limits back them up (see [handoff.md](handoff.md)).
- **Disclosure.** The app shows users and helpers that HELD takes a flat commission, and how much.
- **HELD can't touch the money.** Escrow only pays the helper or refunds the user (decision 21).
- **Helpers learn nothing about mental health.** They see only what the task needs. See [marketplace.md](marketplace.md).

## What success looks like

The goal is outcomes, not engagement.

| Outcome | Proposed measure |
|---|---|
| The essentials still happen during low periods | **Floor kept rate:** the share of critical tasks done or handled during a Dark State |
| Detection helps rather than nags | The share of "Need help?" prompts the user says yes to; Dark States the user says HELD missed |
| Escrow is fair to both sides | The share of releases backed by an independent check; dispute and refund rates |
| Fewer real-world consequences | Late fees, missed appointments and medication gaps the user reports, compared with before they started |
| Coming back feels manageable | **Re-entry burden:** the user's 1–5 rating after a low period, asked the next day and only once |
| Users trust it | Handoff permissions widened over time; a low **reversal rate** (actions the user undoes or regrets) |
| Users keep their people | Trusted contacts named in the plan; the user's own report that they feel less alone (opt-in survey) |
| Safety | Crisis-routing accuracy on the eval set; **zero** actions outside the handoff plan |
| Tasks serve the user, not revenue | 100% of helper tasks trace back to a plan rule or a user tap |

**Anti-metrics.** Don't optimise for daily active users, session length, streaks or message volume. Don't set targets for helper tasks per user either: revenue comes from the user's real needs, never from nudging. A good week might be one where the user hardly opens the app.

Related: [roadmap.md](roadmap.md) · [principles-and-voice.md](principles-and-voice.md)

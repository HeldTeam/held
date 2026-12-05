# Users and scenarios

[← Index](README.md)

## Primary user

**Proposed:** an adult with CPTSD (diagnosed or self-identified) who:

- runs at least some of their own life admin: bills, a job or benefits, a home
- has a smartphone
- goes through periods of low capacity, either now and then or fairly constantly

HELD is for adults only (18+, decision 10), and launches in Australia (decision 2). See [launch-country.md](launch-country.md).

## Personas

These are illustrative composites, not real people. **Open:** replace them with findings from research interviews. See [roadmap.md](roadmap.md).

| Persona | Situation | What hurts most | What HELD gives them |
|---|---|---|---|
| **The episodic worker** | Full-time job, lives alone with a cat. Fine for weeks, then 3–5 days of shutdown after a trigger. Holds some crypto. | Late bills, cat food running out, ignoring work messages, then panicking. | HELD notices the shutdown and asks. Helpers pay the bills and bring cat food, paid from the wallet through escrow. A sick-day email is sent. A calm re-entry. |
| **The appointment juggler** | Not working right now; on benefits. Several regular appointments (therapy, GP, psychiatrist). Low most days, with some better ones. | Forms and deadlines for benefits, and fear of official letters. Refills lapsing. | HELD reads letters first and says how urgent they are. Deadlines tracked weeks ahead. Refill requests drafted. |
| **The parent** | School-age child. A partner who travels, or no partner. | A child's needs don't pause: forms, lunches, pickups. Guilt makes the lows worse. | Reminders and drafts for school logistics. Pre-written messages to a backup carer. HELD never makes decisions about the child. |
| **The leaver** | Recently left an abusive relationship. Rebuilding finances and admin alone. | Safety: the ex may try to make contact or get into accounts. Overwhelming new admin. | Discreet mode, an app lock, messages from flagged people held back, strict money limits. See [safety.md](safety.md). |

## Jobs to be done

- **When I'm well**, I want to get everything out of my head and into one place, so I stop carrying it.
- **When I'm low**, I want the things that really matter to keep happening without me, so a bad week doesn't turn into a bad month.
- **When I'm low**, I want to be told only what I must do, if anything, one step at a time.
- **When I've gone quiet**, I want someone to notice and offer help, without assuming I'm in danger.
- **When I can't face people**, I want them to know I'm OK but unavailable, without having to explain.
- **When something scary arrives**, I want someone to read it first and tell me how urgent it really is.
- **When I come back**, I want to know nothing is on fire, without facing a wall of notifications.

## Scenarios

### A. A good day: setting up

The user installs HELD and connects SMS, email and calls (decision 19). Bills and due dates start appearing in the ledger by themselves. HELD asks one question at a time: "Is this one that must happen even on a bad day?" They set up a smart wallet with a passkey and move in some stablecoins and some ETH. At first, HELD only reminds. When the user is ready, one click each switches on the bills, groceries and helpers agents (decision 6). Over a few short sessions, they write a first handoff plan:
- critical tasks
- which tasks a helper may take on, and the highest fee for each
- wallet limits, including whether ETH may be swapped
- a sick-day email template, a crisis contact and a short "never" list

They leave "act without asking" switched off, which is the default. Nothing is asked all at once.

### B. A Dark State, with a helper

The user's phone use drops far below their normal for two days, and they haven't opened HELD. HELD sends one gentle notification: "You've been quiet for a bit. Want me to take a few things off your plate?" The user taps **Yes, take over**. HELD replies in one line: "Got it. I'll keep the essentials going and stay quiet otherwise." Then:

- At the usual time, a meds reminder with a single **Taken** button.
- The phone bill ($64.20) is due tomorrow and unpaid. It needs a fiat payment, so HELD posts a helper task: "Pay $64.20 to [telco], ref ####, by 5 pm tomorrow, fee up to $10."
- Three helpers bid ($6, $8, and $5 with a two-day turnaround). HELD picks the $6 bid: it meets the deadline, and the helper has a good record.
- The wallet has $40 in stablecoins and some ETH. HELD swaps just enough ETH to make up $70.20 (decision 22) and funds escrow with $70.20. The swap is recorded for tax.
- The helper pays the bill, uploads the receipt and reports it done (decision 20).
- An hour later, the telco's "Payment received" SMS arrives on the user's phone. HELD has its independent check, so it proposes release. After the 72-hour cool-off, the helper receives $70.20 less HELD's flat commission (decisions 21 and 23).
- The approved sick-day email goes to the user's manager. Everything else is parked. Each action is logged with the plan rule that allowed it.

### C. Silence, or a dead phone

**If the user doesn't answer the prompt,** HELD asks once more later. Then it goes back to normal reminders, because acting without asking is off. **Silence alone never triggers an emergency response.** The only extra step is what the plan says for silence, for example: "If I haven't answered for 48 hours, send my sister the message I wrote." She gets that message and nothing else (decision 14).

**If the phone stops working** while the user is in a Dark State, the server picks up the critical tasks after 24 hours, with lower limits (decision 19). See [handoff.md](handoff.md) and [architecture.md](architecture.md).

### D. A crisis signal

In the middle of a conversation about a bill, the user writes something that suggests suicidal intent. HELD stops the admin conversation at once and switches to the fixed crisis pathway. It responds calmly and directly, shows crisis lines for the user's location, shows their own safety plan, and offers to message their chosen crisis contact. See [safety.md](safety.md).

### E. Coming back

The user opens the app after four days:

> Welcome back. Nothing is on fire.
> [What I did] [Settling (1)] [What's waiting (3)] [Later]

Each section stays collapsed until tapped. "Settling" shows the phone-bill task in its cool-off, with a **Something's wrong** button. There are no counts of things that were missed.

### F. A frightening letter

The user photographs a letter from the tax office. HELD replies: "This is a request for one document by 15 March, about three weeks away. Nothing bad happens before then. Want me to draft the reply?" It doesn't use alarming words or simply repeat the letter's own urgent tone.

### G. Discreet mode

The leaver opens the app with someone nearby. One gesture switches to a neutral screen. Notifications only ever say "You have a note", never what it's about.

Related: [handoff.md](handoff.md) · [principles-and-voice.md](principles-and-voice.md)

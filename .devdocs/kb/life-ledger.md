# The life ledger: everything an adult keeps track of

[← Index](README.md)

**Brief:** HELD "keeps track of as many things as a regular person does".

The **ledger** is HELD's structured record of the user's obligations. It's the source of truth: the AI reads from it and never makes up dates or amounts (see [architecture.md](architecture.md)).

## Priority tiers (proposed)

Each item gets a tier. HELD suggests one; the user decides.

| Tier | Meaning | What happens in a Dark State |
|---|---|---|
| **Floor** | Must happen even on the worst day. Letting it slip causes harm or serious cost. These are the **critical tasks** HELD watches in a Dark State. | Always kept: done directly, given to a helper, or a single one-tap prompt |
| **Keep** | Matters within days. Letting it slip causes fees or friction. | Handled under the plan, drafted, or moved |
| **Later** | Can wait a week or more without real harm | Parked quietly |
| **Drop** | Can be cancelled or declined | Declined with a polite pre-approved message, if the plan allows |

The **permission levels** (Remind, Draft, Do, Hire, Never) are defined in [handoff.md](handoff.md).

**Agents (decision 6):** "Most HELD does" below is only possible once that area's agent has been switched on with one click. Until then, HELD only reminds. The ledger is kept on the phone first, with an encrypted sync (decision 19).

**What "pays" means below:** HELD pays directly where it can. Otherwise, it hires a helper to pay in fiat, funded from the user's wallet through escrow. See [marketplace.md](marketplace.md).

## Areas of life

"Typical tier" is only a starting suggestion. "Most HELD does" means the furthest it can go, and only if the user's plan allows it.

### 1. Body basics
| Item | Typical tier | Most HELD does |
|---|---|---|
| Medication: doses and times | Floor | Reminds, with a one-tap "taken" |
| Meals and water | Floor | Reminds; suggests no-cook options; reorders the saved food list |
| Sleep | Keep | Wind-down reminder (opt-in); no sleep scoring |
| Hygiene | Later | Gentle prompt (opt-in); easy to switch off |
| Movement and daylight | Later | Optional prompt |

### 2. Health admin
| Item | Typical tier | Most HELD does |
|---|---|---|
| Prescription refills | Floor | Reminds ahead of time; requests the refill under the plan |
| Appointments (therapy, GP, psychiatrist, dentist) | Keep | Reminds; reschedules using templates under the plan |
| Test results and follow-ups | Keep | Reminds |
| Insurance claims, health cards | Keep | Drafts |

HELD **never** changes, starts or stops medication, and never gives medical advice. See [safety.md](safety.md).

### 3. Money
| Item | Typical tier | Most HELD does |
|---|---|---|
| Rent or mortgage | Floor | Pays a known payee a known amount, within the cap |
| Utilities, phone, internet | Floor or Keep | Pays within the cap |
| Minimum payments on cards and loans | Keep | Pays within the cap |
| Subscriptions and renewals | Later | Flags them; cancels only after the user approves |
| Income and benefits: did the money arrive? | Keep | Checks and gently flags a problem |
| Taxes and filings | Keep | Reminds well ahead; drafts |
| Unusual transactions or fraud alerts | Keep | Flags calmly; **never** moves money in response |
| Spending limits during low periods (opt-in, user-set) | — | Holds non-essential purchases for the user to review later |

Any bill that doesn't match its usual pattern (a new payee, new account details, or an amount far above normal) is drafted for approval, never paid automatically. See [handoff.md](handoff.md).

### 4. Home
| Item | Typical tier | Most HELD does |
|---|---|---|
| Groceries and household basics | Floor | Reorders the saved list within the cap |
| Bin and recycling days | Keep | Reminds |
| Repairs, landlord requests | Keep | Drafts the message |
| Return windows for purchases | Later | Reminds before the window closes |
| Cleaning, laundry, dishes | Later | Tiny-step prompts (opt-in) |
| Plants | Later | Reminds |

### 5. Work or study
| Item | Typical tier | Most HELD does |
|---|---|---|
| Calling in sick, out-of-office replies | Keep | Sends the approved template to approved people |
| Deadlines and meetings | Keep | Reminds; drafts "can we move this?" messages |
| Timesheets, expenses, leave balance | Keep | Reminds |
| Coursework deadlines and extensions | Keep | Drafts extension requests |

### 6. People
| Item | Typical tier | Most HELD does |
|---|---|---|
| Messages waiting for a reply | Later or Keep | Summarises them; sends approved holding replies to approved people |
| Plans to keep or cancel | Keep | Sends an approved cancel or reschedule message |
| Birthdays and anniversaries | Later | Reminds ahead; orders a card or gift after approval |
| Trusted contacts | — | Covered by the handoff plan in [handoff.md](handoff.md) |
| People not to contact | — | Never contacts them; can hold their messages back until the user is ready (opt-in) |

### 7. Dependents
| Item | Typical tier | Most HELD does |
|---|---|---|
| Pets: food, medication, walks, vet | Floor | Reorders food; reminds; messages the pet-sitter under the plan |
| Children: forms, pickups, lunches, appointments | Floor or Keep | Reminds and drafts; contacts the school only with approved templates; **never** makes decisions about the child |
| Someone the user cares for | Keep | Reminds; messages a backup carer under the plan |

### 8. Paperwork and legal
| Item | Typical tier | Most HELD does |
|---|---|---|
| ID, passport, licence, visa renewals | Keep | Reminds months ahead |
| Insurance renewals | Keep | Reminds; compares (opt-in) |
| Benefits, government forms, official letters | Keep | Reads, summarises and drafts; **never** signs or submits declarations |
| Court dates and legal obligations | Floor | Reminds early and often (the only exception to "never nag", and only if the user agrees) |
| Leases, contracts, warranties | Later | Tracks key dates |
| Voter registration, jury service | Keep | Reminds |

### 9. Transport
| Item | Typical tier | Most HELD does |
|---|---|---|
| Vehicle service, registration, insurance, road tax | Keep | Reminds; drafts bookings |
| Travel passes, parking permits | Later | Reminds |

### 10. Digital life and mail
| Item | Typical tier | Most HELD does |
|---|---|---|
| Email inbox | Keep | Sorts into "needs you", "handled" and "can wait"; warns about phishing |
| Paper post (photographed) | Keep | Summarises and judges urgency; adds deadlines to the ledger |
| Phone and device bills, storage, updates | Later | Reminds |
| Account security (two-factor backups, password manager) | Later | Reminds once, on a Normal day |
| Parcels, pickups, errands | Later | Reminds |

### 11. The user's own recovery supports
HELD **surfaces** these. It never prescribes them.

| Item | Most HELD does |
|---|---|
| Therapy sessions | Reminds; if the user asks, also reminds them of between-session tasks their therapist set |
| Their safety plan and crisis contacts | Always one tap away, in every state. See [safety.md](safety.md). |
| Comfort tools they chose (a playlist, a note to self, a grounding exercise from their therapist) | Shows them when the user asks, or as the plan says |
| A "done" list (opt-in) | A quiet record of what was handled, to push back against "I never get anything done" |

## Getting help from helpers

**Decided (19, 23):** in a Dark State, critical tasks that need a person go to the HELD marketplace. Helpers bid, and HELD takes a flat commission from the helper's payout. Users pay HELD nothing.

| First task types (decision 27) | Ledger items they cover |
|---|---|
| Paying a bill in fiat | Phone, electricity, internet, rent top-ups |
| Grocery and pharmacy runs | Groceries and household basics, pet food, prescription pickup |
| Simple errands | Parcels, returns, dropping off forms |

Helpers see only what the task needs. Funds wait in escrow until HELD has checked the work and the cool-off has passed. The full flow is in [marketplace.md](marketplace.md).

## Getting things into the ledger (proposed)

- **Gradually.** Start with floor items only and add more over weeks. Never a 40-question intake.
- **Connected sources (decision 19):** SMS, email and calls. New bills, due dates, appointments and missed calls from billers or clinics become ledger items automatically. Payment confirmations mark them done. Extraction happens on the phone. See [architecture.md](architecture.md).
- **Other ways in:** tell HELD, photograph a letter or label, connect a calendar, or import from another to-do app.
- **Prompted by life situation, one question at a time:** "Do you have pets?" … "Who do you pay rent to?"
- **Normal days only** for the heavier setup. In a Dark State, HELD only adds items that arrive by themselves, such as a new bill by SMS.

## Fields for each item (proposed)

| Field | Example |
|---|---|
| area | Money |
| title | Electricity |
| schedule | Monthly; due the 5th |
| tier | Floor |
| permission | Do, within limits |
| limits | Payee "City Power"; at most 120% of the 6-month average; at most 1 payment a month |
| people | — |
| source | Forwarded email, 2026-11-02 |
| consequence if it slips | Late fee after 7 days; disconnection notice after 30 |
| notes | User's words: "Never let this lapse, it happened before" |

Related: [handoff.md](handoff.md) · [architecture.md](architecture.md)

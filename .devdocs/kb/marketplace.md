# Marketplace: helpers, bids and escrow

[← Index](README.md)

During a Dark State, some critical tasks need a person: paying a phone bill in cash or by card, picking up a prescription, buying groceries. HELD posts these to its marketplace, **helpers** bid, and the user's money waits in **escrow** until the job is confirmed.

**Decisions that shape this page:**
- the core loop (19)
- the helper reports completion (20)
- escrow is a smart contract HELD doesn't own, but HELD can nudge settlement after a long cool-off (21)
- the agent may swap tokens to fund a task (22)
- HELD takes a flat commission, and helpers' fees are set by bidding (23)

## How a task flows

```
 critical task slipping (Dark State)
        │
        ▼
 1. Post task ──► 2. Helpers bid ──► 3. Agent picks or raises its offer
                                              │
                                              ▼
 4. Fund escrow from the user's wallet (swap only what's needed)
        │
        ▼
 5. Helper does the task ──► 6. Helper reports done ──► 7. HELD checks independently
                                                              │
                                                              ▼
 8. HELD proposes release (or refund) ──► long cool-off ──► 9. Contract settles
                                     (user or helper can object)
```

### 1. Posting a task

HELD posts only what the helper needs to know:

- **What:** "Pay $64.20 to [telco], account reference ####"
- **By when:** the deadline, worked out from how urgent and how serious the task is
- **Where:** a suburb only, for in-person tasks. The full address goes only to the chosen helper, and only if the task needs it.
- **The most HELD will pay as a fee,** taken from the plan's caps

Helpers never see the user's name (where avoidable), their health, the ledger or the plan.

### 2–3. Bids and choosing one

- Helpers bid a **fee** and a **time to finish**.
- The agent weighs **cost, feasibility (the helper's record and timing against the deadline), how serious the task is, and how urgent it is.**
- If nobody bids, or the bids don't fit, the agent can **raise its offer** as the deadline gets closer, never above the plan's caps.
- **HELD's commission is flat per task** (decision 23), so which bid wins doesn't change what HELD earns. The agent chooses purely for the user.

### 4. Funding escrow

- The agent moves **the task amount plus the winning fee** from the user's smart wallet into the escrow contract, using its scoped key. See [architecture.md](architecture.md).
- **Stablecoins first.** If the wallet only has volatile tokens, it swaps **just the amount needed** at that moment, within the caps (decision 22).
- Each swap or payment is recorded for the user's tax records. In Australia, disposing of crypto can be a taxable event.

### 5–7. Doing the task and checking it

- **The helper does the task** (for example, pays the bill in Australian dollars), then **reports it done** with proof such as a receipt or reference number (decision 20).
- **HELD checks independently** before proposing release. In order of strength:
  1. a confirmation from the biller arriving in the user's **SMS or email**, such as "Payment received, thank you"
  2. the biller's account status, if it's connected
  3. the helper's receipt, which is checked for consistency but **never enough on its own**
  4. the user's own confirmation, when they're back

### 8–9. Settlement: nudges and cool-off

**Decided (21):** escrow is a smart contract that HELD doesn't own. HELD can nudge settlement in either direction, but only after a long cool-off.

| Rule | Detail |
|---|---|
| **Where funds can go** | Only to the **helper** (release, less HELD's flat commission) or back to the **user** (refund). The contract has no other way out, so HELD can never take the funds. |
| **HELD's role** | HELD **proposes** a release (once the work is verified) or a refund (deadline missed, helper cancelled, or verification failed) |
| **Cool-off** | A proposal only takes effect after a long cool-off. **Decided (25):** 72 hours when HELD verified the work independently, and 7 days when it didn't. Refunds after a missed deadline also wait 72 hours. |
| **Objections** | The user or the helper can object during the cool-off, which freezes the funds. **Decided (26):** HELD reviews the evidence and makes a new proposal with a fresh cool-off. If it's still disputed, an independent arbitrator decides. |
| **Visibility** | The user sees each settlement in progress under "Settling" on the re-entry screen, with a **Something's wrong** button |

The long cool-off protects the user, but helpers wait days to be paid back for money they've already spent. Helpers will build that delay into their bids.

## Helpers

- **Who:** individuals or businesses who sign up to do tasks. They make money from the fees they bid.
- **Checks (decided, 28):** an identity check for every helper; police checks for in-person tasks; limits per helper per day while they're new.
- **Paid in:** whatever the escrow holds (stablecoins). They pay fiat bills with their own money and are reimbursed when escrow releases.
- **Rated** on finishing on time and on whether their work is verified. One serious report pauses a helper while it's reviewed.
- **Branding:** helpers know their customers use HELD. HELD is marketed as life admin, not as a mental-health product, so that reveals little. Keep helper-facing language the same.

## Commission

**Decided (23):** a flat commission per task, taken from the helper's payout when escrow releases. Helpers' fees are set by bidding.

**Proposed guardrails:**
- Agents hire only for tasks the plan allows.
- The commission is shown to helpers and users.
- Fee caps come from the user's plan.
- There are no targets for the number of tasks per user (see [vision.md](vision.md)).

## Risks to manage

| Risk | Mitigation |
|---|---|
| A helper claims the work was done when it wasn't | Independent checks first, the long cool-off, user objections, helper ratings, limits for new helpers |
| A user objects falsely to avoid paying | The biller's confirmation is strong evidence in a dispute; there's a dispute process (decision 26) |
| Money laundering: paying strangers' bills in fiat in exchange for crypto | Identity checks on helpers and users, limits per task and per helper, transaction monitoring, AUSTRAC obligations (see [privacy-and-compliance.md](privacy-and-compliance.md)) |
| Price swings between funding and settlement | Escrow holds stablecoins only |
| Agent or server compromise | The wallet's own limits allow only escrow funding and approved swaps; the escrow contract can only pay the helper or refund the user |
| Collusion: someone with access to the phone and a helper | Settings changes have a cooling-off delay; independent checks; the long cool-off; the user sees "Settling" when they're back |

Related: [handoff.md](handoff.md) · [architecture.md](architecture.md) · [safety.md](safety.md)

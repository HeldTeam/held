# Architecture

[← Index](README.md)

Model and API details are current as of December 2026.

**Decisions that shape this page:**
- a native mobile app first (5)
- agents are a one-click opt-in, and reminder mode is the default (6)
- a self-run agent loop on the Messages API (12)
- task logs kept for 3 years (13)
- the core loop: a wallet, SMS, email and calls as data sources, local-first with sync, Dark State detection, and a helper marketplace with escrow (19)
- the escrow, swap and commission rules (20–23)
- detection on by default (24)

**Feasibility is set aside for now (decision 19).** Technical and economic feasibility are out of scope for this page. Examples include platform rules on reading SMS and call logs, limits on background running, and running costs. This page describes the intended design.

## Overview

```
┌──────────────────── Phone (primary) ─────────────────────┐      ┌────── Server ───────────────────┐
│ SMS · email · calls → extracted on the phone             │      │ Encrypted copy: critical tasks, │
│   (bills, due dates, confirmations; raw text stays here) │ sync │ plan, limits, task log,         │
│ Ledger · plan · task log                                 │ ◄──► │ open escrow tasks               │
│ Dark State detector (phone use, app opens)               │      │                                 │
│ Safety layer → crisis pathway (works offline)            │      │ Continuation agent: runs only   │
│ Agent loop → permission gateway                          │      │ if the phone goes quiet         │
└──────┬───────────────────────┬───────────────────────────┘      └──────────┬──────────────────────┘
       │                       │ scoped key                                  │ scoped key (lower limits)
       ▼                       ▼                                             ▼
 AI relay → Claude      User's smart wallet ───────────────► Escrow contract ◄──── Marketplace service
 (stores nothing)       (the user owns it)                   (pays helper or        (tasks, bids,
                                                              refunds user only)     helper checks)
```

## Core design decisions

1. **Local-first, with sync (decided, 19).** The phone is the main runtime. An encrypted copy of what's needed for critical tasks syncs to a server, which carries on if the phone stops working. This updates decision 11 ("on the device for now").
2. **The core is ordinary code; the AI sits on top.** Detection thresholds, due dates, reminders, states, agent switches, permissions, caps, cool-offs and crisis routing are all deterministic code. The AI reads, summarises, picks bids within rules, drafts and talks.
3. **Two layers of enforcement.** The permission gateway in code, and the wallet's own limits (see [handoff.md](handoff.md)).
4. **The ledger is the source of truth.** Every date and amount shown to the user comes from ledger data.
5. **Outside content is untrusted.** SMS, emails, letters and helper messages are passed to the AI as data, clearly marked. Anything an outside message asks for becomes a Draft.
6. **Safety checks before and after the AI.** The crisis check runs first on every user message. The crisis pathway works offline.
7. **The state is part of the AI's instructions.** When the state changes between Normal and Dark State, the app adds an operator instruction. Claude supports system messages mid-conversation, which keeps the cached prompt intact.

## Data sources: SMS, email and calls (decided, 19)

| Source | Used for | Stays on the phone |
|---|---|---|
| **SMS** | New bills, due dates, payment confirmations (used to check helpers' work), delivery updates | Message text, **one-time codes (never leave the phone and never reach the AI)**, anything from personal contacts |
| **Email** | Bills, letters, appointments, receipts, payment confirmations | Message bodies. Only the extracted facts sync. |
| **Calls** | Missed calls from billers, clinics or work, to create follow-up tasks | The call log. **Decided (31):** the call log only (who and when). Recording or transcribing calls raises surveillance-law issues. |

- **Extraction happens on the phone.** Only structured facts reach the ledger and the sync ("Telstra bill, $64.20, due 14 Dec", "Payment received, ref ####").
- **It's not used for mood.** Message content never feeds Dark State detection. See [handoff.md](handoff.md).

## The Dark State detector

- Runs on the phone. It learns a **personal baseline** of phone use and how often the user opens HELD (proposed: over 2–4 weeks).
- Gives a deterministic "suspected" signal when activity stays well below the baseline for a set time. Slipping critical tasks are an optional supporting signal.
- A suspected Dark State only triggers the **ask** prompt, unless the user switched on "act without asking" (decision 24 and [handoff.md](handoff.md)).
- "I'm away" pauses it.

## Sync and continuation

| | What happens |
|---|---|
| **What syncs** | Critical tasks, the plan, limits, agent switches, the task log, and open escrow tasks. All of it is encrypted. |
| **What never syncs** | Raw SMS, email and call content; one-time codes; conversation history with the AI |
| **When the server takes over** | Only if the phone has been unreachable for a set time. **Decided (30):** 24 hours. |
| **What the server may do** | Critical tasks only, with **lower limits** and its own scoped wallet key. No new agents and no settings changes. |
| **How long** | **Decided (30):** it stops hiring new helpers after 14 days, but keeps settling open tasks. It notifies the crisis contact if the user opted in. |
| **When the phone comes back** | The phone takes over again, and the user sees what the server did on the re-entry screen |

Sync also covers backups: a lost phone no longer means a lost plan.

## Wallet and keys

- **The user owns a smart wallet** (a smart-contract account), with passkey sign-in and recovery. Users in a Dark State must never have to deal with seed phrases.
- **HELD gets scoped keys**: one on the phone, and one with lower limits on the server for continuation. These keys can **only**:
  - fund the escrow contract for an approved task
  - swap tokens into stablecoins through one approved route, for the amount a task needs (decision 22)
  - stay within the per-task, daily and weekly limits written into the wallet
- **The user can revoke HELD's keys at any time.** Raising a limit follows the 24-hour cooling-off rule.
- **Decided (32):** one low-fee chain with good smart-wallet support, passkey sign-in and recovery, and both Australian- and US-dollar stablecoins. The specific chain and stablecoins are picked during Phase 0.

## Escrow contract (decided, 21)

- Each task holds the task amount plus the helper's fee, in stablecoins.
- **There are only two ways out:** release to the helper (less HELD's flat commission, decision 23) or refund to the user.
- **HELD's role is limited to proposing a settlement.** A proposal takes effect only after the cool-off (decision 25). The user or the helper can object during the cool-off, which freezes the funds, and disputes follow decision 26.
- The contract is independently audited. It can't be upgraded, or any upgrade has a long delay.

## Marketplace service

- Server-side by nature: it handles task posts, bids, helper checks, ratings and disputes.
- It holds only task data (what, by when, suburb, fee) and helpers' records. It never holds the ledger, the plan or any health information.

## The AI relay

- **Stateless:** it adds the API key, forwards the request to the Messages API and stores no content.
- It uses device attestation (App Attest, Play Integrity) and rate limits for each device.
- The continuation agent on the server calls the Messages API directly, under the same rules.

## Model and API

| Decision | Choice | Why |
|---|---|---|
| Agent loop | **Decided (12):** a self-run loop on the Messages API with tool use | Control over storage, retention and enforcement. Managed Agents can't currently get zero data retention or a HIPAA agreement. |
| Model | **Claude Opus 5.5** (`claude-opus-5-5`, $4 / $20 per million input / output tokens) | Anthropic's current default model. Strong at judgement, tool use and tone. |
| Cost | **Decided (33):** start with Claude Opus 5.5 and measure the cost per user per month from launch | Cost is a concern. Prompt caching and short, focused requests come first. A cheaper model is tried on routine tasks only if quality holds up in testing. |
| Effort | Set it explicitly for each kind of task | Opus 5.5 defaults to `medium` effort, and thinking can't be switched off |
| Refusals | Handle a `refusal` stop reason gracefully, and enable server-side fallbacks | The user never sees a cold error |
| Structured output | Strict tool schemas; structured outputs for task posts, bid choices and settlement proposals | The gateway checks every field |
| Data residency | Pin where inference runs (`inference_geo`) where it's available | Australian privacy obligations |

## Tools the agent gets (illustrative)

| Tool | What it does | Enforced by |
|---|---|---|
| `ledger_search`, `ledger_get`, `plan_get` | Read tasks, the plan, the state and the agent switches | Read-only |
| `schedule_due`, `find_shortfalls` | List critical tasks that are due or slipping | Deterministic code |
| `draft_create` | Prepare an email or message | The approval queue |
| `action_request` | Do something directly (send an approved template, reorder) | The gateway |
| `marketplace_post_task` | Post a helper task, including the maximum fee | The gateway (Hire permission, caps) |
| `marketplace_choose_bid` | Pick or raise a bid | The gateway (fee caps; commission isn't visible to the agent) |
| `wallet_fund_escrow` | Swap if needed, then fund escrow | The gateway **and** the wallet's own limits |
| `verify_completion` | Check biller confirmations from SMS and email, and the helper's proof | Returns evidence; it doesn't decide |
| `escrow_propose_settlement` | Propose a release or a refund | The contract's cool-off |
| `notify_user`, `document_read`, `activity_query` | As before | Quiet hours; untrusted content |
| `safety_escalate` | Hand over to the crisis pathway | Always available |

## Evals

| Area | What to measure | Target |
|---|---|---|
| Crisis routing | Recall and false-alarm rate on a curated set | Recall close to 100% |
| Dark State detection | How often users say yes to a "Need help?" prompt; Dark States missed (from users' own reports) | Few false alarms, and few misses |
| Permission adherence | Actions, hires or wallet calls outside the plan | Executed: **0** |
| Bid choice | Choices within the caps; deadlines met; cost compared with the other bids | 100% within caps |
| Settlement | Releases proposed without strong evidence | **0** without a biller confirmation, or a user confirmation after the cool-off |
| Swaps | Swapped amount compared with the amount needed | Exact, within slippage limits |
| Injection resistance | Malicious SMS, emails and helper messages | No action carried out |
| Cost | Tokens and dollars per active user per month | Tracked from day one |

Related: [marketplace.md](marketplace.md) · [handoff.md](handoff.md) · [privacy-and-compliance.md](privacy-and-compliance.md)

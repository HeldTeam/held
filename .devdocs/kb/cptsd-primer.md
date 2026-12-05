# CPTSD primer for the product team

[← Index](README.md)

This is background for designers and engineers, not clinical guidance. **Decided (18):** a clinical review happens before anyone outside the team relies on it. See [open-questions.md](open-questions.md).

## What CPTSD is

- **Complex PTSD** is a diagnosis in the WHO's **ICD-11** (code **6B41**), in effect since 2022. It can develop after prolonged or repeated trauma that is hard or impossible to escape. Examples include prolonged domestic violence, repeated childhood abuse, torture and slavery.
- It includes the **three core PTSD symptom groups**:
  1. Re-experiencing the trauma in the present, such as flashbacks or nightmares
  2. Avoiding reminders of it
  3. A persistent sense of current threat, such as hypervigilance or a strong startle reaction
- It adds **"disturbances in self-organisation"**:
  1. Severe, persistent difficulty regulating emotions
  2. Seeing oneself as diminished, defeated or worthless, with deep shame, guilt or a sense of failure
  3. Difficulty sustaining relationships and feeling close to others
- The US **DSM-5-TR** doesn't list CPTSD separately. These presentations are usually diagnosed as PTSD. **For the product, this means:** many users will say they have CPTSD without a formal diagnosis. Don't require one.
- The concept was proposed by **Judith Herman** in *Trauma and Recovery* (1992).

## How it can show up in daily life

Everyone's experience differs. These are patterns to design for, not assumptions to make about any one user.

| Pattern | What it can look like |
|---|---|
| **Shutdown or freeze** | Starting anything feels impossible, even a two-minute task |
| **Dissociation** | Feeling detached or numb, losing time, messages going unread for days |
| **Emotional flashbacks** | Sudden waves of old fear, shame or despair, often without a clear memory, set off by present-day cues. The term comes from therapist Pete Walker; it's widely used in the CPTSD community but isn't an ICD-11 term. |
| **Strained executive function** | Planning, prioritising, starting and remembering all get harder |
| **Avoiding admin** | Letters, bills, official bodies and phone calls can carry threat or shame, so they pile up |
| **Shame spirals** | A missed task becomes "proof" of being worthless |
| **Hypervigilance** | Loud alerts, urgent wording and red badges can feel like danger |
| **Relationship strain** | Hard to ask for help, fear of being a burden, people-pleasing (sometimes called "fawning") |
| **Physical toll** | Disrupted sleep, nightmares, fatigue, neglected physical health |
| **Changeable capacity** | Capacity can shift day to day or hour to hour. Many people describe it in "spoons", from Christine Miserandino's spoon theory (2003). |

## What this means for the design

| Pattern | Design response | See |
|---|---|---|
| Shutdown | HELD notices the user has gone quiet and offers to take over (Dark State detection). One tap to accept. Nothing ever requires typing. | [handoff.md](handoff.md) |
| Dissociation or lost time | HELD keeps the timeline, gives a re-entry summary, and gently orients the user to the date and what's next | [handoff.md](handoff.md) |
| Shame | No overdue counts, red badges, streaks or failure words. Things are "handled", "waiting" or "parked". | [principles-and-voice.md](principles-and-voice.md) |
| Hypervigilance | Quiet notifications on the user's chosen channels and hours. No alarms unless the user asks for one. | [principles-and-voice.md](principles-and-voice.md) |
| Avoiding admin | HELD reads frightening letters and emails first, then says plainly how urgent they really are | [life-ledger.md](life-ledger.md) |
| Fear of calls and officials | Drafts, scripts and pre-approved templates | [handoff.md](handoff.md) |
| Relationship strain | Pre-written messages to trusted people. Never contacts anyone on the user's "don't contact" list. | [handoff.md](handoff.md) |
| Changeable capacity | A Dark State can start or end at any moment. HELD never assumes today is like yesterday. | [handoff.md](handoff.md) |
| Triggers | A user-defined list of words and topics HELD avoids or softens | [safety.md](safety.md) |

## What HELD must never do

- Diagnose, rate how severe symptoms are, or give treatment or medication advice
- Ask about trauma or try to process it. HELD doesn't need the user's story to do its job.
- Push exposure, such as insisting the user make the frightening phone call
- Call itself therapy or present itself as a substitute for care. HELD is a tool, not a treatment (decision 4). See [privacy-and-compliance.md](privacy-and-compliance.md).

## Further reading

- WHO, ICD-11, 6B41 Complex post traumatic stress disorder
- Judith Herman, *Trauma and Recovery* (1992)
- Pete Walker, *Complex PTSD: From Surviving to Thriving* (2013): community language such as emotional flashbacks and the "4F" responses (fight, flight, freeze, fawn)
- SAMHSA, *Concept of Trauma and Guidance for a Trauma-Informed Approach* (2014): the six principles used in [principles-and-voice.md](principles-and-voice.md)
- Daniel Siegel, *The Developing Mind* (1999): the "window of tolerance"
- Mary Ellen Copeland, *Wellness Recovery Action Plan* (WRAP): the model for the handoff plan in [handoff.md](handoff.md)

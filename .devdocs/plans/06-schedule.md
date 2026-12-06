# Schedule

[← Plan index](README.md)

## The clock

**Submissions close today, Sunday 6 December, at 22:30 IST** (17:00 UTC, 12:00 pm EST). Late entries are not accepted. The "3 to 10 December" dates cover judging and the closing ceremony.

| Phase | Length | If the build starts at 12:00 IST |
|---|---|---|
| Prerequisites and interface freeze | 20 min | 11:40 – 12:00 |
| Build | 4 h | 12:00 – 16:00 |
| Video: record, narrate, edit | 1 h 15 min | 16:00 – 17:15 |
| Submission: forms, write-ups, final checks | 45 min | 17:15 – 18:00 |
| Slack | 4 h 30 min | 18:00 – 22:30 |

**Our own deadline is 21:00 IST.** Nothing is submitted in the last 90 minutes.

If we are a finalist, live judging is Monday 7 December at 22:30 IST: four minutes of demo and three of questions.

## How the build is staffed

No work goes to Sol or GLM. The main Claude session builds the iOS app and the live board, because UI stays with it, and integrates everything. The other four lanes run at the same time as separate fast-mode Claude agents, each with a written brief and the frozen interfaces in `shared/`. The lanes write code. The main session makes every commit, so the history stays small, steady and readable.

## Before the build (20 minutes)

| Who | What |
|---|---|
| Founder | Send the Anthropic key, name the Cloudflare account, say "commit and push as you go" |
| Main session | Generate the test mnemonic and print the deployer address |
| Founder | Fund the deployer address with Sepolia ETH. This has a waiting time, so it goes first. |
| Founder | Open the Hacker Dashboard: confirm the track, start the draft, send ETHGlobal the note about the 2 December research notes |
| Main session | Write `shared/`: the two contract interfaces, the API, the approval message layout, the name and record scheme. Scaffold the five folders. First commits. |

## The four hours

| Elapsed | Contracts | Names | Governance | Backend | App (main session) |
|---|---|---|---|---|---|
| 0:00 – 0:30 | Escrow and its tests | Wrap, swap, approve; deploy the resolver; commit the name | Read the docs and the two example repositories; create the governed account | Worker scaffold; `Runtime` with storage, onboarding and the alarm loop | XcodeGen project; Home, Plan, Wallet with fixed data |
| 0:30 – 1:00 | Vault: caps, tiers, P-256 check | Register; write the records for the agent and three helpers | Register `fundTask` and create the agent role, against a stub target | Feed over WebSocket; `Market`; three helper agents | The ask; Activity fed by a recorded event stream |
| 1:00 – 1:30 | Vault: shortfall swap and name resolution, on a Sepolia fork | Reader module for the Worker; signature check against a name | A signed request through the account to the stub | Inbox with signed submissions; bid window; task state machine | Welcome back; demo controls; the detector and the notification |
| 1:30 – 2:00 | Deploy both contracts and both vaults; fund; verify | Hand over to Backend. Then the record writer key. | Point the vaults at the account; the allowed transaction | Chain client: quote, fund, propose, settle. Claude calls. | Approval key, gateway check, signing |
| **2:00** | **Checkpoint A** | | | | |
| 2:00 – 2:45 | Help integration; the user's own actions (pause, object) | Track record write-back | The rejected transaction; the pending time-lock | Carrying on alone; **Run a demo task**; end to end with no phone | Live board page; connect the app to the real runtime |
| 2:45 – 3:15 | **Integration: one task end to end from the phone, on Sepolia** | | | | |
| **3:00** | **Checkpoint B** | | | | |
| 3:15 – 3:40 | Priority 1 items that are close. README: addresses, transactions, architecture, security note, AI attribution. `FEEDBACK.md`. | | | | |
| 3:40 – 4:00 | Two full rehearsals of the video script. Freeze. Tag the commit. | | | | |

## Checkpoints

**Checkpoint A, at 2:00.** Each line has a yes-or-no test and a fallback.

| Test | If no |
|---|---|
| Do the helper names resolve from the Worker? | Everyone helps. ENS is the largest prize and nothing replaces it. If wildcard records are the problem, register each helper as its own `.eth` name: three more 60-second commits. |
| Are the escrow and both vaults deployed and funded? | The App lane keeps using recorded events. Integration slips to 3:00 and every priority 1 item is cut. |
| Has one allowed transaction gone through the governed account? | Carry on until 3:00, but the vaults stay on the server key so nothing else waits on it. |
| Does a fork test show the swap and the escrow opening in one call? | Fix it before anything else. It is the centre of the demo. |

**Checkpoint B, at 3:00.**

| Test | If no |
|---|---|
| Are both the allowed and the rejected Bloxchain transactions on the explorer? | **Change the third prize entry to Tachi.** Deploy the escrow to Tachi's Bitcoin Signet, run one task through it with scripts, add the README section and security note Tachi asks for. About an hour, taken from the slack. The founder decides. |
| Has a task run end to end from the phone with a phone approval? | Record the phone run on the server caps, with the phone as the screen. Say so in the README. Fix it in the slack if time allows. |
| Has a task run end to end with no phone? | This must be yes. It is the live demo link and the runtime's whole point. |

## Time-boxes inside the lanes

| Item | Box | Fallback |
|---|---|---|
| Resolving the helper's name on-chain inside the vault | 15 min | The runtime resolves it and passes the address; the vault records the name |
| `@bloxchain/sdk` running inside the Worker | 20 min | Call the account's contract directly with viem, using the ABIs from `@bloxchain/contracts` |
| Secure Enclave keys in the Simulator | 10 min | A software P-256 key from CryptoKit kept in the Keychain. Same signature format. |
| The `payment-preference` data record | 15 min | Write it; read it if viem makes that easy; otherwise show it on the live board only |

## Commits

- A commit at every "done when" in [04-deployment.md](04-deployment.md), and at least every 20 minutes per lane.
- Each commit covers one directory and says what now works.
- Push after every commit. The repository is `HeldTeam/held` and must be public before submission.
- No secrets. `.env`, the mnemonic and the API key never enter the repository.
- Friction with a partner's tools goes straight into `FEEDBACK.md` as it happens: the Bloxchain and Uniswap prizes both require that file, and real notes are better than notes written afterwards.

## Video

| Rule | What we do |
|---|---|
| Two to four minutes, or the upload is rejected | Aim for 3:20 to 3:40 |
| 720p or better | Record and export at 1080p |
| No filmed phones | Record the Simulator window and the browser with the Mac's screen recorder |
| A person speaks. No synthetic voice, no music with captions. | A team member narrates live or over the cut |
| Not sped up. Waiting may be cut. | Cut the cool-off. Put "2 minutes later" on screen. |
| Bloxchain: an allowed and a rejected action, enforced on-chain | The 2:30 shot in the script |

The script is the table in [02-build-scope.md](02-build-scope.md). Record the phone run and the board-and-explorer shots as separate takes, then cut them together. Open with the person and the moment, and name the prior art in one line.

## Submission pack

Prepared in the last build hour, so the submission itself is copying and pasting.

- [ ] Project name, one-line description, long description, "how it's made"
- [ ] Submission option: **Finalist and Partner Prizes**
- [ ] Partner prizes: **ENS, ParticleCS, Uniswap Foundation**, each with its integration write-up and feedback
- [ ] Public repository link
- [ ] Live demo link: the live board, checked in a private window
- [ ] Video file
- [ ] README: setup, architecture, addresses, explorer links (swap, funding, allowed, rejected, settlement), the names, what is a stand-in, security note
- [ ] README: where Uniswap is called, by file and line
- [ ] `FEEDBACK.md` at the root, with a Bloxchain section and a Uniswap section
- [ ] Bloxchain form (https://forms.gle/DKkTisEkeEeh7nay7) with the repository and `FEEDBACK.md` links, and the line "Bloxchain Builder Feedback Form completed" in the write-up
- [ ] Uniswap form (https://developers.uniswap.org/hackathon-feedback) with the `FEEDBACK.md` link
- [ ] Pre-existing work stated in the submission, matching the README
- [ ] AI attribution by directory and file

## Main risks

| Risk | Likelihood | What we do |
|---|---|---|
| Bloxchain takes longer than its lane | High. The research estimate for a first integration was four to eight hours for a larger scope than ours. | It has its own lane, the demo never waits on it, and Tachi is the replacement entry at checkpoint B |
| ENSv2 record writing or wildcard resolution behaves differently from the docs | Medium. Documented, not yet run by us. | First thing started. Fallback is one `.eth` name per helper. |
| The vault and escrow are new code on the critical path | Medium | Tests on a Sepolia fork before any deployment |
| Five lanes drift apart | Medium | `shared/` is frozen first. Integration has its own half hour. |
| Sepolia ETH arrives late | Medium | Asked for first. Fork tests and all non-chain work continue meanwhile. |
| A public RPC endpoint rate-limits the Worker during the recording | Low | Three endpoints in a fallback list |
| The submission is rejected on a rule | Low, and costly | Track confirmed and disclosure sent before the build. Plans committed if the build is driven from them. Small commits. |

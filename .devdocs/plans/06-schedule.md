# Schedule

[← Plan index](README.md)

## The clock

**Submissions close today, Sunday 6 December, at 22:30 IST** (17:00 UTC, 12:00 pm EST). Late entries are not accepted. The "3 to 10 December" dates cover judging and the closing ceremony.

| Phase | Length | If the build starts at 12:30 IST |
|---|---|---|
| Prerequisites and interface freeze | 20 min | 12:10 – 12:30 |
| Build | 4 h | 12:30 – 16:30 |
| Video: record, narrate, edit | 1 h 15 min | 16:30 – 17:45 |
| Submission: forms, write-ups, final checks | 45 min | 17:45 – 18:30 |
| Slack | 4 h | 18:30 – 22:30 |

**Our own deadline is 21:00 IST.** Nothing is submitted in the last 90 minutes. The build, video and submission take six hours, so the latest start that still meets our own deadline is **15:00 IST**.

If we are a finalist, live judging is Monday 7 December at 22:30 IST: four minutes of demo and three of questions.

## How the build is staffed

No work goes to Sol or GLM. The main Claude session builds the iOS app and the live board, because UI stays with it, and integrates everything. The other four lanes run at the same time as separate fast-mode Claude agents, each with a written brief and the frozen interfaces in `shared/`. The lanes write code. The main session makes every commit, so the history stays small, steady and readable.

## Before the build (20 minutes)

| Who | What |
|---|---|
| Founder | Send the Anthropic key, name the Cloudflare account, say "commit and push as you go" |
| Main session | Generate the test mnemonic and print two addresses: the deployer and HELD's server key |
| Founder | Fund the deployer with Sepolia ETH. Get 100 test HBAR for each of the two addresses from https://portal.hedera.com/faucet (no sign-up). Both have a waiting time, so they go first. |
| Founder | Open the Hacker Dashboard: confirm the track, start the draft, send ETHGlobal the note about the 2 December research notes |
| Main session | Write `shared/`: the contract interfaces, the API, the approval message layout, the name and record scheme, the task-log entry format. Scaffold the five folders. First commits. |

## The four hours

| Elapsed | Contracts | Names | Hedera | Backend | App (main session) |
|---|---|---|---|---|---|
| 0:00 – 0:30 | Escrow and its tests | Wrap, swap, approve; deploy the resolver; commit the name | First transaction from each key. **One exact-output swap on SaucerSwap with `cast`.** In a bare Worker: create the topic, submit one message, read it back. | Worker scaffold; `Runtime` with storage, onboarding and the alarm loop | XcodeGen project; Home, Plan, Wallet with fixed data |
| 0:30 – 1:00 | Vault base: caps, tiers, P-256 check, the two hooks | Register; write the records for the agent and three helpers, with the Hedera address and preference on one | Task-log module for the runtime: queue, submit once, never retry a throw. Mirror-node reader. | Feed over WebSocket; `Market`; three helper agents | The ask; Activity fed by a recorded event stream |
| 1:00 – 1:30 | Sepolia vault: shortfall swap and name resolution, on a Sepolia fork | Reader module for the Worker; signature check against a name; payment preference and coin-type address | Hedera vault: SaucerSwap hook, tinybar, `receive()`, association. Tests with mocks. | Inbox with signed submissions; bid window; task state machine | Welcome back; demo controls; the detector and the notification |
| 1:30 – 2:00 | Deploy the Sepolia escrow and both vaults; fund; verify | Hand over to Backend. Then the record writer key. | Deploy the Hedera escrow and vaults; associate; fund; one scripted `fundTask` that swaps and opens a task. Verify on Sourcify. | Chain client with a rail parameter: quote, fund, propose, settle. Claude calls, with `funding_decide`. | Approval key, gateway check, signing |
| **2:00** | **Checkpoint A** | | | | |
| 2:00 – 2:45 | Help integration; the user's own actions (pause, object) | Track record write-back | Rail choice from the name; the hold for the phone; the forced over-limit revert. Then the ERC-8004 identity. | Carrying on alone; **Run a demo task**; end to end with no phone | Live board page with the decision log; two rails in Wallet; connect the app to the real runtime |
| 2:45 – 3:15 | **Integration: the phone bill end to end from the phone on Sepolia, then the power bill with the phone off on Hedera** | | | | |
| **3:00** | **Checkpoint B** | | | | |
| 3:15 – 3:40 | Priority 1 items that are close. README: addresses, transactions, architecture, how the agent decides, security note, AI attribution. `FEEDBACK.md`. | | | | |
| 3:40 – 4:00 | Two full rehearsals of the video script. Freeze. Tag the commit. | | | | |

The Hedera lane starts with its two least certain pieces, the swap and the log from a Worker, because both are needed even for the smallest entry. It starts its vault at 1:00, once the Contracts lane has the base.

## Checkpoints

**Checkpoint A, at 2:00.** Each line has a yes-or-no test and a fallback.

| Test | If no |
|---|---|
| Do the helper names resolve from the Worker? | Everyone helps. ENS has four places and nothing replaces it. If wildcard records are the problem, register each helper as its own `.eth` name: three more 60-second commits. |
| Are the Sepolia escrow and both vaults deployed and funded? | The App lane keeps using recorded events. Integration slips to 3:00 and every priority 1 item is cut. |
| Does a fork test show the swap and the escrow opening in one call? | Fix it before anything else. It is the centre of the demo. |
| Has a swap gone through SaucerSwap from our key, and a message reached the topic? | The swap comes first: it is the qualifying action. If only the Worker cannot write the log, use the script fallback and carry on. |
| Has a scripted `fundTask` on Hedera swapped and opened a task? | Carry on until 3:00. Nothing on Sepolia waits on it. |

**Checkpoint B, at 3:00.**

| Test | If no |
|---|---|
| Has the runtime run a task on the Hedera rail: decision, swap, escrow, log entry? | **Shrink the Hedera entry.** The agent's own key makes the exact-shortfall swap, the gateway checks the limits, the decision goes to the topic. About 30 minutes. The server-alone run in the video moves to Sepolia. |
| Has a task run end to end from the phone with a phone approval? | Record the phone run on the server caps, with the phone as the screen. Say so in the README. Fix it in the slack if time allows. |
| Has a task run end to end with no phone? | This must be yes. It is the live demo link and the runtime's whole point. |

## Time-boxes inside the lanes

| Item | Box | Fallback |
|---|---|---|
| Resolving the helper's name on-chain inside the Sepolia vault | 15 min | The runtime resolves it and passes the address; the vault records the name |
| Writing to the Consensus Service topic from the Worker | 30 min | Patch the SDK file named in its issue 4856. Then a script on the Mac that drains the runtime's queue. |
| `transferFrom` on a Hedera token from vault to escrow | 10 min | The vault sends first and `open` checks the escrow's balance |
| The Hedera vault as a whole | Until checkpoint B | The smaller entry above |
| Secure Enclave keys in the Simulator | 10 min | A software P-256 key from CryptoKit kept in the Keychain. Same signature format. |
| The `payment-preference` data record | 15 min | A text record `held.pay` with the chain id and token, read the same way |
| ERC-8004 registration | 20 min | Skip it. It is one extra point. |

## Commits

- A commit at every "done when" in [04-deployment.md](04-deployment.md), and at least every 20 minutes per lane.
- Each commit covers one directory and says what now works.
- Push after every commit. The repository is `HeldTeam/held` and must be public before submission.
- No secrets. `.env`, the mnemonic and the API key never enter the repository.
- Friction with Uniswap's tools goes straight into `FEEDBACK.md` as it happens. The Uniswap prize requires that file, and real notes are better than notes written afterwards.

## Video

| Rule | What we do |
|---|---|
| Two to four minutes, or the upload is rejected | Aim for 3:40 to 3:55 |
| 720p or better | Record and export at 1080p |
| No filmed phones | Record the Simulator window and the browser with the Mac's screen recorder |
| A person speaks. No synthetic voice, no music with captions. | A team member narrates live or over the cut |
| Not sped up. Waiting may be cut. | Cut the cool-off. Put "2 minutes later" on screen. |
| Hedera: five minutes or less, "showing the agent making a decision and acting on it" | The server-alone part of the script: facts, choice, reason, then the transaction on HashScan |

The script is the table in [02-build-scope.md](02-build-scope.md). It runs close to the four-minute limit, so rehearse against a timer. Record the phone run and the board-and-explorer shots as separate takes, then cut them together. Open with the person and the moment, and name the prior art in one line.

## Submission pack

Prepared in the last build hour, so the submission itself is copying and pasting.

- [ ] Project name, one-line description, long description, "how it's made"
- [ ] Submission option: **Finalist and Partner Prizes**
- [ ] Partner prizes: **ENS, Uniswap Foundation, Hedera (Smartest DeFi Agent)**, each with its integration write-up
- [ ] Public repository link
- [ ] Live demo link: the live board, checked in a private window
- [ ] Video file
- [ ] README: setup, architecture, addresses, explorer links on both chains (swap, funding, reverted attempt, settlement), the names, what is a stand-in, security note
- [ ] README: **how the agent makes its decisions**, with the task-log topic on HashScan
- [ ] README: where Uniswap is called, by file and line
- [ ] `FEEDBACK.md` at the root
- [ ] Uniswap form (https://developers.uniswap.org/hackathon-feedback) with the `FEEDBACK.md` link
- [ ] Pre-existing work stated in the submission, matching the README
- [ ] AI attribution by directory and file

## Main risks

| Risk | Likelihood | What we do |
|---|---|---|
| The Hedera rail takes longer than its lane | Medium to high. The estimate is 2 to 2.5 hours of work in a lane with three hours before checkpoint B, and no transaction was sent during research. | It has its own lane, the Sepolia demo never waits on it, its uncertain pieces go first, and a smaller entry that still qualifies is ready at checkpoint B |
| The Hedera SDK will not submit from a Worker | Medium. One same-day report says it works with a one-line shim. | First half hour. Patch, then a script. Tasks never wait on the log. |
| Hedera's prize is crowded and its examples are trading agents | High | Lead with the guardrails, the reasoned decision and the log, which are four of its six extra points. Don't present it as a trading agent. |
| ENSv2 record writing or wildcard resolution behaves differently from the docs | Medium. Documented, not yet run by us. | First thing started. Fallback is one `.eth` name per helper. |
| The vault and escrow are new code on the critical path | Medium | Tests on a Sepolia fork before any deployment |
| Five lanes drift apart | Medium | `shared/` is frozen first. Integration has its own half hour. |
| Test ETH or test HBAR arrives late | Medium | Asked for first. Fork tests and all non-chain work continue meanwhile. |
| The video runs over four minutes | Medium. Two runs on two chains is a lot to show. | Rehearse against a timer. The first thing to shorten is the Plan and Wallet shot. |
| A public RPC endpoint rate-limits the Worker during the recording | Low | Three endpoints on Sepolia and two on Hedera, in fallback lists |
| The submission is rejected on a rule | Low, and costly | Track confirmed and disclosure sent before the build. Plans committed. Small commits. |

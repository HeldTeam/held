# Submission pack

Text to paste into the ETHGlobal form, and the checks to make before pressing submit. Drafted with Claude Code from the plan and from what was built. The team should read every line before sending it: it goes out under the team's name.

## Before submitting

- [ ] The repository is pushed and public, with the full commit history
- [ ] The links below that point at `main` resolve. The work is on the branch `hackathon-plan` until it is merged or the links are changed
- [ ] The live board opens in a private browser window
- [ ] On the live board: the three helpers appear, "Check any name" works for `jo.heldapp.eth`, and **Run a demo task** starts a task that reaches escrow
- [ ] The video is between 2:00 and 4:00, 720p or better, screen-recorded, narrated by a person, not sped up. The steps and the shots are in [08-runbook.md](08-runbook.md)
- [ ] `FEEDBACK.md` is at the root of the pushed repository
- [ ] The Uniswap form is sent: https://developers.uniswap.org/hackathon-feedback (it asks for the link to `FEEDBACK.md`)
- [ ] The Anthropic API key that was pasted into the chat is replaced after judging

## The form

**Project name**

HELD

**Tagline / one line**

An AI agent that keeps the bills paid when someone with CPTSD can't, by hiring a helper inside limits they set on a good day.

**Short description**

HELD is a life-admin agent for people with complex PTSD. When its user goes quiet, it asks once, then hires a human helper to pay an essential bill. The helper is found by ENS name, paid from the user's own vault through an escrow on Ethereum or Hedera, and every decision the agent makes is written to a public log. If the phone dies, a server runtime carries on with lower limits and holds anything larger for the user.

**Description**

People with complex PTSD have stretches where ordinary admin stops. The bill is not hard. Opening the letter is. Missed payments then make the next week worse. HELD is built for that stretch.

On a good day the user tells HELD which bills it may hand to someone else, and sets limits: how much per task, how much per week, the most a helper may charge, and a lower set of limits for when their phone can't be reached. Those limits are written into a vault contract that holds their money. HELD's key can call one function on that vault, and the vault decides whether the call is inside the limits.

On a hard day HELD notices the user has gone quiet and asks one calm question. If they say yes, it posts the bill as a task. Helpers bid. HELD's agent, Claude, chooses a bid and decides whether to fund it. Code checks the answer against the plan. The phone checks the request against its own copy of the plan and signs it with a key that never leaves the Secure Enclave. The vault checks that signature and the limits again on-chain, buys exactly the missing stablecoin on a DEX if it is short, and puts the money in escrow, all in one transaction. The helper pays the biller with their own money and is repaid from escrow after the biller confirms and a waiting time passes in which either side can object.

If the phone dies, a per-user runtime on Cloudflare notices the silence and carries on alone, inside the lower limits. Anything larger is held and is waiting, calmly, when the user comes back: "Welcome back. Nothing is on fire."

Helpers are not rows in our database. Each is an ENS name whose records say what they take, where to send a bid request, what their track record is, and which token on which chain they want to be paid in. One of our three test helpers asks for USDC on Hedera, so the same agent pays on two chains and the name decides which.

What is real in the demo: the vaults, the limits, both swaps, the escrow and payout on Sepolia and Hedera testnet; the ENS names and records; three bidding helper agents; Claude's decisions with code checking each one; the phone's signature checked on-chain; the server carrying on alone; the decision log on Hedera. What stands in: we run the three helpers ourselves, a button stands in for the helper actually paying the biller, a demo control delivers the biller's confirmation, and seconds stand in for days. The README lists every stand-in.

**How it's made**

- **iPhone app:** SwiftUI with no dependencies. CryptoKit makes a P-256 key in the Secure Enclave. The app keeps its own copy of the plan and checks every approval request against it before signing a 352-byte message that names the vault, the chain, the task, the helper's ENS name, the amount, the fee and the most the vault may sell.
- **Runtime:** one Cloudflare Worker with two Durable Object classes. Each user gets a `Runtime` object with SQLite storage and an alarm that wakes it to check progress, so a task continues when the phone is off. A `Market` object holds tasks and bids and gives helpers an inbox to submit to. Signed submissions are checked against the address the helper's ENS name resolves to.
- **The agent:** five Claude calls (choose a bid, decide the funding, weigh the biller's evidence, word a line for the user, pull facts out of a message), each a single strict tool. Text from helpers and billers goes in as data. A gateway in plain code checks every field of every answer against the plan, and anything it can't accept becomes a hold. If Claude can't be reached, a rule that can only be stricter decides, and says so.
- **Contracts:** Solidity with Foundry. `HeldVaultBase` holds the tiers, the limits and the signature check, with two hooks per chain. `HeldVaultSepolia` resolves the helper's ENS name inside the transaction through the ENSv2 Universal Resolver and buys the shortfall with `exactOutputSingle` on Uniswap v3. `HeldVaultHedera` buys it with HBAR on SaucerSwap. `HeldEscrow` has no owner and two exits. 59 unit tests, 6 fork tests against live Sepolia.
- **ENS:** one parent name on Sepolia with a resolver of our own. Helpers' records use ENSIP-26 (`agent-context`, `agent-endpoint`) and a payment preference stored as an ERC-7930 address, which is how a name can ask to be paid on Hedera. HELD's own agent name links to its ERC-8004 identity on Hedera.
- **Hedera:** the vault and escrow on Hedera's EVM, the swap on SaucerSwap, and every decision written to a Consensus Service topic with the Hiero SDK running inside the Worker.
- **Something hacky worth mentioning:** Hedera has no P-256 precompile, and we found live that a call to the address where other chains keep it uses up all the gas it is given. OpenZeppelin's verifier tries that address before falling back to Solidity, so a phone-approved payment ran out of gas. We added a hook so the Hedera vault skips the precompile and verifies in Solidity, redeployed, and sent a phone-approved payment through at 1.24 million gas.
- **Built with AI:** the code was written with Claude Code, in parallel lanes (contracts, names, Hedera, backend, app) working from interfaces frozen in `shared/`. The team made the product decisions, directed and reviewed the build, and recorded the video. The README says which files came from where.

**Pre-existing work** (if the form asks)

Concept and research notes for HELD were written on 2 December 2026, the day before the event, and are in `.devdocs/kb`. No code, contracts, designs or UI existed before the event. The README says the same.

## Partner prizes

### ENS: Best Integration of AI Agents with ENSv2

HELD's marketplace has no helper database. It knows one name, `heldapp.eth`, and reads everything else from ENS at the time of each task.

- The parent's `held.helpers` record lists the helpers. Each helper's name carries `agent-context` (what they take, their minimum fee, how fast), `agent-endpoint[a2a]` (where HELD sends a bid request), `held.record` (track record) and a payment preference stored as an ERC-7930 address.
- **The name decides the chain.** `jo.heldapp.eth` asks for USDC on Hedera and carries a Hedera address under that chain's coin type. HELD reads both and pays Jo from the user's Hedera vault. `mira` and `sam` are paid on Sepolia.
- A bid or a "done" report is accepted only if it is signed by the address the helper's name resolves to.
- On Sepolia the vault resolves the helper's name itself, through the ENSv2 Universal Resolver, inside the funding transaction, and pays only that address. The phone's signature is over the hash of the name, so the user approves a name, not an address the server chose.
- After a payout the agent raises the helper's track record on their name. The key that writes it may set that one record and nothing else, which the resolver enforces.
- HELD's own agent, `agent.heldapp.eth`, has records for what it does, where other agents submit to it, where its decision log is, and an ENSIP-25 `agent-registration` record linking to its ERC-8004 identity.
- The live board reads the helpers from ENS in front of the judge and checks any name typed into it, record by record.

Names: `heldapp.eth`, `agent.heldapp.eth`, `mira.heldapp.eth`, `sam.heldapp.eth`, `jo.heldapp.eth` (Sepolia).

### Uniswap Foundation

When a task costs more USDC than the user's vault holds, the vault buys exactly the missing amount with WETH: `exactOutputSingle` on SwapRouter02, the 0.05% pool on Sepolia, with a ceiling on what it may sell that the phone signs over. The swap happens inside `fundTask`, in the same transaction as the escrow deposit. HELD's key cannot swap for any other reason, amount or pair, so the user never sells more than the plan allows and never ends up holding spare stablecoins. The quote comes from QuoterV2 just before the call, and the amount sold is written to the decision log.

The README points to the lines. `FEEDBACK.md` is at the root.

### Hedera: Smartest DeFi Agent

The agent's job is to spend carefully for someone who can't watch it.

- **Decides and acts.** With the phone off, the runtime wakes, gathers the bids and a live quote, and Claude chooses the helper who is paid on Hedera and decides to fund the task. The Hedera vault sells exactly the HBAR needed on SaucerSwap and deposits USDC into escrow, in one transaction.
- **Guardrails.** Limits per task, per day and per week are enforced by the vault. A lower set applies when the phone is off. A larger bill in the same run is held for the user, with the reason. Forced through anyway, the vault reverts it on HashScan.
- **Human approval for large moves, verified on-chain.** When the user comes back, the held bill is waiting in the app with the reason. They tap Approve, the phone signs, and the vault on Hedera checks that P-256 signature before it pays. Hedera has no precompile for this curve, so the vault does the check in Solidity.
- **Audit trail on HCS.** Every decision, with the facts the agent had and its reason, is one message on topic 0.0.11757955, for tasks on both chains.
- **Live data.** The pool's quote sets the amount and the ceiling. Escrow state read from the chain drives each next step.
- **Several agents.** Three helper agents bid against each other and HELD's agent chooses.
- **On-chain identity.** HELD's agent is agent 500 in the ERC-8004 registry on Hedera testnet, linked from its ENS name.

The stablecoin on testnet is SaucerSwap's test USDC. On mainnet it would be Circle's.

## Links to paste

| What | Link |
|---|---|
| Repository | https://github.com/HeldTeam/held |
| Live board | https://held.olivemike.workers.dev |
| `FEEDBACK.md` | https://github.com/HeldTeam/held/blob/main/FEEDBACK.md |
| Names | https://sepolia.app.ens.domains/heldapp.eth |
| Decision log | https://hashscan.io/testnet/topic/0.0.11757955 |
| Addresses and transactions | The README's "What is deployed" section, which lists one full run of the story on the live system |

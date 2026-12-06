# Crypto design

[← Plan index](README.md)

Sources: [research/03-crypto-stack-feasibility.md](research/03-crypto-stack-feasibility.md) (Sepolia addresses, checked with live calls), [research/04-ensv2-notes.md](research/04-ensv2-notes.md) (read from the ENS docs, not run) and [research/05-hedera-feasibility.md](research/05-hedera-feasibility.md) (Hedera testnet, checked with live read calls; no transaction sent).

**Changed on 6 December:** the founder dropped the Bloxchain governed account and chose Hedera as the third partner. The vault's controller is now HELD's server key directly, and there is a second payment rail on Hedera.

## The choices

| Question | Choice | Why |
|---|---|---|
| Chains | **Two payment rails**: Ethereum Sepolia and Hedera testnet | A helper says in their name's records how they want to be paid. HELD pays on that rail. |
| Where the user's money sits | **HeldVault**, a small contract of ours, one per user per rail | It has one spending function. The caps, the swap route and the escrow address are fixed inside it. |
| Who may call the vault | **HELD's server key**, and only `fundTask` | The vault offers the controller nothing else to call. This replaces the governed account in decision 36. |
| The phone's key | **A P-256 key in the Secure Enclave**, through Apple's CryptoKit | No third-party crypto library in the app. The vault checks the signature on-chain on both rails. |
| Swap on Sepolia | **Uniswap v3**, the 0.05% WETH/USDC pool, exact-output through SwapRouter02 (decision 38) | A quote for exactly 30 USDC returned 0.000642 WETH |
| Swap on Hedera | **SaucerSwap V1**, HBAR to USDC, exact-output with `swapETHForExactTokens` | A quote for exactly 30 USDC returned 12.45 HBAR |
| Helper registry | **ENSv2 names on Sepolia** (decision 37), for both rails | Sepolia runs ENSv2 only, which is what the prize track asks for. The name also carries the helper's Hedera address and payment preference. |
| Task log | **A Hedera Consensus Service topic** | Every decision the agent makes, with its reason, in order and timestamped by the network. It covers tasks on both rails. |
| Escrow | **HeldEscrow**, a contract of ours with no owner, one per rail | Two exits, a cool-off, objections |
| Cool-off | **120 seconds** (decision 39) | Fixed at deployment |
| Commission | **1.00 USDC flat**, fixed at deployment | Decision 23 |

**The app stays native Swift.** The app's whole crypto surface is: create a P-256 key, build a fixed message, sign it. All of that is CryptoKit. The second rail adds nothing to the app except a second balance and a second explorer link.

## The two rails

| | Sepolia rail | Hedera rail |
|---|---|---|
| Chain id | 11155111 | 296 |
| Stablecoin | Circle's test USDC, `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | SaucerSwap's test USDC, token `0.0.5449`, `0x0000000000000000000000000000000000001549` |
| What gets sold for the shortfall | WETH | HBAR |
| Swap | Uniswap v3 `exactOutputSingle` | SaucerSwap V1 `swapETHForExactTokens` |
| Helper's address | Resolved on-chain by the vault, from the name | Resolved from the name by the runtime and passed in |
| Phone approval check | OpenZeppelin `P256.verify`, which uses the chain's precompile | OpenZeppelin `P256.verify`, which falls back to Solidity. Hedera has no P-256 precompile. |
| Explorer | Etherscan | HashScan |
| Used in the video for | The phone-approved run (the phone bill) | The run the server makes alone when the phone is off (the power bill) |

**How a rail is chosen.** Each helper's name carries a `payment-preference` record: a token on a chain. The runtime reads it when the bids come in. A bid is only fundable if the user's vault on that rail can cover it inside the caps, so the rail is part of choosing the bid. See "How the agent decides" below.

**On testnet the Hedera stablecoin is not Circle's.** The deep SaucerSwap test pool trades SaucerSwap's own test USDC (`0.0.5449`). Circle's test USDC on Hedera (`0.0.429274`) has a pool so thin that 30 USDC would cost 771 HBAR. On mainnet SaucerSwap trades Circle's USDC (`0.0.456858`). The README says this plainly.

## How the pieces connect

```
 iPhone                    Cloudflare Worker                  Chains
 ──────────────────        ───────────────────────────        ──────────────────────────────────────────────
 Gateway checks the plan
 Secure Enclave signs ───► runtime reads the helper's
 the approval (P-256)      name on Sepolia (ENSv2):
                           address, endpoint, how they
                           want to be paid
                                │
                                ├─ paid on Sepolia ────────► HeldVault (USDC, WETH)
                                │                              approval · caps · resolve name · Uniswap v3
                                │                              └► HeldEscrow ─► helper, less commission
                                │                                           └─► back to the vault (refund)
                                │
                                ├─ paid on Hedera ─────────► HeldVault (USDC, HBAR)
                                │                              approval · caps · SaucerSwap
                                │                              └► HeldEscrow ─► helper, less commission
                                │                                           └─► back to the vault (refund)
                                │
                                └─ every decision ─────────► Hedera Consensus Service topic (the task log)
```

Three things stand between the model and the money: the gateway, which checks every action against the plan; the vault, which has one function and its own caps; and the escrow's cool-off, during which the user can object. Any one of them can fail without the others giving way.

## Keys

| Key | Type | Where it lives | What it can do |
|---|---|---|---|
| **Phone approval key** | P-256 | Secure Enclave, no user presence needed | Approve one specific funding request. With it, the vault applies the plan's full caps. |
| **User's own key** | P-256 | Secure Enclave, behind Face ID | Pause the vault, object to a settlement, propose new caps (priority 1) |
| **HELD's server key** (the agent) | secp256k1 | Worker secret | Call `fundTask` on the user's vaults. Without a phone approval, the vault applies the lower server caps. Also pays for the task log's messages and owns the agent's on-chain identity. |
| **Settlement key** | secp256k1 | Worker secret | Propose release or refund on the escrows |
| **Deployer key** | secp256k1 | Setup scripts, on the founder's Mac | Deploy, fund, register the names. Has no role afterwards. |
| **Helper keys** (three) | secp256k1 | Worker secrets | Receive payouts, sign bids and "done" reports |

The same secp256k1 key gives the same address on both chains. All server-side demo keys derive from one test mnemonic by index. It is a testnet-only secret, stored with `wrangler secret put` and never committed.

## HeldVault

One per user per rail. It holds the money HELD is allowed to reach.

```solidity
struct TaskRequest {
    bytes32 taskId;       // the marketplace's task id
    bytes   helperName;   // the chosen helper's ENS name, DNS-encoded
    address helper;       // the helper's payout address on this chain
    uint256 amount;       // the bill, in USDC (6 decimals)
    uint256 fee;          // the helper's fee, in USDC
    uint64  deadline;     // when the task must be done
    uint256 maxIn;        // ceiling for the shortfall swap: WETH wei on Sepolia, tinybar on Hedera
}

function fundTask(TaskRequest calldata t, bytes calldata phoneApproval) external;  // controller only
```

`fundTask` is the only function the controller can call. In order, it:

1. **Picks the tier.** With a valid phone approval it uses the phone caps. With none it uses the server caps, which are lower. An invalid approval reverts.
2. **Checks the caps**: per task, per day, per week, and the highest helper fee. Day and week are fixed windows counted from the Unix epoch.
3. **Settles the helper's address.** On Sepolia it asks the ENS Universal Resolver for the address behind `helperName` and reverts unless it equals `helper`. On Hedera it uses `helper` as given and records the name beside it.
4. **Swaps only the shortfall.** If the USDC balance is below `amount + fee`, it buys exactly the difference, spending at most `maxIn`.
5. **Opens the task in escrow** with `amount + fee`.

The escrow, the router, the tokens and the pool are constructor constants. The caller cannot name a target, a token or calldata.

**One base, two small subclasses.** `HeldVaultBase` holds the tiers, the caps, the approval check and the escrow call. It leaves two hooks: `_helperAddress(t)` and `_buyShortfall(shortfall, maxIn)`. `HeldVaultSepolia` fills them with ENS and Uniswap v3. `HeldVaultHedera` fills them with the passed address and SaucerSwap. The Contracts lane writes the base first so the Hedera lane can start its subclass an hour in.

**The plan's limits are split between the rails.** Each vault enforces its own caps, so the weekly limit in the plan is divided when the vaults are created and the two on-chain limits add up to the plan's. The gateway checks the plan's total as well.

| Limit | Plan | Sepolia vault | Hedera vault |
|---|---|---|---|
| Per task, phone approved | $150 | $150 | $150 |
| Per week, phone approved | $400 | $250 | $150 |
| Per task, server alone | $50 | $50 | $50 |
| Per week, server alone | $100 | $100 | $100 |
| Highest helper fee | $10 | $10 | $10 |

**The phone's approval** is a P-256 signature over a SHA-256 hash of fixed 32-byte fields:

```
sha256( vault address | chain id | approval nonce | action = 1 | taskId | sha256(helperName)
        | helper | amount | fee | deadline | maxIn )
```

SHA-256 and fixed-width fields mean the app needs no keccak and no ABI encoder. The nonce, chain id and vault address stop a signature being replayed, including on the other rail.

Both vaults check it with OpenZeppelin's `P256.verify`. On Sepolia that call reaches the precompile at `0x…0100`. On Hedera the precompile is absent (checked: the same test vector passes on Sepolia and returns nothing on Hedera), so the library runs its Solidity fallback, at an estimated 200,000 to 350,000 gas. Build note, from memory and to confirm in the library's source: `P256.verify` rejects a signature whose `s` is in the upper half of the curve order, and CryptoKit does not normalise it, so the runtime replaces `s` with `n - s` when needed before sending.

**The user's own actions** (priority 1) use the same check with the user's key: `pause()`, `objectTo(taskId)`, `proposeCaps(...)`. Lowering a cap and pausing take effect at once. Raising a cap waits out the vault's delay (120 seconds in the demo, 24 hours in the product) and then anyone can apply it.

## HeldEscrow

No owner, no upgrade, no pause. Every address and number is fixed at deployment. The same code runs on both rails.

```solidity
function open(bytes32 taskId, address helper, bytes calldata helperName,
              uint256 amount, uint256 fee, uint64 deadline) external;     // pulls USDC from the caller
function reportDone(bytes32 taskId, bytes32 proofHash) external;          // the helper
function proposeRelease(bytes32 taskId, bool checkedIndependently) external;  // HELD's settlement key
function proposeRefund(bytes32 taskId) external;                          // HELD's settlement key
function object(bytes32 taskId) external;                                 // the payer or the helper, during the cool-off
function resolve(bytes32 taskId, bool toHelper) external;                 // the arbitrator, after a second objection
function settle(bytes32 taskId) external;                                 // anyone, once the cool-off has ended
```

| State | Moves to | Who |
|---|---|---|
| Funded | Reported | The helper reports done |
| Funded or Reported | Release proposed | HELD, after its check |
| Funded | Refund proposed | HELD, after the deadline or a cancellation |
| Proposed | Frozen | The payer or the helper objects during the cool-off |
| Frozen | Proposed again | HELD, with a fresh cool-off (decision 26) |
| Frozen a second time | Settled | The arbitrator chooses the helper or the payer |
| Proposed, cool-off over | Settled | Anyone |

On release the helper receives `amount + fee - commission` and the commission goes to HELD's fee address. On refund the payer receives everything. There is no third path.

## The swap on Sepolia (Uniswap)

| Contract | Address on Sepolia | Status |
|---|---|---|
| SwapRouter02 | `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` | Code present, from official docs |
| QuoterV2 | `0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3` | Verified on-chain: quotes returned |
| WETH/USDC 0.05% pool | `0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1` | Verified on-chain: 54 million test USDC |
| USDC (Circle test) | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | Verified on-chain |
| WETH | `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14` | Verified on-chain |

- The runtime asks QuoterV2 for the cost of the exact shortfall, adds 2%, and passes that as `maxIn`.
- The vault calls `exactOutputSingle` with `amountOut` set to the shortfall and `recipient` set to itself. No spare USDC is left over, and unused WETH never leaves the vault.
- The test pools price 1 WETH at about 46,000 USDC. It is not a market price. The demo shows the WETH amount sold and says it is a testnet price.
- This also solves test funding: wrapping 0.01 Sepolia ETH and swapping it buys about 460 test USDC. The Circle faucet is not needed.

## The Hedera rail

### What is already there

| Contract or token | Hedera id | EVM address | Status |
|---|---|---|---|
| SaucerSwap V1 router (RouterV3) | `0.0.19264` | `0x0000000000000000000000000000000000004b40` | Verified on-chain |
| WHBAR token, used in swap paths | `0.0.15058` | `0x0000000000000000000000000000000000003ad2` | Verified on-chain. Not the WHBAR contract at `…3ad1`. |
| USDC (SaucerSwap test) | `0.0.5449` | `0x0000000000000000000000000000000000001549` | Verified on-chain: 6 decimals |
| V1 pair WHBAR/USDC | `0.0.2661044` | `0x87664e55d9606657f049139ff654390a72657667` | Verified on-chain: 316,900 USDC and 131,061 HBAR |
| ERC-8004 IdentityRegistry | — | `0x8004A818BFB912233c491871b3d84c89A494BD9e` | Code present, `name()` answers |
| Token service system contract | — | `0x0000000000000000000000000000000000000167` | Verified on-chain |

RPC: `https://testnet.hashio.io/api`, with `https://296.rpc.thirdweb.com` as the second. Mirror node: `https://testnet.mirrornode.hedera.com/api/v1`. viem ships `hederaTestnet`.

### The swap

```solidity
address[] memory path = new address[](2);
path[0] = WHBAR; path[1] = USDC;
uint256[] memory q = router.getAmountsIn(shortfall, path);        // q[0] is in tinybar
require(q[0] <= maxIn, "price above the limit");
router.swapETHForExactTokens{value: maxIn}(shortfall, path, address(this), block.timestamp + 300);
// the router sends back whatever it did not use, so the vault has receive()
```

- The runtime reads `getAmountsIn` for the exact shortfall, adds 2%, and passes that as `maxIn`.
- The vault buys exactly the shortfall. Unused HBAR comes straight back in the same call.
- The test pool prices 1 HBAR at about 2.4 test USDC. It is not a market price, and the demo says so.

### What is different on Hedera, for whoever writes the contracts

| Point | What to do |
|---|---|
| Inside a contract, `msg.value`, balances and `call{value:}` are in **tinybar** (8 decimals). The RPC uses 18 decimals for a transaction's `value`. | `maxIn` and every HBAR amount passed as an argument is in tinybar. Never write `1 ether` for an HBAR amount in Solidity. |
| A transaction may use at most **15 million gas** | Nothing here comes close. Send `fundTask` with an explicit 2 million gas limit. Only gas used is charged. |
| Tokens are Hedera Token Service tokens behind an ERC-20 face | Use `IERC20` at the token's address. Call `IHRC719(USDC).associate()` once from each vault and escrow, in a one-time `setup()`. Contracts deployed through the RPC already accept any token (checked on-chain), so this is a belt-and-braces step. |
| A payout address must exist as an account | Send each helper, the fee address and the settlement key a little HBAR first |
| `receive()` only runs for HBAR sent through the EVM | Fund the vault with `cast send --value`, not from a wallet app |
| Compiler target | `evm_version = "cancun"` in `foundry.toml` |
| Verification | Sourcify: `forge verify-contract … --chain-id 296 --verifier sourcify`. HashScan picks it up. |
| Deploying | `forge script … --slow`. Try `--legacy` if a transaction is refused. |
| A Foundry fork does not run the token service (from memory, not checked) | Test the Hedera vault with a mock router and a mock token, then test once live with a small amount |
| Some test tokens have names written as instructions to AI agents | Token ids are constants. No token name or symbol from any API is ever passed to Claude. |

Time-box: if `transferFrom` from the vault to the escrow misbehaves on a token-service token, the vault sends the USDC first and `open` checks the escrow's balance instead. Ten minutes, then switch.

## The task log (Hedera Consensus Service)

The knowledge base already gives every user a task log. In the demo it is a Consensus Service topic: each entry gets a sequence number and a timestamp from the network, nobody can reorder or remove one, and anyone can read it. The user, a helper or an arbitrator can check afterwards what the agent decided and why.

- **One topic**, created at setup, with HELD's server key as the only key allowed to submit.
- **One message per decision**, under 1,024 bytes, for tasks on either rail:

```json
{"v":1,"task":"0x7c…","step":"funding.decided","rail":"hedera","tier":"server",
 "facts":{"need":"35.00","have":"10.00","shortfall":"25.00","quote":"10.37 HBAR","maxIn":"10.58 HBAR","weekLeft":"100.00"},
 "decision":"fund","reason":"Lowest fee that meets the deadline. Price is inside the limit.","tx":"0x…"}
```

- **Steps logged:** `task.posted`, `bid.chosen`, `funding.decided`, `funding.sent`, `funding.held`, `evidence.weighed`, `settlement.proposed`, `settlement.settled`, `continuation.started`.
- **No personal data.** An entry holds the task's random id, amounts, the helper's public name and the reason. It never holds who the user is, the biller's reference or any message text. In the product an entry is a hash on the topic with the readable copy kept in the runtime, shown to an arbitrator in a dispute.
- **Reading it.** The live board and the app read `GET /api/v1/topics/{id}/messages` from the mirror node and decode the base64. HashScan shows the same topic.
- **Writing it from the Worker.** `@hiero-ledger/sdk` 2.91.0, with `nodejs_compat`. A known fault (hiero-sdk-js issue 4856) makes `execute()` throw in a Worker after the message has already been submitted. Two rules follow: set `globalThis.window ??= globalThis` in a module imported before the SDK, and **never retry a submit that threw**. Check the mirror node for the message first.
- **It never blocks a task.** The runtime queues log entries and sends them after the step they describe. If the log is down, tasks still run and the entries wait.
- **Cost:** about $0.0008 a message.

Time-box, 30 minutes, started in the first half hour because it is the least certain part: if the SDK will not submit from a Worker even with the shim, patch the one file the issue names. If that fails too, a short script on the Mac drains the runtime's queue to the topic, and the README says the log writer runs outside Cloudflare for now. Logging to contract events is the last resort and gives up the Consensus Service point.

## How the agent decides

This is the part the Hedera prize judges, and it is the same on both rails.

| Step | Who | What goes in | What comes out |
|---|---|---|---|
| 1. Gather | Code | The bids. Each helper's record and payment preference from their name. The vault's balances on each rail. A live quote for the shortfall on each rail. Caps left this day and week. Whether the phone is reachable. | A table of facts. Token names never appear in it. |
| 2. Choose a bid | Claude, strict tool `marketplace_choose_bid` | The table | A bid and a reason. A bid whose rail cannot fund it inside the caps is marked as such. |
| 3. Decide the funding | Claude, strict tool `funding_decide` | The chosen bid, a fresh quote, the caps left, the tier, the time to the deadline | One of **fund**, **wait** (quote again at the next wake), **hold for the phone**, **decline**. With a `maxIn` and a reason. |
| 4. Check | Code (the gateway) | Every field of the answer against the plan | Pass, or the action becomes a hold |
| 5. Act | Code | — | `fundTask` on that rail's vault, which checks the caps again on-chain |
| 6. Log | Code | Steps 1 to 5 | One task-log entry per decision |

- **Large moves wait for a person.** When the phone is silent, anything over the server's per-task limit is held, not attempted. It is waiting in the app when the user comes back.
- **The chain refuses whatever the model says.** The video shows the runtime being forced to send an over-limit task without the phone, and the Hedera vault reverting it.
- **On testnet the two pools' prices are arbitrary**, so comparing the cost of the swap across rails means little. The agent compares fee, deadline and track record, and checks that the helper's rail can fund the task. The cross-rail cost comparison is written and becomes meaningful on mainnet.

## The agent's on-chain identity (priority 1)

HELD's server key registers once in the ERC-8004 IdentityRegistry on Hedera testnet, pointing at a registration file served by the Worker. The agent's ENS name then carries the link back, as an ENSIP-25 text record: `agent-registration[<registry, as an ERC-7930 address>][<agentId>]`. A judge can go from the name to the registry entry and back. About 20 minutes. Check the registry's `register` signature with `cast` before sending.

## Helper names (ENSv2)

One parent name, registered through the ENSv2 registrar at `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3` and paid in test USDC (about 0.61 USDC for the 28-day minimum). Suggested: `heldapp.eth`, with the first free alternative if it is taken.

| Name | Is | Records |
|---|---|---|
| `heldapp.eth` | The parent | `held.helpers`: the list of helper names |
| `agent.heldapp.eth` | HELD's agent | Address, `agent-context`, `agent-endpoint[a2a]` (the submissions endpoint), `agent-endpoint[web]` (the live board), `held.log` (the task log's topic id), and the `agent-registration[…]` record (priority 1) |
| `mira.heldapp.eth`, `sam.heldapp.eth` | Helpers paid on Sepolia | Address (payout), `agent-context` (task types, area, hours), `agent-endpoint[a2a]` (their bid endpoint), `payment-preference` (USDC on Sepolia), `held.record` (track record) |
| `jo.heldapp.eth` | A helper paid on Hedera | The same records, with a second address under Hedera testnet's coin type and `payment-preference` set to USDC on Hedera testnet |

- **Subnames are records on our own resolver.** We deploy one Permissioned Resolver, set it on the parent, and write each helper's records under their full name. The Universal Resolver reaches them by wildcard. No token per helper.
- **At runtime nothing is hard-coded.** The marketplace reads `held.helpers` from the parent, then each helper's records, on every task. The only name in configuration is the parent.
- **The name decides the rail.** `payment-preference` is an ENSIP-31 data record holding an ERC-7930 address: a token on a chain. Inferred from the ERC-7930 layout and not yet run: USDC on Sepolia is `0x0001000003aa36a714` followed by the token's 20 bytes, and USDC on Hedera testnet is `0x0001000002012814` followed by the token's 20 bytes (`0x00…1549`).
- **The Hedera address is on the name too**, under coin type `0x80000128` (ENSIP-11: `0x80000000 | 296`). viem reads it with `getEnsAddress({ name, coinType })`.
- **On Sepolia the vault pays the address the name resolves to**, resolved on-chain inside `fundTask`. If on-chain resolution does not work within a 15-minute time-box, the runtime resolves the name and passes the address, as it does on Hedera.
- **Submissions are checked against the name.** A bid or a "done" report is accepted only if it is signed by the address the helper's name resolves to.
- **Track record is written back** after each settlement (priority 1). The resolver lets us grant a key the right to write one record key and nothing else, so HELD's marketplace key can update `held.record` and cannot touch a payout address.

Record formats follow ENSIP-26 (`agent-context`, `agent-endpoint[...]`), ENSIP-31 (`payment-preference`) and ENSIP-25 (`agent-registration[...]`). Details and the exact calls are in [research/04-ensv2-notes.md](research/04-ensv2-notes.md).

## What is weak in the demo, on purpose

These go in the README's security note, stated plainly.

| Weakness | In the product |
|---|---|
| Server keys are Worker secrets derived from one mnemonic | Separate keys in a key-management service |
| The vault's owner at setup is a deployer key | The user's passkey |
| On Hedera the runtime, not the vault, turns the helper's name into an address | A proof of the ENS record checked on Hedera, or the phone resolving the name itself before it approves. Until then a compromised server could name another address, and the money would still sit in escrow through the cool-off. |
| Each rail's vault keeps its own weekly count | One count across rails, or limits split by the plan as here |
| Task-log entries are readable by anyone | Hashes on the topic, readable copies in the runtime |
| One settlement key proposes; the arbitrator is a placeholder address | A separate settlement service and an independent arbitrator (decision 26) |
| The contracts are new and unaudited | Audit before any real funds (roadmap, Phase 0) |
| The cool-off is 2 minutes | 72 hours and 7 days (decision 25) |
| Helpers are our own test identities | Identity-checked helpers (decision 28) |

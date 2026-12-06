# Crypto design

[← Plan index](README.md)

Sources: [research/03-crypto-stack-feasibility.md](research/03-crypto-stack-feasibility.md) (addresses checked with live calls on Sepolia) and [research/04-ensv2-notes.md](research/04-ensv2-notes.md) (read from the ENS docs, not run).

## The choices

| Question | Choice | Why |
|---|---|---|
| Chain | **Ethereum Sepolia** (decision 35) | ENS needs Sepolia or Mainnet names. Bloxchain lists Sepolia as official. Uniswap has deep test pools there. Gas is close to free. |
| Stablecoin and volatile token | **Circle's test USDC** and **WETH** | Both verified on-chain. The WETH/USDC pools hold millions of test USDC. |
| Where the user's money sits | **HeldVault**, a small contract of ours, one per user | It has one spending function. The caps, the swap and the escrow address are fixed inside it. |
| Who may call the vault | **A Bloxchain governed account** that the user owns (decision 36) | HELD's key holds a role on it that can call the vault's one function and nothing else |
| The phone's key | **A P-256 key in the Secure Enclave**, through Apple's CryptoKit | No third-party crypto library in the app. The vault checks the signature with the P-256 precompile, which is live on Sepolia. |
| Swap | **Uniswap v3**, the 0.05% WETH/USDC pool, exact-output through SwapRouter02 (decision 38) | A quote for exactly 30 USDC returned 0.000642 WETH |
| Helper registry | **ENSv2 names on Sepolia** (decision 37) | Sepolia runs ENSv2 only, which is what the prize track asks for |
| Escrow | **HeldEscrow**, a contract of ours with no owner | Two exits, a cool-off, objections |
| Cool-off | **120 seconds** (decision 39) | Fixed at deployment |
| Commission | **1.00 USDC flat**, fixed at deployment | Decision 23 |

**The app stays native Swift.** The app's whole crypto surface is: create a P-256 key, build a fixed message, sign it. All of that is CryptoKit. React Native would add a second UI stack and save nothing.

## How the pieces connect

```
 iPhone                     Cloudflare Worker                 Ethereum Sepolia
 ───────────────────        ─────────────────────────         ──────────────────────────────────────────
 Gateway checks the plan
 Secure Enclave signs ────► runtime adds the approval,
 the approval (P-256)       HELD's server key signs    ─────► Bloxchain governed account
                            the request, relayer sends          role "HELD agent": may call fundTask only
                                                                 │
                                                                 ▼
                                                               HeldVault (the user's USDC and WETH)
                                                                 1. check the phone's approval (P-256 precompile)
                                                                 2. check the caps for that tier
                                                                 3. resolve the helper's name (ENSv2)
                                                                 4. swap the shortfall (Uniswap v3)
                                                                 5. open the task in escrow
                                                                 │
                                                                 ▼
                                                               HeldEscrow ──► helper, less commission
                                                                          └─► back to the vault (refund)
```

Three independent checks stand between the model and the money: the gateway on the phone, the role on the governed account, and the caps in the vault. Any one of them can fail without the others giving way.

## Keys

| Key | Type | Where it lives | What it can do |
|---|---|---|---|
| **Phone approval key** | P-256 | Secure Enclave, no user presence needed | Approve one specific funding request. With it, the vault applies the plan's full caps. |
| **User's own key** | P-256 | Secure Enclave, behind Face ID | Pause the vault, object to a settlement, propose new caps (priority 1) |
| **HELD's server key** | secp256k1 | Worker secret | Sign the request to the governed account. Without a phone approval, the vault applies the lower server caps. |
| **Relayer key** | secp256k1 | Worker secret | Pay gas and submit. Holds Bloxchain's broadcaster role. Has no authority of its own. |
| **Settlement key** | secp256k1 | Worker secret | Propose release or refund on the escrow |
| **Account owner and recovery keys** | secp256k1 | Setup script, on the founder's Mac | Create and configure the governed account. In the product this is the user's passkey; decision 36 leaves passkeys out of the demo. |
| **Helper keys** (three) | secp256k1 | Worker secrets | Receive payouts, sign bids and "done" reports |

All server-side demo keys derive from one test mnemonic by index. It is a testnet-only secret, stored with `wrangler secret put` and never committed.

## HeldVault

One per user. It holds the money HELD is allowed to reach.

```solidity
struct TaskRequest {
    bytes32 taskId;       // the marketplace's task id
    bytes   helperName;   // the chosen helper's ENS name, DNS-encoded
    uint256 amount;       // the bill, in USDC (6 decimals)
    uint256 fee;          // the helper's fee, in USDC
    uint64  deadline;     // when the task must be done
    uint256 maxWethIn;    // ceiling for the shortfall swap
}

function fundTask(TaskRequest calldata t, bytes calldata phoneApproval) external;  // controller only
```

`fundTask` is the only function the controller can call. In order, it:

1. **Picks the tier.** With a valid phone approval it uses the phone caps. With none it uses the server caps, which are lower. An invalid approval reverts.
2. **Checks the caps**: per task, per day, per week, and the highest helper fee. Day and week are fixed windows counted from the Unix epoch.
3. **Resolves the helper.** It asks the ENS Universal Resolver for the address behind `helperName`. No address, no payment.
4. **Swaps only the shortfall.** If the USDC balance is below `amount + fee`, it buys exactly the difference with `exactOutputSingle`, spending at most `maxWethIn`.
5. **Opens the task in escrow** with `amount + fee`.

The escrow, the router, the two tokens and the pool fee are constructor constants. The caller cannot name a target, a token or calldata.

**The phone's approval** is a P-256 signature over a SHA-256 hash of fixed 32-byte fields:

```
sha256( vault address | chain id | approval nonce | action = 1 | taskId | sha256(helperName)
        | amount | fee | deadline | maxWethIn )
```

SHA-256 and fixed-width fields mean the app needs no keccak and no ABI encoder. The nonce, chain id and vault address stop a signature being replayed.

**The user's own actions** (priority 1) use the same check with the user's key: `pause()`, `objectTo(taskId)`, `proposeCaps(...)`. Lowering a cap and pausing take effect at once. Raising a cap waits out the vault's delay (120 seconds in the demo, 24 hours in the product) and then anyone can apply it.

## HeldEscrow

No owner, no upgrade, no pause. Every address and number is fixed at deployment.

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

## The governed account (Bloxchain)

The vault's controller is an official Bloxchain `BasicAccount` on Sepolia, created through `BasicFactory` at `0xd0b7fb73518a6f02a06213c909ecb9f410c48da8`, with `@bloxchain/sdk` 2.0.2 and `@bloxchain/contracts` 2.0.0.

| Step | What | Notes |
|---|---|---|
| 1 | The owner key calls `cloneBlox(owner, broadcaster, recovery, 86400)` | Must be sent by the owner's own address. About 77 million gas, which Sepolia's 200 million block limit allows and which costs almost nothing at today's base fee. |
| 2 | Guard: register `fundTask`'s selector and whitelist the vault as its only target | A governed, meta-signed batch |
| 3 | Roles: create "HELD agent", give it the right to sign requests for that selector, add HELD's server key | A second batch. The relayer already holds the right to execute. |
| 4 | Point the vault's controller at the account | One call during setup |
| 5 | **Allowed**: HELD's key signs a request for `fundTask`; the relayer submits it; the task is funded | Shown in the video |
| 6 | **Rejected**: HELD's key signs a request to move USDC out; the relayer submits it with a fixed gas limit; the account reverts it | Shown in the video, with the failed transaction on the explorer |
| 7 | Priority 1: a request to widen the agent's role sits pending for a day | The official account's time-lock cannot be shorter than one day. We show it pending. |

**What Bloxchain does and doesn't do here.** It decides who may call what, and makes any widening of that wait. It has no notion of amounts, so the caps live in the vault. That is the split decision 36 already describes.

**It is built so it can be removed.** The vault only knows "the controller". During the build the controller is HELD's server key directly, and everything else is developed and tested that way. The Bloxchain lane swaps the controller for the governed account when it is ready. If it is not ready at the two-hour checkpoint, the demo is unaffected and the third prize entry changes to Tachi. See [06-schedule.md](06-schedule.md).

## The swap (Uniswap)

| Contract | Address on Sepolia | Status |
|---|---|---|
| SwapRouter02 | `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` | Code present, from official docs |
| QuoterV2 | `0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3` | Verified on-chain: quotes returned |
| WETH/USDC 0.05% pool | `0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1` | Verified on-chain: 54 million test USDC |
| USDC (Circle test) | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | Verified on-chain |
| WETH | `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14` | Verified on-chain |

- The runtime asks QuoterV2 for the cost of the exact shortfall, adds 2%, and passes that as `maxWethIn`.
- The vault calls `exactOutputSingle` with `amountOut` set to the shortfall and `recipient` set to itself. No spare USDC is left over, and unused WETH never leaves the vault.
- The test pools price 1 WETH at about 46,000 USDC. It is not a market price. The demo shows the WETH amount sold and says it is a testnet price.
- This also solves test funding: wrapping 0.01 Sepolia ETH and swapping it buys about 460 test USDC. The Circle faucet is not needed.

## Helper names (ENSv2)

One parent name, registered through the ENSv2 registrar at `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3` and paid in test USDC (about 0.61 USDC for the 28-day minimum). Suggested: `heldapp.eth`, with the first free alternative if it is taken.

| Name | Is | Records |
|---|---|---|
| `heldapp.eth` | The parent | `held.helpers`: the list of helper names |
| `agent.heldapp.eth` | HELD's agent | Address, `agent-context`, `agent-endpoint[a2a]` (the submissions endpoint), `agent-endpoint[web]` (the live board) |
| `mira.heldapp.eth`, `sam.heldapp.eth`, `jo.heldapp.eth` | Three helpers | Address (payout), `agent-context` (task types, area, hours), `agent-endpoint[a2a]` (their bid endpoint), `payment-preference` (USDC on Sepolia), `held.record` (track record) |

- **Subnames are records on our own resolver.** We deploy one Permissioned Resolver, set it on the parent, and write each helper's records under their full name. The Universal Resolver reaches them by wildcard. No token per helper.
- **At runtime nothing is hard-coded.** The marketplace reads `held.helpers` from the parent, then each helper's records, on every task. The only name in configuration is the parent.
- **The vault pays the address the name resolves to**, resolved on-chain inside `fundTask`. If on-chain resolution does not work within a 15-minute time-box, the runtime resolves the name and passes the address, and the vault records the name alongside it.
- **Submissions are checked against the name.** A bid or a "done" report is accepted only if it is signed by the address the helper's name resolves to.
- **Track record is written back** after each settlement (priority 1). The resolver lets us grant a key the right to write one record key and nothing else, so HELD's marketplace key can update `held.record` and cannot touch a payout address.

Record formats follow ENSIP-26 (`agent-context`, `agent-endpoint[...]`) and ENSIP-31 (`payment-preference`, a data record holding an ERC-7930 address). Details and the exact calls are in [research/04-ensv2-notes.md](research/04-ensv2-notes.md).

## What is weak in the demo, on purpose

These go in the README's security note, stated plainly.

| Weakness | In the product |
|---|---|
| Server keys are Worker secrets derived from one mnemonic | Separate keys in a key-management service; the relayer has no authority |
| The governed account's owner key sits in a setup script | The user's passkey |
| One settlement key proposes; the arbitrator is a placeholder address | A separate settlement service and an independent arbitrator (decision 26) |
| The contracts are new and unaudited | Audit before any real funds (roadmap, Phase 0) |
| The cool-off is 2 minutes | 72 hours and 7 days (decision 25) |
| Helpers are our own test identities | Identity-checked helpers (decision 28) |

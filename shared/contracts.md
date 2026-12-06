# Contract interfaces

Solidity 0.8.28, `evm_version = "cancun"`, OpenZeppelin Contracts v5.7.0 (already in `contracts/lib`). The design and the reasons are in [03-crypto.md](../.devdocs/plans/03-crypto.md). Names, argument order and event shapes below are frozen. Internals are yours.

USDC amounts have 6 decimals everywhere.

## HeldEscrow

One per chain. No owner, no upgrade, no pause. The same source on both chains.

```solidity
constructor(
    address usdc,
    address settler,          // HELD's settlement key
    address arbitrator,
    address feeRecipient,
    uint256 commission,       // flat, in USDC units; 1_000000 in the demo
    uint64  coolOffChecked,   // 120 in the demo
    uint64  coolOffUnchecked  // 300 in the demo
);

enum State { None, Funded, Reported, ReleaseProposed, RefundProposed, Frozen, Settled }

struct Task {
    address payer;        // whoever called open(): the vault
    address helper;
    uint256 amount;
    uint256 fee;
    uint64  deadline;
    uint64  settleableAt; // 0 unless a proposal is cooling off
    State   state;
    uint8   objections;
    bytes32 proofHash;
}

function open(bytes32 taskId, address helper, bytes calldata helperName,
              uint256 amount, uint256 fee, uint64 deadline) external;       // pulls amount + fee from msg.sender
function reportDone(bytes32 taskId, bytes32 proofHash) external;            // helper only; Funded -> Reported
function proposeRelease(bytes32 taskId, bool checkedIndependently) external; // settler; Funded | Reported | Frozen(first) -> ReleaseProposed
function proposeRefund(bytes32 taskId) external;                            // settler; Funded | Frozen(first) -> RefundProposed
function object(bytes32 taskId) external;                                   // payer or helper, before settleableAt -> Frozen
function resolve(bytes32 taskId, bool toHelper) external;                   // arbitrator, only when Frozen with objections == 2
function settle(bytes32 taskId) external;                                   // anyone, at or after settleableAt
function getTask(bytes32 taskId) external view returns (Task memory);

event TaskOpened(bytes32 indexed taskId, address indexed payer, address indexed helper, bytes helperName,
                 uint256 amount, uint256 fee, uint64 deadline);
event DoneReported(bytes32 indexed taskId, bytes32 proofHash);
event ReleaseProposed(bytes32 indexed taskId, bool checkedIndependently, uint64 settleableAt);
event RefundProposed(bytes32 indexed taskId, uint64 settleableAt);
event Objected(bytes32 indexed taskId, address indexed by, uint8 objections);
event Resolved(bytes32 indexed taskId, bool toHelper);
event Settled(bytes32 indexed taskId, bool toHelper, uint256 toHelperAmount, uint256 commissionPaid, uint256 refunded);
```

- `open` reverts if the task id exists, if `helper` is zero, or if `fee < commission`.
- Release pays the helper `amount + fee - commission` and the fee recipient `commission`. Refund pays the payer `amount + fee`.
- After a first objection the settler may propose again, with a fresh cool-off. After a second, only the arbitrator can end it.
- `proposeRefund` from `Funded` is allowed at any time by the settler in the demo. The runtime only calls it after the deadline or a cancellation.
- On Hedera the token is a Token Service token behind an ERC-20 face. The escrow needs one extra public function, `associate()`, that calls `IHRC719(usdc).associate()` and ignores the result. Anyone may call it. On Sepolia it is never called.

## HeldVault

One per user per chain. `HeldVaultBase` is abstract. `HeldVaultSepolia` and `HeldVaultHedera` fill two hooks.

```solidity
struct TaskRequest {
    bytes32 taskId;
    bytes   helperName;   // the helper's ENS name, DNS-encoded
    address helper;       // the helper's payout address on this chain
    uint256 amount;       // the bill, USDC
    uint256 fee;          // the helper's fee, USDC
    uint64  deadline;
    uint256 maxIn;        // ceiling for the shortfall swap: WETH wei on Sepolia, tinybar on Hedera
}

struct Caps { uint256 perTask; uint256 perDay; uint256 perWeek; }

// HeldVaultBase
constructor(address owner, address controller, address escrow, address usdc,
            Caps memory phoneCaps, Caps memory serverCaps, uint256 maxFee);

function fundTask(TaskRequest calldata t, bytes calldata phoneApproval) external;  // controller only
function setApprovalKey(bytes32 qx, bytes32 qy) external;                          // owner only
function setPaused(bool paused) external;                                          // owner only
function approvalDigest(TaskRequest calldata t) external view returns (bytes32);   // uses the current nonce
function approvalNonce() external view returns (uint256);
function approvalKey() external view returns (bytes32 qx, bytes32 qy);
function caps() external view returns (Caps memory phone, Caps memory server, uint256 maxFee);
function spent() external view returns (uint256 day, uint256 week, uint256 serverDay, uint256 serverWeek);
function owner() external view returns (address);
function controller() external view returns (address);
function escrow() external view returns (address);
function usdc() external view returns (address);

event TaskFunded(bytes32 indexed taskId, address indexed helper, uint256 amount, uint256 fee,
                 uint8 tier,            // 1 = phone approved, 2 = server alone
                 uint256 shortfall,     // USDC bought, 0 if none
                 uint256 spentIn);      // WETH wei or tinybar sold, 0 if none
event ApprovalKeySet(bytes32 qx, bytes32 qy);
event PausedSet(bool paused);

error NotController();
error NotOwner();
error IsPaused();
error BadApproval();
error FeeTooHigh();
error OverCap(uint8 which);       // 1 per task, 2 per day, 3 per week
error HelperMismatch();           // Sepolia: the name does not resolve to t.helper
error PriceAboveLimit();          // the swap would need more than t.maxIn

// hooks
function _helperAddress(TaskRequest calldata t) internal view virtual returns (address);
function _buyShortfall(uint256 shortfall, uint256 maxIn) internal virtual returns (uint256 spentIn);
```

### What `fundTask` does, in order

1. Revert `NotController` unless `msg.sender == controller`. Revert `IsPaused` if paused.
2. **Tier.** `phoneApproval.length == 0` means the server tier. Otherwise it must be exactly 64 bytes, `r ‖ s`, and `P256.verify(approvalDigest(t), r, s, qx, qy)` must be true, or revert `BadApproval`. A valid approval increments `approvalNonce`. No approval key set and a non-empty approval also reverts `BadApproval`.
3. **Caps.** Let `x = t.amount + t.fee`. Revert `FeeTooHigh` if `t.fee > maxFee`. Day index is `block.timestamp / 1 days`, week index is `block.timestamp / 7 days`.
   - Phone tier: `x <= phone.perTask`, `day + x <= phone.perDay`, `week + x <= phone.perWeek`.
   - Server tier: `x <= server.perTask`, `serverDay + x <= server.perDay`, `serverWeek + x <= server.perWeek`, and the phone tier's day and week limits as well.
   - Both tiers add `x` to `day` and `week`. The server tier also adds it to `serverDay` and `serverWeek`.
4. **Helper.** `address helper = _helperAddress(t)`. Sepolia resolves `t.helperName` through the ENS Universal Resolver and reverts `HelperMismatch` unless it equals `t.helper`. Hedera returns `t.helper`. Zero reverts.
5. **Shortfall.** If the vault's USDC balance is below `x`, call `_buyShortfall(x - balance, t.maxIn)`. It must buy exactly the shortfall, spend at most `maxIn`, and revert `PriceAboveLimit` otherwise.
6. **Escrow.** Approve the escrow for `x` and call `escrow.open(t.taskId, helper, t.helperName, t.amount, t.fee, t.deadline)`.
7. Emit `TaskFunded`.

### The phone approval message

The phone signs a 352-byte message: eleven 32-byte big-endian fields, in this order.

| # | Field | Encoding |
|---|---|---|
| 1 | vault address | left-padded to 32 bytes |
| 2 | chain id | uint256 |
| 3 | approval nonce | uint256 |
| 4 | action | uint256, always 1 |
| 5 | taskId | bytes32 |
| 6 | sha256 of the DNS-encoded helper name | bytes32 |
| 7 | helper address | left-padded to 32 bytes |
| 8 | amount | uint256 |
| 9 | fee | uint256 |
| 10 | deadline | uint256 |
| 11 | maxIn | uint256 |

`approvalDigest(t) = sha256(message)`. The signature is ECDSA P-256 over that digest. Apple's CryptoKit signs the 352-byte message directly, because `signature(for:)` applies SHA-256 itself, and returns `r ‖ s` as `rawRepresentation`. The public key's `rawRepresentation` is `x ‖ y`.

OpenZeppelin's `P256.verify` rejects a signature whose `s` is above half the curve order (checked in the v5.7.0 source). CryptoKit does not normalise. **The Worker replaces `s` with `n - s` when `s > n/2`** before sending. `n = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551`.

The base calls an internal `_verifyP256`, which is `P256.verify` by default (the chain's precompile, then the Solidity fallback). **The Hedera vault overrides it with `P256.verifySolidity`.** Hedera has no precompile, and a call to the precompile's address (`0x100`) uses up all the gas it is given there, so the fallback is never reached. Found live on 6 December 2026; see `chain/hedera/NOTES.md`.

### HeldVaultSepolia

```solidity
constructor(address owner, address controller, address escrow, address usdc,
            Caps memory phoneCaps, Caps memory serverCaps, uint256 maxFee,
            address weth, address swapRouter02, uint24 poolFee, address universalResolver);
```

- `_buyShortfall`: `exactOutputSingle` on SwapRouter02 with `tokenIn = weth`, `tokenOut = usdc`, `fee = poolFee`, `recipient = address(this)`, `amountOut = shortfall`, `amountInMaximum = maxIn`, `sqrtPriceLimitX96 = 0`. SwapRouter02's struct has no deadline field.
- `_helperAddress`: `universalResolver.resolve(t.helperName, abi.encodeWithSelector(0x3b3b57de, namehash))`, decoded as an address. The exact call is in the research notes. If this cannot be made to work in 15 minutes, return `t.helper` and say so in your report.
- The vault holds WETH, not ETH.

### HeldVaultHedera

```solidity
constructor(address owner, address controller, address escrow, address usdc,
            Caps memory phoneCaps, Caps memory serverCaps, uint256 maxFee,
            address whbarToken, address saucerV1Router);

function setup() external;      // anyone, once: IHRC719(usdc).associate(), result ignored
receive() external payable;     // the router refunds unused HBAR
```

- `_buyShortfall`: `getAmountsIn(shortfall, [whbarToken, usdc])`, revert `PriceAboveLimit` if `amounts[0] > maxIn`, then `swapETHForExactTokens{value: maxIn}(shortfall, path, address(this), block.timestamp + 300)`. `spentIn` is `amounts[0]`.
- `maxIn`, `msg.value` and `address(this).balance` are in **tinybar** (8 decimals) inside the contract.
- The vault holds HBAR natively.

## Deployment files

Each deploy script writes one of these. The Worker imports them.

`contracts/deployments/sepolia.json` and `contracts/deployments/hedera-testnet.json`:

```json
{
  "chainId": 11155111,
  "escrow": "0x…",
  "vaults": { "phone": "0x…", "board": "0x…" },
  "usdc": "0x…",
  "deployedAt": "2026-12-06T08:00:00Z",
  "txs": { "escrow": "0x…", "phoneVault": "0x…", "boardVault": "0x…" }
}
```

Every vault is deployed with `owner` = key 9 and `controller` = key 1. Caps and funding amounts are in `constants.json`.

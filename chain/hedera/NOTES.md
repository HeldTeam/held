# Hedera testnet notes (Hedera lane, 6 Dec 2026)

Everything below was run live on Hedera testnet (chain 296) unless marked **believed**.
RPC `https://testnet.hashio.io/api`, mirror `https://testnet.mirrornode.hedera.com/api/v1`.

## What is deployed

| What | EVM address | Hedera id | HashScan |
|---|---|---|---|
| HeldEscrow (real) | `0xf959Ab1237D7BcD93FCd18719c5b84daD371AdDB` | 0.0.11758036 | https://hashscan.io/testnet/contract/0.0.11758036 |
| HeldVaultHedera, phone | `0x47FF1342540A7886b0f38B71561f4c751907e0a6` | 0.0.11758229 | https://hashscan.io/testnet/contract/0.0.11758229 |
| HeldVaultHedera, board | `0x7235560485Ed74fC1c1F6AF7201344f596b36Cbe` | 0.0.11758230 | https://hashscan.io/testnet/contract/0.0.11758230 |
| First phone vault, replaced and emptied | `0xdCF6ac0Be78FF4E578E5c743bbDe7a1759243155` | 0.0.11758038 | phone tier ran out of gas, see below |
| First board vault, replaced and emptied | `0x917CF4371928107784aB195232cB2496a183884A` | 0.0.11758040 | same |
| Task log topic | — | 0.0.11757955 | https://hashscan.io/testnet/topic/0.0.11757955 |
| ERC-8004 agent | registry `0x8004A818BFB912233c491871b3d84c89A494BD9e`, agentId **500**, owner key 1 | — | tx `0x85e2a8a2…0568c` |
| Rehearsal escrow (all roles key 12) | `0xd032C413b920BC0A050783487192DeaAd3c16892` | 0.0.11757984 | throwaway |
| Rehearsal vault (all roles key 12) | `0x1eEFf5Da451050b59951D7C3CbE6e8f87f04f6D4` | 0.0.11757986 | throwaway |

Real roles: owner key 9, controller key 1, settler key 2, fee key 3, arbitrator key 4. Commission 1 USDC, cool-off 120 s / 300 s.
Phone vault caps: phone 150/250/250 (150/150/150 on the phone vaults deployed before 07:45 UTC on 6 December 2026), server 50/100/100 USDC. Board vault: 20/60/120 for both tiers. maxFee 10 USDC.
All three verified on Sourcify (`exact_match`), so HashScan shows the source.
`associate()` called on the escrow. `setup()` was not called on the second pair of vaults: a contract deployed through the relay accepts any token (`max_automatic_token_associations` is -1), and the first USDC transfer in went through.
Funding: phone vault **10 USDC + 22 HBAR**, board vault **4 USDC + 12 HBAR**, moved across from the first pair by the owner key with `withdraw` and `withdrawHbar` (the plan said 50 and 25 HBAR).
Keys 2, 3, 5, 6, 7, 9 each got 1 HBAR from key 12, so they exist as accounts.

Key 1 (`0.0.11757942`) and key 12 (`0.0.11757972`) are completed accounts (each signed one EVM transaction).

## The phone tier on Hedera: fixed and checked live

The fault below was in the first pair of vaults. The main session applied the patch, unskipped the test (59 pass, none skipped) and redeployed both vaults with `HederaDeploy.s.sol:RedeployVaults` (2,199,248 gas each). Both are `exact_match` on Sourcify.

Checked live on the new phone vault with a throwaway P-256 key:

| Step | Tx | Gas used |
|---|---|---|
| `setApprovalKey` (owner, key 9) | `0x26a4977685cf6a032fc5790b53ea75c2681edd69c098fae6e85aa0a4ef76d7c5` | 67,968 |
| **`fundTask`, phone tier, 1 + 1 USDC, no swap** (controller, key 1) | `0x7640219c0d3d0e7cc1e695c8e4417ab5ea94e2aaf5445c3d773746f2c316e609` | **1,244,539** |
| `proposeRefund` of that task (settler, key 2) | `0xb8638de87088bf3e6dc17407e21319303b48219f7766e5d6049535f29aa0813a` | 28,786 |

So the Solidity-only check costs about 950k gas more than the server tier. A phone-approved `fundTask` that also swaps should be sent with a gas limit of 3,500,000 (**believed** about 2.1M used: 1.24M measured here plus about 0.85M for the swap).

### What went wrong the first time

On Hedera a `STATICCALL` to `0x100` (the RIP-7212 address, Hedera id 0.0.256) **burns all the gas it is given** and returns empty.
OpenZeppelin's `P256.verify` calls `staticcall(gas(), 0x100, …)` up to twice before its Solidity fallback, so the fallback never has gas.
Live: phone-tier `fundTask` on the rehearsal vault, `0xf16e99105e5b516945d90872b309704cde683835ff002e568414ad5b7220b948`, ran out of gas at 1,500,000.
The mirror node's `/contracts/results/{hash}/actions` shows the 0.0.256 call using 1,437,360 of 1,442,304 gas.

Fix (checked in a scratch copy: all 29 base tests and 12 Hedera tests pass, including a phone-tier test with `0x100` set to `INVALID`):
`chain/hedera/p256-hook.patch`. `HeldVaultBase` gets a virtual `_verifyP256` and `HeldVaultHedera` overrides it with `P256.verifySolidity`.
Then remove `vm.skip(true)` in `contracts/test/HeldVaultHedera.t.sol` and redeploy the two Hedera vaults. Allow about 15 HBAR on key 12 (deploys ~8 HBAR, `setup()` ~2.7 HBAR, plus the funding).
The server tier was never affected.

## The swap (step 1, from a plain key)

```sh
set -a; . ./.env; set +a
RPC=https://testnet.hashio.io/api
ROUTER=0x0000000000000000000000000000000000004b40   # SaucerSwap V1 RouterV3 0.0.19264
PATH_='[0x0000000000000000000000000000000000003ad2,0x0000000000000000000000000000000000001549]'  # WHBAR token, USDC 0.0.5449
# quote: amounts[0] is TINYBAR (8 dp)
cast call $ROUTER "getAmountsIn(uint256,address[])(uint256[])" 16000000 "$PATH_" --rpc-url $RPC
#   -> [663694335, 16000000]  = 6.63694335 HBAR for exactly 16 USDC
MAXIN=$((663694335*102/100))          # +2 %
VALUE=${MAXIN}0000000000              # the transaction's value is in WEIBAR (18 dp): tinybar * 1e10
cast send $ROUTER "swapETHForExactTokens(uint256,address[],address,uint256)" 16000000 "$PATH_" <to> $(( $(date +%s)+300 )) \
  --value $VALUE --mnemonic "$DEMO_MNEMONIC" --mnemonic-index 12 --rpc-url $RPC --gas-limit 1000000
```

Tx `0x5ff8c37e598058fe2e6b534aefe7b594079910c72cc8d99a38bb6d4634b9474c`: received exactly 16.000000 USDC. Swap 6.6369 HBAR. Gas 855,366, about 1.49 HBAR, so the total was 8.125 HBAR. The router refunded the unused part of `maxIn` in the same call.
https://hashscan.io/testnet/transaction/0x5ff8c37e598058fe2e6b534aefe7b594079910c72cc8d99a38bb6d4634b9474c

## The rehearsal (step 4), all live, all in the vault + escrow

| Step | Tx | Gas used |
|---|---|---|
| Deploy escrow | `0x06df9630…36e09` | 1,178,882 |
| Deploy vault | `0xa8625a8b…edb3f` | 2,267,573 |
| `vault.setup()` (HIP-719 associate) | `0x0508e24f…e5388` | 754,483 |
| `escrow.associate()` | `0x5682b4d9…829cc1` | 732,266 |
| USDC `transfer` 6 → vault (EOA) | `0xe699c8b9…9d8bd` | 36,880 |
| 15 HBAR → vault (`cast send --value 15ether`) | `0xd5340342…af7c1` | 21,055 |
| **`fundTask` server tier, 8 + 2 USDC, 4 USDC shortfall bought on SaucerSwap, task opened in escrow, one tx** | `0x84af5715416afd92f6bc38c6d503a254b09d6b3801c3a87692c534df265960c4` | **1,156,538** |
| `reportDone` | `0xd6a4265b…b30ac` | 53,331 |
| `proposeRelease(checked=true)` | `0x31c2384b…d2f27` | 29,406 |
| `settle` too early (correct revert) | `0xfd5827a7…051fb` | 24,476 |
| `settle` after 120 s | `0xe36e1b776c3d49e23ded25f8fd9909568e99b8754814f942b1995f1270cc58e9` | 72,672 |
| **Over-cap `fundTask` (45 + 10 > 50): reverted `OverCap(1)`** | `0xe65595204cf985385d5d6149f38c22f6cbab5f77990a7a0e2d6e302978f8c9cd` | 31,153 |
| `withdrawHbar` (owner) | `0x354a142e…1969c` | 30,391 |

The `fundTask` quote was 165,934,081 tinybar (1.659 HBAR) for 4 USDC, with maxIn +2 %. The vault went from 15 HBAR to 13.3407 HBAR: only the quote was spent and the refund stayed in the vault. The escrow held 10 USDC. Settle paid 9 USDC to the helper and 1 to the fee address.
**`transferFrom` from the vault to the escrow works on the Token Service token.** No `HeldEscrowHedera` was needed.

Script: `contracts/script/hedera/rehearse.sh <escrow> <vault> setup|fund|task|done|propose|settle|overcap|recover`.
Deploy: `forge script script/hedera/HederaDeploy.s.sol:DeployHedera --rpc-url hedera_testnet --broadcast --slow` (from `contracts/`, with `.env` loaded). It worked without `--legacy`.
Note that `forge` on this Mac's PATH is Laravel Forge. Use `~/.foundry/bin/forge`.

## For the Backend lane's viem client

**Units**
- `vault.quote(uint256 usdcOut) → tinybar` is a view on the vault. Or call the router's `getAmountsIn(usdcOut, [WHBAR 0x…3aD2, USDC 0x…1549])[0]` directly. Both are in tinybar.
- `TaskRequest.maxIn` is in **tinybar**: quote × 1.02. Never `parseEther` it.
- A transaction's `value` (viem `parseEther("15")`) and `eth_getBalance` are in **weibar** (18 dp). 1 tinybar = 1e10 weibar.
- `TaskFunded.spentIn` is in tinybar. Format with 8 decimals.

**Gas limits that worked** (only gas used is charged):

| Call | Limit to send | Measured |
|---|---|---|
| `fundTask`, server tier, with swap | 2,000,000 | 1,156,538 |
| `fundTask`, server tier, no swap | 1,000,000 | **believed** ~300k (swap part is ~850k) |
| `fundTask`, phone tier, no swap | 2,500,000 | **1,244,539** |
| `fundTask`, phone tier, with swap | 3,500,000 | **believed** ~2.1M |
| `reportDone` | 200,000 | 53,331 |
| `proposeRelease` / `proposeRefund` | 200,000 | 29,406 |
| `settle` | 300,000 | 72,672 |
| HBAR to a brand-new EVM address (lazy account creation) | 800,000 | **607,857** |
| ERC-8004 `register(string)` | 400,000 | 177,888 |

**The relay checks the balance against gasLimit × maxFeePerGas before it sends.** The base fee is 1,740 gwei (174 tinybar/gas). viem and cast set maxFee to about 2× that, so a 2M-gas `fundTask` needs about **7.3 HBAR** on key 1, or about 3.5 HBAR with `type: "legacy"` and `gasPrice` = `eth_gasPrice`. Below that the RPC answers `-32000 Insufficient funds for transfer` and nothing is sent.

**Gas cost:** about 174 tinybar per gas. `fundTask` with a swap is about 2 HBAR of gas on top of the HBAR swapped.

**How a revert shows up**
- With an explicit gas limit the transaction is mined: the receipt has `status: "reverted"` (`0x0`) and `gasUsed` is charged. viem's `waitForTransactionReceipt` returns it and does not throw. Check `receipt.status`.
- `eth_estimateGas` / `simulateContract` fails with JSON-RPC error **code 3**, `"execution reverted: CONTRACT_REVERT_EXECUTED"`, and `data` holding the custom error. For example `0xbed0bbcc…01` is `OverCap(1)`, and viem decodes it with the vault's ABI. Simulate first to get the reason without paying for it.
- Mirror node: `GET /api/v1/contracts/results/{hash}` → `result: "CONTRACT_REVERT_EXECUTED"`, `error_message` = the revert data (or `"INSUFFICIENT_GAS"`). `/actions` gives the call trace.
- Out of gas: the receipt shows `status 0x0` and `gasUsed == gasLimit`, and the mirror node shows `result: "INSUFFICIENT_GAS"`.

**HashScan URL forms**
- Transaction: `https://hashscan.io/testnet/transaction/<0x hash>` (the EVM hash works), or `/transaction/<0.0.x@seconds.nanos>` for native ones such as topic messages.
- Contract: `https://hashscan.io/testnet/contract/0.0.N` (`/address/0x…` also works). Account: `/account/0.0.N`. Topic: `/topic/0.0.11757955`. Token: `/token/0.0.5449`.
- Mirror lookups: `GET /api/v1/accounts/0x<evm>` → `.account` (`0.0.N`). `GET /api/v1/contracts/0x<evm>` → `.contract_id`.

## The task log in the Worker (step 2)

`backend/src/log/index.ts` exports `submitEntry`, `readEntries` (frozen in shared/api.md), plus `encodeEntry` and `MIRROR`.
- **The SDK submits from workerd.** `chain/hedera/worker-probe/` is run with `wrangler dev` (backend's wrangler 4.171, `nodejs_compat`). `GET /submit?topic=0.0.11757955` returned `ok: true, sequence: 1` in 2.5 s, receipt included, and `/read` decoded it back from the mirror node. The only workaround needed was `shim.ts` (`globalThis.window ??= globalThis`), imported first. The SDK is also loaded with a dynamic `import()`, so in simulate mode it never loads. No bun patch and no drain script were needed. Not yet tried on a deployed Worker (believed the same: it is the same runtime).
- The operator is key 1, derived in the Worker from `DEMO_MNEMONIC` (index 1). Its account id is looked up on the mirror node once per isolate.
- `submitEntry` keeps only the known fields in a fixed order, cuts `reason` to 240 characters, shortens it further and then drops `facts` if the entry is still over 1,000 bytes, and rejects a bad `task`, `step`, `at`, `rail` or `tier`. It submits once. If it throws after the submit starts, it polls the mirror node for about 12 s for an identical message and returns `ok: true` with the sequence number if it finds one. **It never retries.** It takes about 2.5 s with the receipt, so call it with `ctx.waitUntil` or after the step.
- `SIMULATE === "1"` or an empty `LOG_TOPIC_ID` keeps entries in module memory (per isolate, lost on restart).
- Set `LOG_TOPIC_ID = "0.0.11757955"` in `backend/wrangler.jsonc` vars.
- `readEntries` returns the newest first, `consensusAt` from the network timestamp, and skips anything that is not a v1 JSON entry.

## Identity (step 6)

`register(string)` (selector `0xf2c298be`) exists on the registry's implementation (`getVersion()` = "2.0.0"; `register()` and `register(string,(string,bytes)[])` also exist).
Registered by key 1: **agentId 500**, tx `0x85e2a8a27450730f0177a74a6fc1db1a9d0cf809259fb2866fa15a525af0568c`.
**The URI is a placeholder**: `https://held.invalid/.well-known/agent-registration.json`. When the Worker is deployed, key 1 runs:
```sh
cast send 0x8004A818BFB912233c491871b3d84c89A494BD9e "setAgentURI(uint256,string)" 500 "<worker url>/.well-known/agent-registration.json" \
  --mnemonic "$DEMO_MNEMONIC" --mnemonic-index 1 --rpc-url https://testnet.hashio.io/api --gas-limit 300000
```
(`setAgentURI` is in the bytecode. The call has not been sent.) Check with `tokenURI(500)`.

## Surprises

1. `0x100` burns all forwarded gas on Hedera, so `P256.verify` is unusable. See above.
2. Sending HBAR to a new EVM address costs about 608k gas (about 1 HBAR) because it creates the account.
3. The relay's balance precheck uses gasLimit × maxFee, so with EIP-1559 pricing a key needs about 2× the gas cost up front.
4. Association costs about 750k gas (about 1.3 HBAR) per contract. Relay-deployed contracts already auto-associate, so it is optional but harmless.
5. Gas is about 174 tinybar per unit. A deploy of the vault is about 4 HBAR.
6. The rest behaved like plain EVM: HTS `transferFrom`, router refunds through `receive()`, custom errors, `block.timestamp`.

## Possible queue drain (not needed)

Not built, because the SDK works in workerd. If the deployed Worker ever fails to submit, the fallback would be `GET /v1/market/log?queued=1` → `{ "entries": [{ "id": "…", "entry": LogEntry }] }`, then a bun script submits each and posts `{ "ids": [...] }` back to mark them sent.

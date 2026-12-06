# 03 · Crypto stack feasibility (Sepolia, ~4-hour build)

Researched 6 December 2026 (local 11:00 IST). Live checks used `cast` 1.9.0 against `https://ethereum-sepolia-rpc.publicnode.com` (Sepolia block ≈ 12.28M, chain id 11155111). No transactions were sent and no keys were created.

**Labels used on every address**
- **verified on-chain**: I called the contract on Sepolia and it returned the expected data (not just "code exists").
- **code present**: `cast codesize` > 0 and the address matches the official source; no functional call made.
- **from official docs**: taken from the vendor's own docs or repository; not called.
- **unverified**: from memory or a secondary source.

## Summary of verdicts

| | Topic | Verdict |
|---|---|---|
| A | Bloxchain governed account | **Do not use as the core wallet for a 4-hour build.** It is deployed on Sepolia and works, but it is heavy, its official account has a 1-day minimum time-lock, and it has no spending caps. Build a small custom vault instead. Bloxchain is an optional stretch goal. |
| B | Uniswap on Sepolia | **Works as planned.** v3 WETH/USDC pools exist at all four fee tiers with deep liquidity. A 30 USDC exact-output quote returned 0.000642 WETH. |
| C | ENS on Sepolia | **Works with changes.** Sepolia now runs **ENSv2** (since 1 Oct 2026). The old ENSv1 addresses (NameWrapper, PublicResolver, ETHRegistrarController) are legacy. Registration is paid in USDC (Circle's USDC is accepted) and commit-reveal takes 60 s. |
| D | Signing from native Swift | **Works with changes. Stay native Swift.** Use a Secure Enclave P-256 key through CryptoKit, verified on-chain with the P-256 precompile at `0x…0100` (live on Sepolia). A Worker relays the signed intent and pays gas. No third-party Swift crypto library is needed. |
| E | Sepolia practicalities | **Works as planned.** publicnode, Tenderly gateway, 1rpc and thirdweb respond. drpc (free tier), rpc.sepolia.org and Blast do not. Gas is close to zero: base fee ≈ 0.00013 gwei. |

---

## A. Bloxchain Protocol

**Verdict: do not use as the core wallet in a 4-hour build. Use a ~150-line custom `HeldVault` that has a single-function agent allow-list, caps and a 2-minute time-lock. Add Bloxchain only as a stretch goal.**

### What it is
- Repository: [PracticalParticle/Bloxchain-Protocol](https://github.com/PracticalParticle/Bloxchain-Protocol), created March 2025, last push 4 Dec 2026, 14 stars. Site: https://bloxchain.app, docs: https://docs.bloxchain.app.
- Licence: **MPL-2.0** for the core. `contracts/examples/` is excluded and each example carries its own licence.
- npm: `@bloxchain/contracts@2.0.0` and `@bloxchain/sdk@2.0.2` (published 2 Dec 2026). The SDK is an ES module whose only peer dependencies are `viem ^2.49.4` and `@bloxchain/contracts`, with `engines: node >=18.20.5`.
- Architecture: the `EngineBlox` library is a state machine of request → (time-lock) → approve, plus meta-transactions. It is composed into `SecureOwnable` (owner, broadcaster and recovery roles), `RuntimeRBAC` (dynamic roles) and `GuardController` (target whitelist and function schemas). `Account` combines all three, and `BasicAccount` is the official user account.
- Audit: Nethermind NM_0828 covers `contracts/core/` only. **`BasicAccount`, `BasicFactory` and the SDK are explicitly not covered** (`audits/README.md`).

### Deployed on Sepolia (official "CreateX catalog v1.1.0", same address on every chain)

| Contract | Address | Status |
|---|---|---|
| BasicFactory | `0xd0b7fb73518a6f02a06213c909ecb9f410c48da8` | code present (1,919 B) · from official `official-deployed-addresses.json` |
| BasicAccount (template, initialisers disabled) | `0xcd82b509a099b69e612ebc8c20bbe9f900b17402` | code present (21,053 B) |
| EngineBlox (linked library) | `0x3500b5a7b73d691b32cec7bb7346dc16e78808a3` | code present |
| SecureOwnableDefinitions | `0x45daf8a1ad56f9d6095df38e562dddcdbc2652e7` | code present |
| RuntimeRBACDefinitions | `0xebf95ea80e5a5576f49b1458babbe5694e01c895` | code present |
| GuardControllerDefinitions | `0xc3978841885f8c6f7b408b7264c63842d66d0b2c` | code present |
| CreateX | `0xba5ed099633d3b313e4d5f7bdc1305d3c28ba5ed` | code present |

### Minimal steps (from `docs/getting-started.md` and `docs/guard-controller.md`)
1. **Deploy an account.** `BasicFactory.cloneBlox(initialOwner, broadcaster, recovery, timeLockPeriodSec)` must be sent **by `initialOwner` directly from an EOA**. A relayer or sponsor cannot mint for you, and neither can a 4337 or contract caller. On Sepolia the official file says a mint used **~76.7M gas** and is sent with a 100M gas limit. Sepolia's block gas limit is 200M (verified), and at today's base fee the mint costs only about 0.00001 ETH.
   ```ts
   const f = new BasicFactory(publicClient, ownerWallet, factoryAddr, sepolia, basicFactorySendGasLimit(network))
   const r = await f.cloneBlox({ initialOwner: owner, broadcaster, recovery, timeLockPeriodSec: 86_400n }, { from: owner })
   ```
2. **Let the agent call one selector on one target.** This takes "three locks". The `GuardController` batch must whitelist the target for the selector, and must register a schema first if the selector is custom. A `RuntimeRBAC` batch then grants a role the action on that selector. Self-registered selectors need `handlerForSelectors` set to the selector itself. Meta-transactions need **two different roles**: one with `SIGN_META_REQUEST_AND_APPROVE` and one with `EXECUTE_META_REQUEST_AND_APPROVE`. Each batch is itself a governed, meta-signed operation.
3. **Time-lock a change.** Use `executeWithTimeLock(...)`, wait `timeLockPeriodSec`, then call `approveTimeLockExecution(txId)`.

### Time-lock floor
- `BasicAccount.MIN_TIME_LOCK_PERIOD = 1 days` and `MAX = 90 days` are hard-coded constants. **You cannot use 2 minutes with the official account.**
- The core only rejects 0 (`SharedValidation.validateTimeLockPeriod`). A 120 s demo therefore needs **your own `Account` subclass**. Its address will not match the catalog, it has to link the deployed libraries, and it falls outside the audit.
- **Footgun:** `approveTimeLockExecutionWithMetaTx` does **not** enforce `releaseTime` (this is by design, per the docs). Any holder of the meta-approve role pair can collapse the time-lock to zero.

### Caps
I searched the docs and contracts for daily, weekly, cap and limit features and found none. **Per-task, daily and weekly caps are not a Bloxchain feature.** You would write them anyway.

### SDK on Cloudflare Workers
It is plausible, because it is pure viem and ESM, but I did **not** test it. Workers have no `fs`, and the SDK imports JSON with `with { type: 'json' }`. Wrangler's esbuild handles that, but I have not checked it.

### Time estimate
A first working integration (mint, configure both batches, a meta-tx path, a custom short time-lock account) realistically takes **4–8 hours**. That is the whole budget. Two small public hackathon repositories built on Bloxchain were pushed on 5 Dec ([FourEyes](https://github.com/dkwhitedevil/FourEyes), [VaultDvP](https://github.com/Synaptics-Lab/VaultDvP)), which suggests a Bloxchain bounty is currently running. I have not verified that.

### Fallback (recommended): `HeldVault.sol`, built with Foundry in about 1–1.5 hours
```solidity
contract HeldVault {
  address public owner;            // phone key (P-256 pubkey) or EOA
  address public agent;            // HELD's scoped key (Worker)
  uint256 public perTaskCap; uint256 public dailyCap; uint256 public weeklyCap;
  uint256 public constant DELAY = 120; // demo; ≥1 day in prod
  struct Pending { uint256 perTask; uint256 daily; uint256 weekly; uint64 eta; }
  Pending public pending;
  // the ONLY function the agent can call:
  function fundTask(bytes32 taskId, address helper, uint256 amount, uint256 fee, uint256 maxWethIn) external onlyAgent {
    _checkAndBumpCaps(amount + fee);                 // per-task, rolling day/week buckets
    uint256 bal = USDC.balanceOf(address(this));
    if (bal < amount + fee) _swapExactOut(amount + fee - bal, maxWethIn); // Uniswap exactOutputSingle (below)
    USDC.approve(address(escrow), amount + fee);
    escrow.open(taskId, helper, amount, fee);
  }
  function proposeCaps(uint256 a, uint256 b, uint256 c) external onlyOwner { pending = Pending(a,b,c,uint64(block.timestamp + DELAY)); }
  function applyCaps() external { require(pending.eta != 0 && block.timestamp >= pending.eta); /* set caps; delete pending */ }
  // lowering caps / revoking agent: immediate, owner-only
}
```
The router address and the token pair are immutable. The agent cannot name an arbitrary target or calldata, which makes this a stronger "scoped key" than a generic allow-list. Other lightweight fallbacks are a Safe with a custom module (more setup) and ERC-7710/7715 delegations (MetaMask Delegation Framework, which needs a delegation manager deployed and a caveat enforcer for caps; I did not verify it on Sepolia). Neither is faster than the custom vault.

---

## B. Uniswap on Sepolia

**Verdict: works as planned. Use the v3 0.05% pool through SwapRouter02 `exactOutputSingle`.**

### Addresses (Ethereum Sepolia)

| Contract | Address | Status / source |
|---|---|---|
| UniswapV3Factory | `0x0227628f3F023bb0B980b67D528571c95c6DaC1c` | **verified on-chain** (`getPool` answers) · [v3 Ethereum deployments](https://github.com/Uniswap/docs/blob/main/content/protocols/v3/deployments/v3-ethereum-deployments.mdx) |
| QuoterV2 | `0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3` | **verified on-chain** (quotes returned) · official docs |
| SwapRouter02 | `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` | code present · official docs |
| NonfungiblePositionManager | `0x1238536071E1c677A632429e3655c799b22cDA52` | code present · official docs |
| UniversalRouter (v2.0) | `0x3A9D48AB9751398BbFa63ad67599Bb04e4BdF98b` | code present · docs + [universal-router/deploy-addresses/sepolia.json](https://github.com/Uniswap/universal-router/blob/main/deploy-addresses/sepolia.json) |
| UniversalRouter 2.1.2 (the one the Uniswap API uses) | `0x7E4f6c5e954Da5c61B3423D81E2277431Ac043f3` | code present · docs + API supported-chains page |
| UniversalRouter 2.1.1 | `0x7dfd4f31be6814d2906bde155c3e1b146eac1468` | from official docs |
| Permit2 | `0x000000000022D473030F116dDEE9F6B43aC78BA3` | code present · official docs |
| v4 PoolManager | `0xE03A1074c86CFeDd5C142C4F04F1a1536e203543` | code present · [v4 deployments](https://github.com/Uniswap/docs/blob/main/content/protocols/v4/deployments.mdx) |
| v4 Quoter | `0x68aFa8b853cAa7a2D40B0F6AEE5C4DbC147C8244` | code present · official docs |
| v4 StateView | `0xe1dd9c3fa50edb962e442f60dfbc432e24537e4c` | code present · official docs |
| v4 PositionManager | `0x429ba70129df741B2Ca2a85BC3A2a3328e5c09b4` | code present · official docs |
| v2 Factory / Router02 | `0xF62c03E08ada871A0bEb309762E260a7a6a880E6` / `0xeE567Fe1712Faf6149d80dA1E6934E354124CfE3` | code present · [v2 deployments](https://github.com/Uniswap/docs/blob/main/content/protocols/v2/deployments.mdx) |
| USDC (Circle) | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | **verified on-chain** (symbol USDC, 6 decimals) |
| WETH | `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14` | **verified on-chain** (symbol WETH) · listed as Sepolia WETH in the Uniswap docs |

The v3 doc lists no plain `SwapRouter` or `Quoter` (v1) on Sepolia, so use SwapRouter02 and QuoterV2.

### Live pool check (v3, USDC is token0)

| Fee | Pool | In-range liquidity | USDC held | WETH held | Tick |
|---|---|---|---|---|---|
| 100 (0.01%) | `0xFeEd501c2B21D315F04946F85fC6416B640240b5` | 8.80e14 | 524,132 | 3.43 | 168792 |
| **500 (0.05%)** | `0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1` | 1.33e16 | **54,201,139** | 101.1 | 168795 |
| 3000 (0.3%) | `0x6Ce0896eAE6D4BD668fDe41BB784548fb8F59b50` | 8.81e15 | 3,855,525 | 54.8 | 168765 |
| 10000 (1%) | `0x6418EEC70f50913ff0d756B48d32Ce7C02b47C47` | 4.39e17 | 37,819,273 | 1,061 | 168705 |

All four pools: **verified on-chain**.

**Price note:** the test price is about **1 WETH ≈ 46,000 USDC** (1 WETH → 46,014.7 USDC quoted at 0.05%). It is not a market price, but it is consistent across the tiers.

**Sample quote, buying exactly 30 USDC** with `QuoterV2.quoteExactOutputSingle`:
- 0.01%: 0.000641873 WETH
- **0.05%: 0.000642234 WETH** (about 115k gas)
- 0.3%: 0.000641916 WETH
- 1%: 0.000642519 WETH

Buying 1,000 USDC at 0.05% costs 0.021415 WETH, so slippage at demo sizes is effectively nil.

```bash
cast call 0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3 \
 'quoteExactOutputSingle((address,address,uint256,uint24,uint160))(uint256,uint160,uint32,uint256)' \
 "(0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14,0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238,30000000,500,0)"
```

### Exact-output swap from the smart wallet (SwapRouter02, which has no deadline field)
```solidity
interface ISwapRouter02 {
  struct ExactOutputSingleParams { address tokenIn; address tokenOut; uint24 fee; address recipient;
    uint256 amountOut; uint256 amountInMaximum; uint160 sqrtPriceLimitX96; }
  function exactOutputSingle(ExactOutputSingleParams calldata) external payable returns (uint256 amountIn);
}
// inside HeldVault._swapExactOut(shortfall, maxWethIn):
WETH.approve(ROUTER, maxWethIn);
ROUTER.exactOutputSingle(ISwapRouter02.ExactOutputSingleParams({
  tokenIn: WETH, tokenOut: USDC, fee: 500, recipient: address(this),
  amountOut: shortfall, amountInMaximum: maxWethIn, sqrtPriceLimitX96: 0 }));
WETH.approve(ROUTER, 0);
```
Selector: `exactOutputSingle((address,address,uint24,address,uint256,uint256,uint160))`. The Worker computes `maxWethIn` as the QuoterV2 quote plus 1–2% and passes it to `fundTask`. An exact-output swap leaves no dust in USDC; unused WETH stays in the wallet.

**Uniswap Trading API:** the [supported-chains page](https://developers.uniswap.org/docs/trading/swapping-api/supported-chains) lists Ethereum Sepolia (11155111) with UniversalRouter `0x7E4f…43f3`. It needs an API key, and its output is UniversalRouter calldata, which is harder to constrain on-chain. **Skip it.** The direct router call is simpler and fits the "one function" story.

**No pool fix needed.** If a pool ever drains, create one with NonfungiblePositionManager `createAndInitializePoolIfNecessary` + `mint`, then seed it with about 0.01 WETH and 500 USDC.

**Cheapest test USDC:** wrap Sepolia ETH with `WETH.deposit()` and swap it in these pools. At this test price, 0.01 WETH buys about 460 USDC.

**Time:** 30–45 minutes, including a Foundry fork test (`forge test --fork-url $SEPOLIA`).

---

## C. ENS on Sepolia

**Verdict: works with changes. Sepolia now runs ENSv2, so do not use the ENSv1 NameWrapper, PublicResolver or ETHRegistrarController flow.** Register one `.eth` name. Deploy your own PermissionedResolver. Put helper and agent subnames in it as resolver records via wildcard, which needs no subname tokens. Read them with viem's built-in ENS functions.

The [ENS deployments page](https://github.com/ensdomains/docs/blob/master/src/pages/learn/deployments.mdx) says:
- "Sepolia runs the ENSv2 contracts: the Universal Resolver and the ENS apps for Sepolia resolve through this deployment."
- The ENSv1 Sepolia contracts "still exist … but are no longer in use."

The deployment is dated 2026-10-01 ([contracts-v2 sepolia.md @ 5026725](https://github.com/ensdomains/contracts-v2/blob/5026725d2a927f84de3a3a34b5bfe6cb92ae7cbb/contracts/docs/addresses/sepolia.md)).

### Addresses (ENSv2 Sepolia)

| Contract | Address | Status |
|---|---|---|
| Universal Resolver proxy (same address on mainnet; libraries ship it, so don't hard-code it) | `0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe` | **verified on-chain**: `cast resolve-name ur.integration-tests.eth` returned `0x2222…2222`, the ENSv2-ready answer |
| UniversalResolverV2 (implementation) | `0x24e1d8e068620b647ca097f961a61055f4f42d72` | code present · official |
| ETHRegistrar (replaces ETHRegistrarController) | `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3` | **verified on-chain** (see the parameters below) |
| ETHRegistry (the `.eth` PermissionedRegistry; holds `setResolver` / `setSubregistry`) | `0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4` | code present · official |
| RootRegistry | `0xb458d6a3a77919449d03e7a6903c26827c1ec43f` | code present · official |
| VerifiableFactory (deploys your resolver proxy) | `0xda70306c98e97ece36f997a21368e53298572991` | code present · official |
| PermissionedResolverImpl | `0x115eb53f0c60696633855f90b138178fb40b2b2c` | code present · official |
| PublicResolverV2 | `0xdc4a563d00f5c3012b699794eb9e13a561be386f` | code present · official (not needed for this flow) |
| UserRegistryImpl (only for token subnames) | `0x0822d199699f0a9d378617817a1439663234a126` | code present · official |
| StandardRentPriceOracle | `0x8196665D4ca7488B6474a9EC8E7d2719FB42263A` | **verified on-chain** (returned by `rentPriceOracle()`) |
| MockUSDC (free `mint`, accepted for payment) | `0x240b0316df57887dbbe58b586508b19e633a14aa` | **verified on-chain**: `isPaymentToken` = true |
| Legacy ENSv1 registry | `0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e` | code present; legacy, **do not build on it** |

Registrar parameters checked live on `0xf633…a3d3`:
- `MIN_COMMITMENT_AGE` = **60 s**; `MAX_COMMITMENT_AGE` = 86,400 s.
- `MIN_REGISTER_DURATION` = **2,419,200 s (28 days)**.
- Payment tokens: **Circle USDC `0x1c7D…7238` is accepted** (`isPaymentToken` true), as are MockUSDC and MockDAI `0xf6fac8…572b`. The docs' readiness page also names a "test USDC" `0x16f9…8e` and a test DAI `0x2780…664`; both returned **false**, so that page is stale.
- Price for a 13-character label: **8.000021 USDC for one year, or 0.6137 USDC for 28 days**, with no premium.

### Steps and calls
Below, `$PK` is a throwaway deployer key. Names use the placeholder label `heldagent`.

1. **Deploy a PermissionedResolver** through `VerifiableFactory.deployProxy(impl, salt, initData)`:
   - salt = `keccak256(abi.encode(keccak256("OwnedResolver"), owner, 0))`
   - `initData = initialize([(owner, ALL_ROLES)], [])`
   - `ALL_ROLES = 0x1111…1111` (64 hex ones)
   - Read the address from the `ProxyDeployed` event.

   This is the viem snippet from the [verifiable-factory docs](https://github.com/ensdomains/docs/blob/master/src/pages/ensv2/verifiable-factory.mdx) with `sepolia` in place of `mainnet`.
2. **Commit, wait 60 s, register:**
   ```bash
   REG=0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3; USDC=0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238
   C=$(cast call $REG 'makeCommitment(string,address,bytes32,address,address,uint64,bytes32)(bytes32)' heldagent $OWNER $SECRET 0x0000000000000000000000000000000000000000 $RESOLVER 2419200 0x$(printf '0%.0s' {1..64}))
   cast send $REG 'commit(bytes32)' $C --private-key $PK
   # wait ≥60 s
   cast send $USDC 'approve(address,uint256)' $REG 1000000 --private-key $PK
   cast send $REG 'register(string,address,bytes32,address,address,uint64,address,bytes32)' heldagent $OWNER $SECRET 0x0000000000000000000000000000000000000000 $RESOLVER 2419200 $USDC 0x$(printf '0%.0s' {1..64}) --private-key $PK
   ```
3. **Helper subnames as resolver records.** No registry or token is needed; the Universal Resolver reaches them by ENSIP-10 wildcard. One `multicall` per helper on your resolver:
   ```ts
   const abi = parseAbi(['function setAddress(bytes name, uint256 coinType, bytes addressBytes)',
     'function setText(bytes name, string key, string value)', 'function multicall(bytes[] data) returns (bytes[])'])
   const dns = toHex(packetToBytes(normalize('alice.heldagent.eth')))
   await wallet.writeContract({ address: resolver, abi, functionName: 'multicall', args: [[
     encodeFunctionData({ abi, functionName: 'setAddress', args: [dns, 60n, payout] }),
     encodeFunctionData({ abi, functionName: 'setText', args: [dns, 'held.pay', 'USDC'] }),
     encodeFunctionData({ abi, functionName: 'setText', args: [dns, 'held.bid', 'https://…/bid'] }),
     encodeFunctionData({ abi, functionName: 'setText', args: [dns, 'held.skills', 'plumbing,moving'] }),
     encodeFunctionData({ abi, functionName: 'setText', args: [dns, 'held.record', '{"done":12,"disputes":0}'] }),
   ]]})
   ```
   Note that the ENSv2 setters take **DNS-encoded names**, whereas ENSv1 setters took namehashes. Give the agent its own name the same way, for example `agent.heldagent.eth`. If helpers must own and edit their own names, use UserRegistry with `setSubregistry` instead; that costs about 1 more hour.
4. **Resolve from a Worker** with viem ≥ 2.35.0, the ENSv2-ready minimum per [ENSv2 readiness](https://github.com/ensdomains/docs/blob/master/src/pages/web/ensv2-readiness.mdx):
   ```ts
   const c = createPublicClient({ chain: sepolia, transport: http('https://ethereum-sepolia-rpc.publicnode.com') })
   const addr = await c.getEnsAddress({ name: normalize('alice.heldagent.eth') })
   const bid  = await c.getEnsText({ name: normalize('alice.heldagent.eth'), key: 'held.bid' })
   ```
5. **Resolve from Swift.** No Swift library is listed as ENSv2-ready. Either let the Worker resolve and return JSON (recommended), or `eth_call` the UR proxy `resolve(bytes name, bytes data) returns (bytes, address)` with `data = text(namehash, key)`. That second route needs keccak in Swift for the namehash, which is one more reason to keep it server-side.

**Time:** about 1–1.5 hours: deploy the resolver, a 60 s commit, register, write records for 3–5 helpers, and resolve.

### Offchain or L2 alternatives
CCIP-Read on a Worker, Durin, NameStone and Namespace give gasless subnames. For a hackathon, on-chain records on Sepolia are **stronger**, because judges can verify them and nothing is hard-coded. They are now also fast, with a 60 s commit and cents in USDC. Use an offchain gateway only if you need hundreds of helpers. I did not check whether Durin, NameStone or Namespace support ENSv2 Sepolia today.

### ENS prize rules (secondary source)
The ETHGlobal New York 2026 ENS page, as summarised by search, says:
- ENS must be **central to identity or discoverability, not cosmetic** (credentials in text records and subnames as access are explicitly suggested).
- The demo must be functional, with **no hard-coded values**.
- You need a video or live demo.
- A "pool" prize requires code written specifically for ENS.

Check the current event's page.

### Agent identity conventions
- **ENSIP-25** (status: draft, [ensips/25.md](https://github.com/ensdomains/ensips/blob/master/ensips/25.md)): text key `agent-registration[<ERC-7930 registry>][<agentId>]` with value `"1"`. Verification is bidirectional: the registry entry names the ENS name, and the ENS name holds this record.
- **ENSIP-26** extends the `agent-*` key namespace (not read in detail).
- **ERC-8004 on Sepolia:** IdentityRegistry `0x8004A818BFB912233c491871b3d84c89A494BD9e` is **verified on-chain** (`name()` = "AgentIdentity", `getVersion()` = "2.0.0"). `0x8004B663056A597Dffe9eCcC1965A193B7388713` also reports version 2.0.0 and is probably the reputation registry, but that is unverified. The mainnet address `0x8004A169…a432` has no code on Sepolia.
- ERC-7930 form of the Sepolia registry, derived by hand from the spec's mainnet example and unverified with a tool: `0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e`.

---

## D. Signing and sending from native Swift

**Verdict: Swift is workable, and React Native would not save meaningful time. Recommended: option 3 plus option 2.** The phone holds a **Secure Enclave P-256 key** (CryptoKit, no dependencies) and signs an intent. A Worker relays it and pays gas. `HeldVault` verifies the signature with the **P-256 precompile**.

### Option 3: Secure Enclave P-256 with the on-chain precompile (recommended)
- **Precompile live on Sepolia at `0x0000000000000000000000000000000000000100`.** Verified on-chain: a valid go-ethereum `p256Verify` test vector returned `…0001`, and `eth_estimateGas` was 25,581. This is EIP-7951 (Fusaka).
- Swift side: CryptoKit only.
  - `SecureEnclave.P256.Signing.PrivateKey()` creates the key.
  - `publicKey.x963Representation` is `04‖x‖y`; register x and y in the vault.
  - `sig.rawRepresentation` is `r‖s` (64 bytes).
- **To avoid keccak or ABI libraries in Swift**, have the contract hash with **SHA-256** over fixed-width fields. CryptoKit signs `SHA256(message)` internally, and Solidity has `sha256`.
  ```swift
  import CryptoKit
  let key = try SecureEnclave.P256.Signing.PrivateKey()         // persist key.dataRepresentation in Keychain
  func word(_ v: UInt64) -> Data { var d = Data(count: 24); withUnsafeBytes(of: v.bigEndian) { d.append(contentsOf: $0) }; return d }
  let msg = vaultAddr32 + word(chainId) + word(nonce) + word(action) + taskId32 + word(deadline) // 32-byte words
  let sig = try key.signature(for: msg)                         // ECDSA over SHA256(msg)
  // POST { msg, r: sig.rawRepresentation[0..<32], s: sig.rawRepresentation[32..<64] } to the Worker
  ```
  ```solidity
  bytes32 h = sha256(abi.encode(address(this), block.chainid, nonce, action, taskId, deadline));
  (bool ok, bytes memory out) = address(0x100).staticcall(abi.encode(h, r, s, pubX, pubY));
  require(ok && out.length == 32 && abi.decode(out, (uint256)) == 1, "bad sig"); nonce++;
  ```
  Treat `abi.encode` of `address` as left-padded to 32 bytes. Use a nonce, chain id and deadline for replay protection. P-256 signatures are malleable, but that does not matter with a nonce.
- Verifier libraries are only needed as fallbacks on chains without the precompile. Examples are OpenZeppelin `P256.sol`, which is audited with OZ and tries the precompile first, and daimo-eth/p256-verifier. I did not re-check versions today. **On Sepolia you need no library.** If you want a wrapper anyway, use OpenZeppelin `P256.verify`.
- Reading chain state from Swift is a plain `URLSession` JSON-RPC `eth_call` or, simpler, through the Worker's REST API.
  ```swift
  let body = #"{"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":"\#(usdc)","data":"0x70a08231\#(pad(owner))"},"latest"]}"#
  ```
- **Time:** about 1–1.5 hours for the key, signing, the Worker relay and the contract check.

### Option 1: secp256k1 key in the Keychain with a Swift library (fallback)

| Library | Latest release | Notes |
|---|---|---|
| [web3swift-team/web3swift](https://github.com/web3swift-team/web3swift) | **3.4.0, 6 Dec 2026** | Apache-2.0. EIP-712 (`Sources/web3swift/Utils/EIP/EIP712`). `swift-tools-version 5.9`; depends on secp256k1.swift 0.17.x, BigInt and CryptoSwift. Swift 6 strict concurrency and Xcode 27 builds are **not verified**. |
| [argentlabs/web3.swift](https://github.com/argentlabs/web3.swift) | 1.6.1, 13 Dec 2023 (last push Aug 2026) | MIT. EIP-712, ENS (v1 only, so stale for ENSv2). Effectively unreleased for 3 years. |
| [Boilertalk/Web3.swift](https://github.com/chainnodesorg/Web3.swift), now chainnodesorg | 0.8.8, May 2024 | Stale. |
| [21-DOT-DEV/swift-secp256k1](https://github.com/21-DOT-DEV/swift-secp256k1) | 0.25.1, 13 Nov 2026 | MIT. Raw signing only; you add keccak and RLP yourself. |

These cost 1.5–3 hours, mostly on dependency and Swift 6 friction plus the key UX. Use them only if you need the phone to sign standard EIP-1559 transactions itself.

### Option 2: EIP-712 intent relayed by a Worker
This is the transport for option 3. With a secp256k1 key it would need EIP-712 hashing (keccak) in Swift, which brings back a library dependency. The P-256 plus SHA-256 variant avoids that.

### Option 4: embedded-wallet SDKs with native Swift packages
All of these were checked on GitHub today.

| SDK | Version | Notes |
|---|---|---|
| Privy `privy-io/privy-ios` | 2.19.1, 1 Dec 2026 | |
| Dynamic `dynamic-labs-oss/swift-sdk-and-sample-app` | 1.12.1, 3 Dec 2026 | README shows `sdk.evm.sendTransaction` and EVM public clients |
| Turnkey `tkhq/swift-sdk` | v5.0.0, 10 Nov 2026 | |
| Para `getpara/swift-sdk` | v2.11.0, 18 Nov 2026 | Passkeys, iOS 16.4+; README mentions a Sepolia RPC |

- I found no Coinbase CDP Swift repository.
- MetaMask's iOS SDK is archived.
- Reown (WalletConnect) `reown-swift` 2.4.1 (26 Nov 2026) is an option for connecting an external wallet.

All of them add a dashboard account, an app ID and auth configuration (30–60 minutes or more), and I did not verify Sepolia custom-call support for each. **They are not needed** given option 3.

### React Native?
No. The hard parts here are the contracts and the Worker, not the client. With option 3 the Swift app does signing with CryptoKit and HTTP with URLSession, both first-party with no third-party crypto. React Native plus viem would make EIP-712 trivial but costs project setup, Expo or native modules for secure key storage, and a second UI stack.

---

## E. Sepolia practicalities

**Verdict: works as planned.**

### RPC endpoints (probed with `eth_blockNumber` today)

| Endpoint | Result |
|---|---|
| `https://ethereum-sepolia-rpc.publicnode.com` | ✅ used for all checks |
| `https://sepolia.gateway.tenderly.co` | ✅ |
| `https://1rpc.io/sepolia` | ✅ |
| `https://11155111.rpc.thirdweb.com` | ✅ |
| `https://sepolia.drpc.org` | ❌ "chain is not available on free plan" |
| `https://rpc.sepolia.org` | ❌ 404 |
| `https://eth-sepolia.public.blastapi.io` | ❌ Blast API shut down |

Cloudflare Worker `fetch` to these is ordinary HTTPS, but I did not test it from a Worker. For reliability, configure viem `fallback([http(publicnode), http(tenderly), http(1rpc)])` or use a free keyed Alchemy or Infura endpoint stored as a Worker secret.

### Gas (live)
- Base fee ≈ **132,920 wei (0.00013 gwei)**; gas price ≈ 132,922 wei.
- Block gas limit is **200,000,000**.
- Gas cost is negligible: a 1M-gas deploy costs about 1.3e-7 ETH.

### Faucets
- **Sepolia ETH:** Google Cloud Web3 faucet, the Alchemy faucet (needs a mainnet balance), and the pk910 PoW faucet. Limits change often and I did not verify them. You need very little ETH at today's gas.
- **Test USDC:** [faucet.circle.com](https://faucet.circle.com), pick Ethereum Sepolia. The limit is reported as 20 USDC per 2 hours per address per chain (Oct 2026 secondary source) or 10 USDC per hour (older source). Unverified.
- **Faster:** wrap ETH into WETH and swap on the 0.05% pool. 0.01 WETH ≈ 460 USDC at today's test price.
- ENS fees can also be paid in **MockUSDC**, which has a free `mint`, but **only** ENS accepts it; your vault, escrow and pools use Circle USDC.

### Etherscan verification with Foundry
Use one **Etherscan API V2** key from etherscan.io/myapikey; it is multichain. Etherscan V1 per-chain keys are deprecated. This comes from my knowledge and was not re-checked today.
```bash
forge create src/HeldVault.sol:HeldVault --rpc-url $SEPOLIA --private-key $PK --broadcast \
  --verify --etherscan-api-key $ETHERSCAN_API_KEY --constructor-args …
# or after the fact:
forge verify-contract <addr> src/HeldVault.sol:HeldVault --chain sepolia --etherscan-api-key $ETHERSCAN_API_KEY --watch
# keyless alternative:
forge verify-contract <addr> src/HeldVault.sol:HeldVault --chain sepolia --verifier sourcify
```

---

## Suggested 4-hour plan (crypto parts only)

| Time | Work |
|---|---|
| 0:00–1:15 | `HeldVault` (agent `fundTask`, caps, 120 s cap time-lock, P-256 owner check) and `HeldEscrow` (open, report done, propose, 120 s cool-off, object, release minus commission / refund). Foundry tests on a Sepolia fork. |
| 1:15–1:45 | Deploy and verify. Fund the vault with WETH (wrap) and a little USDC. |
| 1:45–2:45 | ENS: resolver proxy, register name, helper and agent records, Worker resolution. |
| 2:45–3:30 | Worker relayer (viem) for `fundTask` and owner intents; Swift CryptoKit signing. |
| 3:30–4:00 | End-to-end demo run and buffer. |

## What I could not check
- I did not test that `@bloxchain/sdk` runs in a Worker, and did not run a Bloxchain mint (that would mean sending a transaction).
- I did not run an actual swap simulation from a contract wallet. Only QuoterV2 quotes and pool state were checked; a fork test will cover it.
- Writing records to a PermissionedResolver for unregistered subnames and resolving them via wildcard comes from the ENS docs and was not executed.
- Builds of web3swift and the embedded SDKs under Swift 6 / Xcode 27 were not attempted.
- Circle faucet limits, Sepolia ETH faucet limits and the current hackathon's ENS prize text were not confirmed from primary pages.
- Etherscan V2 details come from memory.
- Whether a Bloxchain bounty is active is inferred only from repositories pushed on 5 Dec.
- Swift ENS resolution was not tested.

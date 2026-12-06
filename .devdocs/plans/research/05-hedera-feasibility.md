# 05 — Hedera feasibility (Agentic Markets, Hedera partner prize)

Researched on 6 December 2026. Live checks used `cast` against `https://testnet.hashio.io/api` (chain 296), the testnet mirror node REST, and SaucerSwap's testnet REST API. No transactions were sent and no keys were created.

Labels used below: **verified on-chain** (I read it live through the relay or mirror node), **from official docs** (Hedera, SaucerSwap, Circle, ERC-8004 or ETHGlobal pages), **unverified** (secondary sources or my inference).

---

## A. The prize

**Verdict:** Target **🧠 Smartest DeFi Agent** ($7,000: $4,000 / $2,000 / $1,000). The quoted requirement in our notes is correct, word for word. The extra-points list is also right, with two additions: "Reacts to live data" and "Multiple agents coordinating or competing".

Source: https://ethglobal.com/events/agenticmarkets/prizes/hedera. I loaded it in a browser preview and read `document.body.innerText`. Hedera's total pool is **$15,000** across three tracks.

### Track 1 — ♻️ Built on Hedera ⸺ $1,000 (does NOT apply to us)
> 🆕 This prize is only available to Continuity Track participants →
> Split evenly between all qualifying projects
>
> Bringing back a project you have already built on Hedera? This track is for you. We want to see it move forward, not resubmitted.
>
> **Qualification Requirements**
> The project must have been built for a previous hackathon or already exist in some form on Hedera.
> Demonstrate substantive new work completed during this event: new features, new Hedera services integrated, or a significant architectural change. Polish and bug fixes alone will not qualify.
> Public GitHub repo with a README that clearly separates what existed before from what is new, ideally with commit history or a diff to back it up.
> Demo video of five minutes or less focused on the new work.
>
> **Extra points**
> Evidence of real users, traction, or deployment beyond the demo
> Newly integrated Hedera services that were not in the original build
> A clear roadmap for what comes after the hackathon
>
> Links: Hedera Discord https://hedera.com/discord · Hedera code snippets https://github.com/hedera-dev/hedera-code-snippets · Hedera developers code repository https://docs.hedera.com/solutions/tools/code-repo · Hedera developer tooling https://hedera.com/developer-tooling/ · Hedera developer docs https://docs.hedera.com/ · Start building on Hedera https://hedera.com/start-building/

### Track 2 — 💰 Most Profitable Agent ⸺ $7,000 (1st $4,000 · 2nd $2,000 · 3rd $1,000) (poor fit)
> An agent that costs money to run is a tool. An agent that earns more than it costs is a business. Build an agent on Hedera that pays its own way. It should earn from real counterparties, pay for its own inference, data and compute, and keep running without you topping it up. The agent with the healthiest books wins.
>
> Ideas to get you started:
> Service agent. Sells inference, research or data behind x402 and pays its own model costs from the earnings.
> Subcontracting agent. Takes on a job, hires other agents for parts of it, and keeps the margin.
> Market agent. Makes markets in HTS tokens and funds itself from the spread.
> Adaptive agent. Raises prices, cuts spending or shuts down gracefully as its balance changes.
>
> **Qualification Requirements**
> An agent with its own Hedera account that both earns and spends. It must receive at least one payment for work done and pay for at least one of its own inputs.
> A revenue and cost ledger covering the demo period, with transactions viewable on HashScan.
> Revenue must come from counterparties other than the builder. Payments from your own wallets do not count.
> Public GitHub repo with a README covering setup, architecture and the economic model.
> Demo video of five minutes or less showing the agent earning and spending.
>
> **Extra points**
> Running on mainnet with real revenue, however small
> Earning from other teams' agents during the hackathon
> Revenue and cost ledger published on HCS
> Discoverable by other agents through UCP or a directory
> On-chain agent identity using ERC-8004 or HCS-14
>
> Links: Hedera Discord https://hedera.com/discord · Scaffold HBAR starter templates https://docs.hedera.com/solutions/tools/scaffold-hbar · Hedera Skills https://github.com/hedera-dev/hedera-skills · Hedera developer docs https://docs.hedera.com/ · Hedera Agent Kit https://github.com/hashgraph/hedera-agent-kit-js · Blocky402 facilitator https://blocky402.com/

(Inferred: HELD's commission does come from helpers, but "Revenue must come from counterparties other than the builder" rules out our own demo helper wallets. Skip this track.)

### Track 3 — 🧠 Smartest DeFi Agent ⸺ $7,000 (1st $4,000 · 2nd $2,000 · 3rd $1,000) ← OUR TARGET
> Most DeFi apps follow rules. We want ones that make decisions. Build an AI agent that thinks for itself on Hedera. It might trade a prediction market on breaking news, move limit orders as the market shifts, or step in before a leveraged position gets liquidated. Build your own protocol, plug into an existing one, or start from one of the templates below. We're judging how smart and useful your agent is, not how much it makes. That's what Most Profitable Agent is for. Ideas to get you started:
>
> Ideas to get you started:
>
> News trader. Reads the headlines and trades YES and NO positions on a prediction market.
> Liquidation guardian. Watches leveraged positions and tops up collateral before liquidation hits.
> Smart DCA. A recurring buy that sizes each purchase based on price and volatility. Order manager. Places, moves and cancels limit orders on SaucerSwap as conditions change.
> Treasury agent. Proposes moves for a multisig to approve, then executes them once signed.
>
> **Qualification Requirements**
> An AI agent that decides on and executes at least one DeFi action on Hedera testnet or mainnet, such as a trade, order, deposit, repayment or vote.
> Public GitHub repo with a README covering setup, architecture and how the agent makes its decisions.
> Demo video of five minutes or less showing the agent making a decision and acting on it.
>
> **Extra points**
> Reacts to live data such as oracle prices, news or onchain events
> Guardrails like spending limits or human approval for large moves
> Useful decision audit trail on HCS
> Multiple agents coordinating or competing
> Pays for its own data via x402
> On-chain agent identity using ERC-8004 or HCS-14
>
> Links: Scaffold HBAR starter templates https://docs.hedera.com/solutions/tools/scaffold-hbar · Hedera Discord https://hedera.com/discord · Hedera developer docs https://docs.hedera.com/

(The doubled "Ideas to get you started:" is on the page as written.)

### Other points
- **Workshops:** none are listed on the Hedera prize page. No workshop links appear in the page text.
- **Can one project win more than one Hedera track?** The page doesn't say. I couldn't load the event rules page because my navigation to `/info/details` failed, so this is **unchecked**. Inferred: Hedera is one partner on the "6 Prizes" list, so a submission that selects Hedera counts as one partner prize, whichever track it enters. Confirm in the submission form, which normally asks for the specific partner track.
- **Required deliverables for DeFi Agent:** a public repo, a README covering "setup, architecture and how the agent makes its decisions", and a **demo video of five minutes or less** showing a decision and the action. No feedback form, HashScan links or account ids are required for this track. Only Most Profitable Agent requires a HashScan-viewable ledger. Strongly recommended anyway: put HashScan links (contracts, swap transaction, HCS topic) and the agent's account id in the README.
- **Where our extra points come from:** guardrails (on-chain caps plus P-256 phone approval) ✔, HCS audit trail ✔, live data (the quote from the SaucerSwap pool before deciding) ✔ cheaply, multiple agents (helpers bidding) arguably ✔, ERC-8004 identity (registry live on testnet, see G) for about 20 minutes of work, x402 optional.

---

## B. Hedera testnet basics for EVM work

**Verdict:** Standard Foundry and viem work through Hashio. The EVM is Cancun-level (PUSH0, TSTORE, TLOAD and MCOPY all work). The real gotchas are **tinybar `msg.value`**, the **15M gas cap per transaction**, and **HTS association**.

| Item | Value | Status |
|---|---|---|
| Chain id | 296 (`0x128`) | verified on-chain (`eth_chainId`) |
| RPC: Hashio | `https://testnet.hashio.io/api` | verified on-chain (works) |
| RPC: thirdweb | `https://296.rpc.thirdweb.com` | verified on-chain (works) |
| RPC: Validation Cloud | needs an API key URL; the bare `/v1` returned "Not Found" | unverified |
| RPC: blastapi public | no response | dead / unverified |
| Mirror node REST | `https://testnet.mirrornode.hedera.com/api/v1` | verified (200) |
| Gas price | `eth_gasPrice` = 1,790,000,000,000 weibar (= 179 tinybar/gas). Mirror `/network/fees` gives 170 tinybar/gas for ContractCall, ContractCreate and EthereumTransaction | verified on-chain |
| Block gasLimit (reported) | 150,000,000 | verified on-chain |
| Per-transaction gas limit | **15,000,000** (precheck `INDIVIDUAL_TX_GAS_LIMIT_EXCEEDED`). `eth_call` accepted 30M, so the cap applies to transactions only | from official docs (gas-fees page) |
| Gas charging | Since HIP-1249: "charged only for the actual gas used ... unused gas being fully refunded" (the old 80% minimum charge is gone) | from official docs |
| EVM version | Cancun works: PUSH0+TSTORE+TLOAD+MCOPY init code returned `0x…2a`; BLOBBASEFEE returns 1 | verified on-chain (`cast call --create`) |
| HashScan URLs | `https://hashscan.io/testnet/contract/0.0.N`, `/account/0.0.N`, `/token/0.0.N`, `/topic/0.0.N`, `/transaction/<txId or 0xhash>`, `/address/0x…` | from official docs and SaucerSwap docs links (format) |

**Foundry**
- Set `evm_version = "cancun"` in `foundry.toml` (verified that the opcodes work). Inferred: Prague-only opcodes aren't needed, so don't target `prague`.
- Deploy (official docs): `forge script script/X.s.sol:XScript --rpc-url $HEDERA_RPC_URL --broadcast`. `forge create ... --rpc-url ... --private-key ... --broadcast` also works per the docs. Inferred practical additions: `--slow` (avoids nonce races under Hashio rate limits) and an explicit `--gas-limit`/`--gas-estimate-multiplier 130` if estimation is tight. Some guides add `--legacy`; I didn't test whether EIP-1559 transactions fail.
- Verify (official docs):
  ```
  forge verify-contract $ADDR src/HeldVault.sol:HeldVault --chain-id 296 \
    --verifier sourcify --verifier-url "https://sourcify.dev/server" \
    --constructor-args $(cast abi-encode "constructor(...)" ...)
  ```
  Docs: "Manual HashScan verification is temporarily disabled. Verify your contracts directly at sourcify.dev or through Foundry/Hardhat. Once verified there, the status will appear on HashScan automatically."

**Gotchas (exact detail, from official docs unless marked)**
1. **Tinybar versus weibar.** "Inside a contract, `msg.value`, `address(this).balance`, and the amount passed to `transfer()`, `send()`, or `call{value: ...}` are in tinybars (1 HBAR = 100,000,000 tinybars)." The relay uses weibar (18 decimals) for transaction `value`, `eth_getBalance` and `eth_gasPrice`. 1 tinybar = 10^10 weibar. "The relay rejects a nonzero `value` smaller than one tinybar (10¹⁰ weibars) with JSON-RPC error -32602." So viem `parseEther("12.5")` for transaction value is right, but any HBAR amount **passed as an argument** to the vault (caps, max-in) must be in tinybar. `1 ether` in Solidity is 10^18 tinybar, which is wrong.
2. **`receive()` only fires for HBAR sent through the EVM** (contract call or `call{value}`), not for a native CryptoTransfer to the contract. Our vault receives router refunds through `call{value}`, which is fine. Fund the vault with an EVM transaction (`cast send $VAULT --value 50ether`), not from a HashPack transfer.
3. **HTS association** (see D). Relay-deployed contracts get unlimited auto-association, but call `associate()` explicitly anyway.
4. `tx.gasprice` inside a contract is in tinybars per gas.
5. Hollow accounts: a faucet-funded EVM address is a "hollow" account until it signs its first transaction. Through the relay that happens automatically on the first `forge script`/`cast send`. The native SDK (HCS) can't pay fees with it until then, so **send one EVM transaction from the key before using it as the HCS operator**.
6. Rate limits: the docs warn "Be aware of rate limiting when deploying multiple large contracts" on Hashio, without numbers (unverified). Keep thirdweb as a second RPC.
7. Testnet token metadata is hostile. Several SaucerSwap testnet tokens have names written as instructions aimed at AI agents (for example, one telling an agent to call a swap tool). **Never pass token names or symbols from APIs into Claude's prompt. Hard-code token ids.**

**Faucet:** https://portal.hedera.com/faucet. Paste an EVM address and click "RECEIVE 100 TESTNET HBAR". **No sign-up.** It auto-creates a hollow account. "After the first day, faucet funding is limited to 100 HBAR per day" (secondary). A portal account (sign-up) gets up to 1,000 HBAR per day plus a Faucet API (secondary, not checked). From official docs: anonymous faucet, 100 HBAR.

**viem:** ships `hederaTestnet` (id 296, Hashio RPC, HashScan explorer, `nativeCurrency.decimals: 18`). Verified in the viem source on unpkg (viem 2.58.10). **Plain `fetch` JSON-RPC from a Worker:** Hashio is an ordinary HTTPS JSON-RPC endpoint (my curl calls worked), so a Worker `fetch` will work. Inferred; I didn't run it inside a Worker.

---

## C. A DEX trade on testnet (SaucerSwap)

**Verdict:** **Yes, usable today.** SaucerSwap **V1 RouterV3** has a deep WHBAR/USDC(0.0.5449) pool. Buying **exactly 30 USDC costs about 12.45 HBAR** (live quote). Use `swapETHForExactTokens`. It refunds unused HBAR to the caller.

### Addresses (all contract ids from SaucerSwap's official "Contract deployments" page, EVM addresses resolved via mirror node, all **verified on-chain**)

| Contract / token | Hedera id | EVM address | Notes |
|---|---|---|---|
| SaucerSwapV1RouterV3 (use this) | 0.0.19264 | `0x0000000000000000000000000000000000004b40` | `WHBAR()` → 0x…3aD1, `factory()` → 0x…26E7 (verified) |
| SaucerSwapV1Factory | 0.0.9959 | `0x00000000000000000000000000000000000026e7` | `getPair` verified |
| SaucerSwapV1RouterWithFee (avoid) | 0.0.4652955 | `0x000000000000000000000000000000000046ff9b` | "Fee-enabled router variant" adds a fee |
| SaucerSwapV2SwapRouter | 0.0.1414040 | `0x0000000000000000000000000000000000159398` | `WHBAR()` and `factory()` verified |
| SaucerSwapV2QuoterV2 | 0.0.1390002 | `0x00000000000000000000000000000000001535b2` | quote verified |
| SaucerSwapV2Factory | 0.0.1197038 | `0x00000000000000000000000000000000001243ee` | `getPool` verified |
| WHBAR contract | 0.0.15057 | `0x0000000000000000000000000000000000003ad1` | |
| WHBAR token (use in paths) | 0.0.15058 | `0x0000000000000000000000000000000000003ad2` | 8 decimals |
| **USDC (SaucerSwap testnet)** | **0.0.5449** | `0x0000000000000000000000000000000000001549` | `name()`="USD Coin", 6 decimals, treasury 0.0.3923 (verified). **Not Circle's.** |
| USDC (Circle testnet) | 0.0.429274 | `0x0000000000000000000000000000000000068cda` | 6 decimals, memo "USDC HBAR"; Circle docs give testnet id 0.0.429274 |
| V1 pair WHBAR/USDC(5449) | 0.0.2661044 | `0x87664e55d9606657f049139ff654390a72657667` | reserves: 316,900.13 USDC / 131,061.18 HBAR; token0 = USDC (verified) |
| V1 pair WHBAR/USDC(Circle) | 0.0.11735415 | `0xf25a66c45c9bc839127ef51fb157180afccde45f` | reserves: 2,916.69 HBAR / 143.80 USDC (thin) |
| V2 pool USDC(5449)/WHBAR 0.30% | 0.0.9283328 | `0x914b98992d7ed602d1f5d9084ece8160fc0e741a` | about 24,550 USDC / 10,320 HBAR |

### Live quotes for exactly 30 USDC out (verified on-chain, 6 Dec 2026)
- **V1, USDC 0.0.5449:** `getAmountsIn(30000000,[WHBAR,USDC])` → `[1244568646, 30000000]` = **12.4457 HBAR** (tinybar). This includes the 0.30% V1 fee.
- V1, Circle USDC 0.0.429274: → 77,120,907,212 tinybar = **771 HBAR**. Unusable: more than 7 days of faucet HBAR, and 21% of the pool.
- V2 QuoterV2 `quoteExactOutput(path=USDC|0x000bb8|WHBAR, 30000000)` → **21.29 HBAR**, about 125k gas. Worse than V1.

(Testnet prices are arbitrary. 1 HBAR is about 2.4 test-USDC here. Say so in the video.)

### Exact call from the vault (V1)
```solidity
interface ISaucerSwapV1Router {
    function swapETHForExactTokens(uint amountOut, address[] calldata path, address to, uint deadline)
        external payable returns (uint[] memory amounts);
    function getAmountsIn(uint amountOut, address[] calldata path) external view returns (uint[] memory amounts);
}

address constant ROUTER = 0x0000000000000000000000000000000000004b40;
address constant WHBAR  = 0x0000000000000000000000000000000000003ad2; // WHBAR *token* 0.0.15058
address constant USDC   = 0x0000000000000000000000000000000000001549; // 0.0.5449, 6 dp

// inside fundTask, after cap checks; shortfall in USDC units (6 dp); maxHbarIn in TINYBAR
address[] memory path = new address[](2);
path[0] = WHBAR; path[1] = USDC;
uint[] memory q = ISaucerSwapV1Router(ROUTER).getAmountsIn(shortfall, path);   // q[0] tinybar
require(q[0] <= maxHbarIn, "slippage/cap");                                      // cap in tinybar
ISaucerSwapV1Router(ROUTER).swapETHForExactTokens{value: maxHbarIn}(shortfall, path, address(this), block.timestamp + 300);
// router refunds msg.value - amounts[0] via call{value} → vault needs `receive() external payable {}`
```
- Source code (official SaucerSwap docs): `require(amounts[0] <= msg.value, 'UniswapV2Router: EXCESSIVE_INPUT_AMOUNT'); IWHBAR(WHBAR).deposit{value: amounts[0]}(msg.sender, pair); ... if (msg.value > amounts[0]) TransferHelper.safeTransferETH(msg.sender, msg.value - amounts[0]);`
- `value` is in **tinybar** inside Solidity. Deadline is Unix seconds. Router fee is the 0.30% pool fee, already inside `getAmountsIn`, and no extra fee on RouterV3. The `to` address must be able to receive HTS USDC (association, see D).
- Gas: unmeasured. Budget a 1,000,000 gas limit; only gas actually used is charged.
- V2 alternative (Uniswap v3 style, from the docs index): `multicall([exactOutput(...), refundETH()])` with `ExactOutputParams{path, recipient, deadline, amountOut, amountInMaximum}`, where the path is reversed (tokenOut, fee, tokenIn). Not needed.

**Stablecoin choice (the key decision):** settle the Hedera rail in **USDC 0.0.5449** (SaucerSwap's testnet USDC, deep pool). Say so honestly in the README. Circle's testnet USDC 0.0.429274 has only a thin pool. Mainnet SaucerSwap uses Circle USDC, so say "on mainnet this is Circle USDC 0.0.456858".

---

## D. HTS tokens from Solidity

**Verdict:** Treat USDC like an ERC-20 at its long-zero address. Associate once with `IHRC719(token).associate()`. Contracts deployed through the relay **already have unlimited auto-association (-1)**, and EVM-address hollow accounts do too, so helpers need no setup.

- **ERC-20 facade:** `IERC20(0x…1549).balanceOf/transfer/approve/transferFrom/decimals/name` all work at the token's long-zero address (`name()`, `decimals()` and `isAssociated()` verified on-chain).
- **Association call (official docs, HIP-719, release 0.38):** called by the contract itself on the token address:
  ```solidity
  interface IHRC719 { function associate() external returns (int64 responseCode); function isAssociated() external view returns (bool); }
  int64 rc = IHRC719(USDC).associate(); require(rc == 22, "assoc"); // 22 = SUCCESS (HTS response code)
  ```
  Alternative: `IHederaTokenService(0x167).associateToken(address(this), USDC)` (HIP-206, release 0.22). `0x167` reports code `0xfe` (system contract) (verified on-chain). Gas: **unmeasured**. Use a 1,000,000 gas limit and put it in an `onlyOwner setup()` called once after deploy. Inferred: don't rely on calling it inside the constructor. The response code 22 = SUCCESS is from memory (**unverified**); alternatively accept `rc == 22 || isAssociated()`.
- **Auto-association (HIP-904):** contracts recently created through Hashio by `EthereumTransaction` (0.0.11757676, 0.0.11757675, 0.0.11757665) show `max_automatic_token_associations: -1` on the mirror node (**verified on-chain**). Older V1 pair contracts show 0. Official docs: "Hollow accounts are created with `maxAutoAssociations = -1` (unlimited) by default, so they accept HTS token transfers automatically from the moment they are created." So a helper's EVM address that has received faucet HBAR can receive USDC with no action. A **brand-new EVM address with no account**: an HTS transfer from a contract to it should lazy-create a hollow account (HIP-583), but this is **unverified**. For the demo, fund each helper address from the faucet first.
- **Circle USDC:** testnet id **0.0.429274** (Circle docs; on-chain symbol USDC, 6 dp). Faucet at https://faucet.circle.com: no account, **10 USDC per request, once per 24h per token per network, Hedera Testnet supported** (secondary summary of Circle docs, not checked in a browser). It is **not** the token behind SaucerSwap's deep testnet pools (that's 0.0.5449).

---

## E. P-256 verification

**Verdict:** **The precompile is NOT available on Hedera testnet.** Use OpenZeppelin `P256.verify`, which falls back to pure Solidity. It fits easily under 15M gas.

- Test: I generated a fresh valid P-256 signature (hash‖r‖s‖x‖y, 160 bytes) with Python `cryptography`. `eth_call` to `0x…0100`: **Hedera returned `0x`** (empty, so not verified). `cast code 0x…0100` = `0x`. Control: the same vector on Ethereum Sepolia returned `0x…01`. **Verified on-chain.**
- OZ `P256.verify` tries the precompile (gets empty return data) and then runs the Solidity implementation. **Gas: not measured here.** Published figures put the pure-Solidity fallback in the low hundreds of thousands of gas, roughly 200k–350k (**unverified**). That is far below the 15M cap. At 179 tinybar/gas, 350k gas is about 0.63 HBAR.
- Use `P256.verify` (with fallback), never `P256.verifyNative`. Hedera also has an Account Service system contract that verifies ED25519 and ECDSA signatures (docs index), but not P-256, so it isn't relevant.
- Measure with `forge test --gas-report` locally. The pure-Solidity path behaves the same locally and on Hedera.

---

## F. HCS from a Cloudflare Worker

**Verdict:** **Feasible, with a one-line shim.** `@hiero-ledger/sdk` 2.91.0 has a `browser` export (gRPC-web over `fetch`), which Workers resolve. One known bug: its browser SHA-384 uses `window.crypto`, so `execute()` throws **after** the message has been submitted. Fix it with `globalThis.window ??= globalThis` before importing the SDK, or with a `pnpm patch`. **Not tested by me in a Worker.**

**Evidence:**
- `npm view @hiero-ledger/sdk` → 2.91.0, with `exports["."].browser` → `./lib/browser.js` (verified).
- Hedera docs: "For JavaScript, import from `@hiero-ledger/sdk`, not `@hashgraph/sdk`."
- **hiero-sdk-js issue #4856** (open, filed 2026-12-06): "Browser build: `sha384.browser.js` uses `window.crypto`, so transactions fail after submission in Web Workers and Cloudflare Workers ... `execute()` rejects with `ReferenceError: window is not defined`. The mirror node shows that the message was recorded ... We use this one-line change as a `pnpm patch` in a Cloudflare Workers deployment on Hedera testnet, and HCS submissions (including chunked ones) work with it." Takeaways: (a) the rest of the SDK reportedly works in Workers with `nodejs_compat`; (b) **don't retry on error, or you'll double-post**. This is a third-party report, not an official statement.

**Minimal TypeScript (Worker)**
```ts
// src/hcs.ts
(globalThis as any).window ??= globalThis;   // workaround for hiero-sdk-js #4856 (must run before SDK import executes)
import { Client, PrivateKey, AccountId, TopicCreateTransaction, TopicMessageSubmitTransaction, TopicId } from "@hiero-ledger/sdk";

export async function hcsClient(env: Env) {
  const key = PrivateKey.fromStringECDSA(env.HEDERA_ECDSA_KEY);          // 0x… hex secp256k1
  // account id for the EVM address: GET {mirror}/accounts/0x<evm> → .account  (e.g. "0.0.12345")
  const r = await fetch(`https://testnet.mirrornode.hedera.com/api/v1/accounts/${env.HEDERA_EVM_ADDR}`);
  const { account } = await r.json() as { account: string };
  return Client.forTestnet().setOperator(AccountId.fromString(account), key);
}
export async function createTopic(c: Client) {               // run once; store topic id
  const rx = await (await new TopicCreateTransaction().setTopicMemo("HELD decisions").execute(c)).getReceipt(c);
  return rx.topicId!.toString();
}
export async function logDecision(c: Client, topic: string, d: object) {
  const tx = await new TopicMessageSubmitTransaction()
    .setTopicId(TopicId.fromString(topic)).setMessage(JSON.stringify(d)).execute(c);
  return tx.transactionId.toString();                          // → hashscan.io/testnet/transaction/<id>
}
```
Put the ES `import` hoisting caveat in a separate module: create `shim.ts` with the `window` line and import it first in the entry file. Inferred: `nodejs_compat` is required.

- **Account id for an EVM address:** `GET https://testnet.mirrornode.hedera.com/api/v1/accounts/0x<evm>` → `.account` (verified: lookup by EVM address works, e.g. `0x87664e…` → `0.0.2661044`). The account must be **completed** (it must have signed one EVM transaction) before it can pay HCS fees.
- **Cost (official Hedera fees page, current table):** ConsensusCreateTopic **$0.01**, ConsensusSubmitMessage **$0.0008** per message (older docs said $0.0001). Negligible either way.
- **Size:** 1024 bytes per message chunk. The SDK auto-chunks larger messages (secondary, the issue above confirms chunking). Keep each decision under 1 KB. Large chunked messages are exactly where the #4856 bug drops chunks 2..N.
- **Read back (mirror REST, verified endpoint returns 200):** `GET https://testnet.mirrornode.hedera.com/api/v1/topics/{topicId}/messages?order=desc&limit=25`. Each item has `message` (base64), `consensus_timestamp`, `sequence_number`, `payer_account_id`. The app and web page decode with `atob`. HashScan: `https://hashscan.io/testnet/topic/{topicId}`.
- **Fallbacks if the SDK still fails in a Worker:** (1) inferred: a tiny Node sidecar (e.g. a script run during the demo, or Railway/Fly) that the Worker calls. (2) Use the Hiero CLI `topic` plugin from a script. (3) Emit decisions as **contract events** on the Hedera EVM. That would **not** earn "Useful decision audit trail on HCS" (inferred, agreeing with your assumption).

---

## G. Agent identity and payments (brief)

**Verdict:** **ERC-8004 is the cheap extra point.** The official IdentityRegistry is live on Hedera testnet, and one `register` transaction from the agent key claims it. x402 is optional. Skip the Agent Kit.

- **ERC-8004:** IdentityRegistry **`0x8004A818BFB912233c491871b3d84c89A494BD9e`**, ReputationRegistry `0x8004B663056A597Dffe9eCcC1965A193B7388713` (from official erc-8004/erc-8004-contracts README, "Hedera Testnet"). On-chain: code present, `name()` = "AgentIdentity" (**verified on-chain**). Registration is `register(string agentURI)` returning an agentId (ERC-721) per ERC-8004. That signature is from the spec, **not checked against the ABI here**; check with `cast` before sending. About 20 minutes: host an agent card JSON at the Worker URL, then `cast send` register from the agent key.
- **HCS-14:** Hashgraph Online's "Universal Agent ID" standard, which derives a self-describing agent identifier (and can anchor it in an HCS topic or registry). **Not verified in this pass.** ERC-8004 is the simpler path because the registry is already deployed.
- **x402 on Hedera:** the official docs list `@x402/hedera` (client: `ExactHederaScheme`, `createClientHederaSigner`) and facilitators. `https://x402.org/facilitator/supported` lists `hedera:testnet` with feePayer `0.0.9185802` (**verified live**). Blocky402 (the prize link) says "Open Access, No API Key Required" and supports "Hedera Testnet on hosted testnet" (verified from its home page). A minimal "agent pays for one data call" needs a paid endpoint, either ours (a second Worker route behind x402 middleware) or a third party's, plus the client paying in HBAR or USDC. Paying ourselves is weak evidence. **30 minutes is tight; do it only if everything else is done.**
- **Hedera Agent Kit JS** (v4, `@hashgraph/hedera-agent-kit` plus LangChain, Vercel AI SDK and MCP adapters): core plugins for account, token, **consensus (CREATE_TOPIC_TOOL, SUBMIT_TOPIC_MESSAGE_TOOL, GET_TOPIC_MESSAGES_QUERY_TOOL)**, EVM (ERC-20 and ERC-721) and queries. It also has **an `HcsAuditTrailHook`** and policies (max recipients, reject tool). **No SaucerSwap plugin** in the core catalogue. It depends on `@hiero-ledger/sdk`, so it has the same Worker caveat, plus LangChain weight. The Smartest DeFi Agent track doesn't link it, and the judging text doesn't mention it, so it doesn't appear to matter. Skip it; call the SDK directly.

---

## H. Recommendation

**Smallest build that clearly qualifies:**
1. Deploy `HeldVaultHedera` and `HeldEscrowHedera` to testnet with Foundry (`evm_version=cancun`), verified on Sourcify. Settlement token: USDC 0.0.5449. Caps are stored in USDC units, and the HBAR max-in cap in **tinybar**.
2. `setup()` associates the vault and escrow with USDC (`IHRC719.associate()`).
3. The Worker agent (Claude) gets the quote (`getAmountsIn` via `fetch` JSON-RPC), decides the rail and the HBAR amount, and calls `fundTask`. The vault calls `swapETHForExactTokens` for the shortfall and deposits into escrow. One real swap transaction on HashScan = **the DeFi action**.
4. Each decision and its reason (quote, caps checked, rail chosen, approval tier) goes to an **HCS topic** from the Worker. The app or web page reads the mirror REST.
5. README: setup, architecture, "how the agent decides", HashScan links (contracts, swap tx, topic, agent account). Video of 5 minutes or less shows decide → swap → HCS entry.

**To place rather than just qualify:** make the decision visibly *smart*. The agent compares rails (Sepolia versus Hedera, by helper preference and cost), sizes the swap to the exact shortfall from a live quote, refuses or escalates when the quote exceeds the cap or slippage (show one refusal or phone-approval escalation in the video), and writes the reasoning to HCS. Add an ERC-8004 identity (+1 extra point, ~20 min). Guardrails plus HCS plus live data plus identity covers 4 of the 6 extra points.

**Time estimate (one fast engineer, existing Sepolia contracts to port):**
| Piece | Estimate |
|---|---|
| Port vault and escrow (swap adapter to V1 router, tinybar units, `receive()`, `setup()` association), forge tests on a fork or mocks | 45–60 min |
| Deploy plus Sourcify verify plus fund (faucet 100 HBAR, first EVM transaction completes the account) | 15–20 min |
| Worker: quote → decide → `fundTask` via viem `hederaTestnet` | 20–30 min |
| HCS: shim, topic create, submit per decision, mirror read endpoint | 30–45 min (includes debugging the Worker SDK) |
| ERC-8004 register | 15–20 min |
| **Total** | **about 2–2.5 h**, tight for 2 h. Cut ERC-8004 first. |

HBAR budget: deploys about 5–10 HBAR (inferred from 179 tinybar/gas at a few million gas), each swap about 12.5 HBAR plus about 0.5 HBAR gas, HCS under 0.1 HBAR. **One faucet drip (100 HBAR) covers about 5 demo swaps.** Use two faucet addresses if needed.

**Three biggest risks and fallbacks**
1. **The SDK fails in the Worker** (the #4856 bug or another Node API): apply the `window` shim, or patch `sha384.browser.js` to `globalThis.crypto`, and never retry on a throw (check the mirror node instead). Fallback: a 30-line Node script or sidecar posts HCS messages using the same code. Last resort: EVM events, which lose the HCS point.
2. **The swap or association reverts inside the vault** (HTS association, tinybar units, gas): test `swapETHForExactTokens` first with `cast send` from an EOA (value `13ether` → refund), then from the contract with a 1M–2M gas limit. Call `setup()` (associate) before any swap. Fallback: the agent's EOA does the swap directly with `cast`/viem and transfers USDC to escrow. That is still "an AI agent executes a trade", but the vault guardrail story is weaker.
3. **Testnet funds and stablecoin story:** 100 HBAR per day per address, and the pool token isn't Circle's USDC. Fallbacks: two or three faucet addresses (no sign-up), or a portal account (up to 1,000 HBAR per day). Say plainly in the README that testnet settles in SaucerSwap's test USDC 0.0.5449 and mainnet in Circle USDC 0.0.456858. Also: hard-code token ids and never feed testnet token names to the LLM (some contain injected instructions).

---

## What I could not check
- ETHGlobal event rules on how many partner prizes or tracks per project (the `/info/details` page didn't load). There's no Hedera workshop list on the prize page.
- Running `@hiero-ledger/sdk` inside an actual Worker or `workerd` (evidence is the npm exports plus issue #4856).
- Gas for `IHRC719.associate()`, `swapETHForExactTokens` from a contract, and OZ `P256.verify` fallback (no transactions sent; estimates are marked).
- HTS transfer from a contract to an EVM address with no account (lazy create).
- HCS-14 details; exact ERC-8004 `register` ABI; Hashio rate-limit numbers; the exact current faucet daily limit; Circle faucet amounts (secondary summary of Circle docs).
- Whether `forge script` needs `--legacy` on Hedera today.

# Feedback on building with Uniswap

From the HELD team, ETHGlobal Agentic Markets, 6 December 2026.

## What we built on

HELD is an agent that pays a helper from a user's vault, inside limits the user set. When the vault is short of USDC for a task, it buys exactly the missing amount.

| Part | What we used |
|---|---|
| The swap | `exactOutputSingle` on **SwapRouter02**, WETH to USDC, the 0.05% v3 pool on Ethereum Sepolia. Called from inside the vault's `fundTask`, in the same transaction as the escrow deposit: [HeldVaultSepolia.sol](contracts/src/HeldVaultSepolia.sol#L62-L87) |
| The quote | `quoteExactOutputSingle` on **QuoterV2**, from a Cloudflare Worker, just before the call. The ceiling the vault may sell is the quote plus 2%: [backend/src/chain/real.ts](backend/src/chain/real.ts) |
| Tests | Six Foundry tests against a fork of live Sepolia: [HeldVaultSepolia.fork.t.sol](contracts/test/fork/HeldVaultSepolia.fork.t.sol) |

We did not use the Trading API, v4 or the Universal Router. The reasons are below, because they are feedback too.

## What worked well

- **Exact output with a ceiling is exactly the shape an agent wallet needs.** The user never sells more than their plan allows and never ends up holding stablecoins they did not ask for. One call, one number to check on-chain.
- **Sepolia has real liquidity.** All four WETH/USDC fee tiers exist and are deep enough that a 1,000 USDC purchase barely moves the price. We expected to have to create and seed a pool. We did not.
- **The deployments pages were right.** Every Sepolia address we took from the v3 deployments page had code and answered.
- **Fork testing worked the first time.** `forge test` against a Sepolia fork ran the real router and the real pool with no mocks.
- **The v2 interface is still everywhere.** Our second chain is Hedera, where the DEX (SaucerSwap V1) is a v2 fork. `swapETHForExactTokens` and `getAmountsIn` behaved exactly as the Uniswap v2 docs describe, refund included, so the same vault design ported the same day.

## Friction

The first item was caught in research before any code was written. The rest came up during the build.

1. **SwapRouter and SwapRouter02 have different structs under the same function name.** SwapRouter02's `ExactOutputSingleParams` has no `deadline`, and Sepolia has only SwapRouter02. Many examples still show the older struct with `deadline`, which compiles to a different selector. We only knew to look because we compared the deployments page with the periphery source first. A line on the deployments page beside each router saying which struct it takes would make this hard to get wrong.

2. **The router's failures are not typed errors.** Our vault has to tell "the price moved above the user's ceiling" apart from "anything else went wrong", because the agent reacts differently: it quotes again for the first and stops for the second. From a contract we could not tell them apart. We ended up catching the revert and inferring the cause from the vault's own balance: if it holds at least the ceiling in WETH, the swap can only have failed on price ([lines 78–84](contracts/src/HeldVaultSepolia.sol#L78-L84)). Custom errors on the periphery, or a documented list of the revert strings and what each means for an exact-output swap, would make guarded wallets much easier to write.

3. **QuoterV2 is not a view function.** It is the right tool, but every client has to know to call it as a simulation. In viem that means `simulateContract`, not `readContract`, and an ABI without `view`. Called from another contract it costs about as much as the swap itself, so our vault does not check the price itself and takes a ceiling from the server. The phone signs over that ceiling when the phone is there. A cheap on-chain "what would exactly N out cost right now" for a single pool would let a wallet enforce "no worse than X% from the pool price" on its own.

4. **Finding which test pools are usable took a script.** The docs list the factory, not the pools. We called `getPool` for each fee tier and read both token balances to find where the liquidity was. A short table of maintained reference pools per testnet (pair, fee, address, the test tokens they use) would remove that step for every hackathon team.

5. **Testnet prices are arbitrary, and nothing says so.** The Sepolia pool prices 1 WETH at about 46,000 test USDC, and the pool on our second chain has its own unrelated price. That is fine for a testnet, but our agent is meant to compare the cost of paying on two chains, and on test networks that comparison is noise. We cut it from the demo and say so in the README. A note on the testnet pages would set expectations.

6. **The Trading API returns calldata an on-chain guard cannot easily check.** It supports Sepolia, which we were glad to see. But its output is Universal Router calldata: commands and packed inputs. Our whole design is that the agent's key can call one function on the user's vault, and the vault decides. To use the API's route, the vault would have to decode Universal Router commands and verify token in, token out, exact amount out and maximum in before forwarding them. We did not have time to do that safely, so we called the router directly and gave up routing. See the first wish below.

7. **For v4 we could not quickly see what exists.** With v3, one `getPool` call answers "is there a WETH/USDC pool at this fee?". With v4 a pool is identified by its whole key, hooks included, so there is no equivalent lookup. On a clock we chose the stack where we could confirm liquidity in one call.

## What we wish existed

- **A constrained mode for agent wallets.** Either the Trading API returns, alongside the calldata, a small structured intent (token in, token out, exact amount out, maximum in, recipient) with a canonical way for a contract to check the calldata against it, or there is a tiny audited periphery contract that takes those five fields and performs the best route. Agents with their own keys are the theme of this hackathon, and "the key can only do this one kind of swap" is the guardrail every one of them needs.
- **Typed errors on the periphery**, as in item 2.
- **A view quoter for a single pool**, as in item 3.
- **A reference-pools table for each testnet**, as in item 4.
- **A page for "calling Uniswap from a smart account or vault"**: approvals to SwapRouter02 against Permit2, resetting the allowance afterwards, what to do with refunds, and which errors to expect. We pieced this together from the periphery source.

## Bugs

None found in Uniswap's contracts. Everything above is documentation and developer experience.

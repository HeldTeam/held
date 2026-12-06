# Test deployment: parts and steps

[← Plan index](README.md)

Everything we run ourselves runs on Cloudflare. The only other services are the ones nobody can host on Cloudflare: the two chains, Hedera's mirror node, the Claude API and the block explorers.

## Parts list

### On Ethereum Sepolia, deployed by us

| Part | Count | Notes |
|---|---|---|
| HeldEscrow | 1 | Shared by every vault on this chain |
| HeldVaultSepolia | 2 | **Phone vault**: the one the app controls, used in the video. **Board vault**: the one the live board's **Run a demo task** uses, with small caps so a busy judge hits the cap, which is itself the guardrail working. |
| ENS Permissioned Resolver | 1 | Deployed through ENS's VerifiableFactory |
| Parent ENS name | 1 | `heldapp.eth` or the first free alternative, 28 days |

### On Ethereum Sepolia, already there

| Part | Address | Checked |
|---|---|---|
| Uniswap SwapRouter02 | `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` | Code present |
| Uniswap QuoterV2 | `0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3` | Verified on-chain |
| WETH/USDC 0.05% pool | `0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1` | Verified on-chain |
| USDC (Circle test) | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | Verified on-chain |
| WETH | `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14` | Verified on-chain |
| ENS ETHRegistrar (v2) | `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3` | Verified on-chain |
| ENS VerifiableFactory | `0xda70306c98e97ece36f997a21368e53298572991` | Code present |
| ENS PermissionedResolverImpl | `0x115eb53f0c60696633855f90b138178fb40b2b2c` | Code present |
| ENS Universal Resolver | `0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe` | Verified on-chain |
| P-256 precompile | `0x0000000000000000000000000000000000000100` | Verified on-chain with a test vector |

### On Hedera testnet, deployed by us

| Part | Count | Notes |
|---|---|---|
| HeldEscrow | 1 | The same code as on Sepolia, associated with the test USDC |
| HeldVaultHedera | 2 | Phone vault and board vault, as on Sepolia |
| Consensus Service topic | 1 | The task log. Only HELD's server key may submit. |
| ERC-8004 registration | 1 | Priority 1. One entry in the registry that is already there. |

### On Hedera testnet, already there

| Part | Address or id | Checked |
|---|---|---|
| SaucerSwap V1 router | `0x0000000000000000000000000000000000004b40` (`0.0.19264`) | Verified on-chain |
| WHBAR token | `0x0000000000000000000000000000000000003ad2` (`0.0.15058`) | Verified on-chain |
| USDC (SaucerSwap test) | `0x0000000000000000000000000000000000001549` (`0.0.5449`) | Verified on-chain |
| WHBAR/USDC pair | `0x87664e55d9606657f049139ff654390a72657667` | Verified on-chain: 316,900 USDC and 131,061 HBAR |
| ERC-8004 IdentityRegistry | `0x8004A818BFB912233c491871b3d84c89A494BD9e` | Code present |
| RPC | `https://testnet.hashio.io/api`, then `https://296.rpc.thirdweb.com` | Both answered |
| Mirror node | `https://testnet.mirrornode.hedera.com/api/v1` | Answered |

No transaction has been sent on Hedera yet. Gas for the swap, the association and the P-256 check are estimates until the first half hour of the build.

### On Cloudflare

| Part | Product | Notes |
|---|---|---|
| The Worker `held` | Workers | API, relay, helper agents, chain client for both rails, task-log writer. One deployment. |
| `Runtime`, one per user | Durable Objects with SQLite storage and alarms | The user's server-side runtime |
| `Market`, one instance | Durable Objects with SQLite storage | Tasks and bids |
| The live board | Workers static assets | One page, served by the same Worker |
| Secrets | Workers secrets | See below |

No queues, no database service, no containers and no other host. The Worker reaches each chain through public RPC endpoints with a fallback list. The one possible exception is the task-log writer: if the Hedera SDK will not submit from a Worker, a script on the Mac does it for the demo. See [03-crypto.md](03-crypto.md).

### On the founder's Mac

Xcode 27.2 with the iPhone 18 Pro Simulator, Foundry 2.0, Wrangler 4.111, Bun and XcodeGen are already installed. Nothing else is needed.

## What the founder supplies

| # | Item | Status on 6 December |
|---|---|---|
| 1 | **An Anthropic API key**, for the Worker's calls to Claude | Received. It goes into the Worker's secrets with `wrangler secret put` and into a git-ignored local file for development. It never enters the repository. It was sent in a chat, so it should be replaced with a fresh key after the hackathon. |
| 2 | **Which Cloudflare account** | Named. Its id is read from the environment, not written in the repository. |
| 3 | **About 0.1 Sepolia ETH** sent to the deployer address the build prints | Waiting on the address. 0.05 is enough at today's gas; the rest is margin. |
| 4 | **100 test HBAR each for two addresses**, the deployer and HELD's server key | Waiting on the addresses. https://portal.hedera.com/faucet, paste the address, no sign-up. One request per address per day. |
| 5 | **How to commit** | "Commit logically and section wise." Pushing is still to be confirmed. |
| 6 | An Etherscan API key (optional) | Contract verification with source. Sourcify needs no key and is the fallback. |
| 7 | **The track** | Classic. The README's note on pre-event work stands as the disclosure. |
| 8 | **Someone to narrate the video** | A synthetic voice is not allowed |

Items 3 and 4 have a waiting time. They start first.

**Test HBAR budget**, from 200:

| Use | HBAR |
|---|---|
| Deploying the escrow and two vaults | about 10 |
| Buying the test USDC the vaults start with | about 6 |
| Phone vault (four runs at about 10 each, plus margin) | 50 |
| Board vault (small tasks, about 2.5 each) | 25 |
| Gas, reverted attempts, the task log, small transfers to other keys | about 20 |
| Spare | about 90 |

## Keys and secrets

One test mnemonic is generated at the start of the build and kept in a git-ignored `.env` and in the Worker's secrets. Keys are derived by index. The same key has the same address on both chains.

| Index | Key | Used by |
|---|---|---|
| 0 | Funder | The main session: receives the founder's test funds and hands them out |
| 1 | HELD's server key (the agent) | Worker: funds tasks, writes the task log, owns the agent's identity |
| 2 | Settlement key | Worker |
| 3 | HELD's fee address | Receives commission only |
| 4 | Arbitrator placeholder | Unused in the demo |
| 5, 6, 7 | Helpers `mira`, `sam`, `jo` | Worker (helper agents) |
| 8 | Record writer for `held.record` | Worker |
| 9 | Demo vault owner | Worker: stands in for the user's passkey and sets the phone's approval key at onboarding |
| 10, 11, 12 | One deployer per build lane: contracts, names, Hedera | Setup scripts. Separate keys so two lanes never race on one account. |

The addresses are in [shared/constants.json](../../shared/constants.json).

Worker secrets: `ANTHROPIC_API_KEY`, `DEMO_MNEMONIC`. Worker variables: `PARENT_NAME`, `LOG_TOPIC_ID`, and the contents of `contracts/deployments/sepolia.json` and `contracts/deployments/hedera-testnet.json`. No helper address or endpoint is configured anywhere. They come from ENS.

The phone's keys are created on the phone at onboarding and never leave it. Only their public halves are sent to the runtime and written into the vaults.

## Steps, in order

Steps 2 to 5 run at the same time in different lanes.

| # | Step | Done when |
|---|---|---|
| 0 | Generate the mnemonic. Print the deployer's and the server key's addresses. The founder funds them. | The deployer holds Sepolia ETH, and both hold test HBAR |
| 1 | **Sepolia funds.** Wrap ETH. Swap part of it for test USDC on the 0.05% pool. Send a little ETH to the server, settlement, helper and record-writer keys. | The deployer holds WETH and about 500 test USDC |
| 2 | **Names.** Approve USDC to the registrar. Deploy the resolver. Commit, wait 60 seconds, register. Write the records for the agent and the three helpers, and `held.helpers` on the parent. | `viem.getEnsAddress('mira.<parent>')` returns the helper's address, `jo`'s Hedera address and payment preference read back, and `ur.integration-tests.eth` resolves to `0x2222…2222` |
| 3 | **Sepolia contracts.** Run the tests on a Sepolia fork. Deploy the escrow, then both vaults with the server key as controller. Fund the phone vault with 40 USDC and 0.005 WETH, the board vault with 60 USDC and 0.005 WETH. Verify the source. | A scripted `fundTask` swaps and opens a task, and the escrow settles it after 120 seconds |
| 4 | **Worker.** Deploy. Set the secrets. | `/v1/market/helpers` lists the three helpers with records read from ENS |
| 5 | **Hedera, first half hour.** Send one transaction from each funded key. Buy test USDC with one exact-output swap on SaucerSwap from the deployer. Send a little HBAR to the settlement key, the fee address and the three helpers. Create the topic and submit one message from a Worker. | The swap is on HashScan, and the message reads back from the mirror node |
| 6 | **Hedera contracts.** Deploy the escrow and both vaults. Run `setup()` to associate the token. Fund the phone vault with 10 USDC and 50 HBAR, the board vault with 4 USDC and 25 HBAR. Verify on Sourcify. | A scripted `fundTask` swaps and opens a task, the escrow settles it after 120 seconds, and an over-limit `fundTask` reverts |
| 7 | **End to end, no phone.** Press **Run a demo task** on the live board, once for a helper paid on each chain. | Each task goes from posted to settled with no manual step except "mark as paid", and its decisions are in the log |
| 8 | **End to end, with the phone.** Onboard in the Simulator, go quiet, say yes, then go offline. | The video script runs start to finish |
| 9 | Register the agent's identity and write the link on its name (priority 1). | The registry entry and the name point at each other |
| 10 | Write every address and transaction link into the README. | — |

The exact calls for steps 1, 2 and 3 are in [research/03-crypto-stack-feasibility.md](research/03-crypto-stack-feasibility.md), sections B, C and E. The calls for steps 5 and 6 are in [research/05-hedera-feasibility.md](research/05-hedera-feasibility.md), sections B to F.

## Checks before recording

- The live board loads in a private browser window and resolves the helpers.
- The Sepolia phone vault holds exactly 40 USDC, so the swap is needed and is for exactly $30.20.
- The Hedera phone vault holds exactly 10 USDC, so the swap is needed and is for exactly $25.
- The weekly caps have room for the recorded run and one retake. A script deploys a fresh vault if they don't.
- The forced over-limit attempt can be reproduced on demand, and its reverted transaction opens on HashScan.
- The topic opens on HashScan and the live board shows the same entries.
- The Simulator's notifications are allowed, and Do Not Disturb is off on the Mac.
- The Worker's logs are open in a second window (`wrangler tail`).

## Running cost

Sepolia gas is close to free at today's base fee. Hedera testnet charges test HBAR: about 179 tinybar per gas, and about $0.0008 per log message. Cloudflare usage is a handful of Durable Objects and a few thousand requests. Claude Opus 5.5 in fast mode costs $8 per million input tokens and $40 per million output tokens. One task makes five short calls, so a full run costs a few cents.

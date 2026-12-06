# Test deployment: parts and steps

[← Plan index](README.md)

Everything we run ourselves runs on Cloudflare. The only other services are the ones nobody can host on Cloudflare: the chain, the Claude API and the block explorer.

## Parts list

### On Ethereum Sepolia, deployed by us

| Part | Count | Notes |
|---|---|---|
| HeldEscrow | 1 | Shared by every vault |
| HeldVault | 2 | **Phone vault**: the one the app controls, used in the video. **Board vault**: the one the live board's **Run a demo task** uses, with small caps so a busy judge hits the cap, which is itself the guardrail working. |
| ENS Permissioned Resolver | 1 | Deployed through ENS's VerifiableFactory |
| Parent ENS name | 1 | `heldapp.eth` or the first free alternative, 28 days |
| Bloxchain governed account | 1 | Created through the official BasicFactory. Controls both vaults. |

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
| Bloxchain BasicFactory | `0xd0b7fb73518a6f02a06213c909ecb9f410c48da8` | Code present |
| P-256 precompile | `0x0000000000000000000000000000000000000100` | Verified on-chain with a test vector |

### On Cloudflare

| Part | Product | Notes |
|---|---|---|
| The Worker `held` | Workers | API, relay, helper agents, relayer. One deployment. |
| `Runtime`, one per user | Durable Objects with SQLite storage and alarms | The user's server-side runtime |
| `Market`, one instance | Durable Objects with SQLite storage | Tasks and bids |
| The live board | Workers static assets | One page, served by the same Worker |
| Secrets | Workers secrets | See below |

No queues, no database service, no containers and no other host. The Worker reaches Sepolia through public RPC endpoints with a fallback list (publicnode, Tenderly, 1rpc), all of which answered today.

### On the founder's Mac

Xcode 27.2 with the iPhone 18 Pro Simulator, Foundry 2.0, Wrangler 4.111, Bun and XcodeGen are already installed. Nothing else is needed.

## What the founder has to supply before the build starts

| # | Item | Why | How |
|---|---|---|---|
| 1 | **An Anthropic API key** | The Worker calls Claude. A sign-in on the Mac can't be used from a deployed Worker. | Create a key in the Claude Console. It is stored with `wrangler secret put` and never written to a file in the repository. |
| 2 | **Which Cloudflare account** | This login has 33 accounts | Name one. `ScaleXY` is the obvious guess. |
| 3 | **About 0.2 Sepolia ETH** sent to the deployer address the build prints | Gas, plus the ETH we wrap to get WETH and test USDC. 0.05 is enough at today's gas. The rest covers a gas spike during the 77-million-gas account creation. | Any Sepolia faucet or an existing test wallet |
| 4 | **Standing permission to commit and push often** | ETHGlobal may disqualify "large single commits" | Say so once at the start of the build |
| 5 | An Etherscan API key (optional) | Contract verification with source | Sourcify needs no key and is the fallback |
| 6 | **Check the Hacker Dashboard** | Confirm the track (Classic or Continuity) and start the submission draft | See [05-partner-prizes.md](05-partner-prizes.md) |
| 7 | **Someone to narrate the video** | A synthetic voice is not allowed | — |

Item 3 is the one with a waiting time. Start it first.

## Keys and secrets

One test mnemonic is generated at the start of the build and kept in a git-ignored `.env` and in the Worker's secrets. Keys are derived by index.

| Index | Key | Used by |
|---|---|---|
| 0 | Deployer, and owner of the governed account | Setup scripts on the Mac |
| 1 | Recovery address for the governed account | Setup scripts |
| 2 | Relayer (Bloxchain broadcaster) | Worker |
| 3 | HELD's server key (the agent role) | Worker |
| 4 | Settlement key | Worker |
| 5 | HELD's fee address | Receives commission only |
| 6 | Arbitrator placeholder | Unused in the demo |
| 7, 8, 9 | Helpers `mira`, `sam`, `jo` | Worker (helper agents) |
| 10 | Record writer for `held.record` | Worker |

Worker secrets: `ANTHROPIC_API_KEY`, `DEMO_MNEMONIC`. Worker variables: `PARENT_NAME` and the contents of `contracts/deployments/sepolia.json`. No helper address or endpoint is configured anywhere. They come from ENS.

The phone's keys are created on the phone at onboarding and never leave it. Only their public halves are sent to the runtime and written into the vault.

## Steps, in order

Steps 2, 3 and 4 run at the same time in different lanes.

| # | Step | Done when |
|---|---|---|
| 0 | Generate the mnemonic. Print the deployer address. The founder funds it. | The deployer holds Sepolia ETH |
| 1 | Wrap ETH. Swap part of it for test USDC on the 0.05% pool. Send a little ETH to the relayer, server, settlement, helper and record-writer keys. | The deployer holds WETH and about 500 test USDC |
| 2 | **Names.** Approve USDC to the registrar. Deploy the resolver. Commit, wait 60 seconds, register. Write the records for the agent and the three helpers, and `held.helpers` on the parent. | `viem.getEnsAddress('mira.<parent>')` returns the helper's address, and `ur.integration-tests.eth` resolves to `0x2222…2222` |
| 3 | **Contracts.** Run the tests on a Sepolia fork. Deploy the escrow, then both vaults with the server key as controller. Fund the phone vault with 40 USDC and 0.005 WETH, the board vault with 60 USDC and 0.005 WETH. Verify the source. | A scripted `fundTask` swaps and opens a task, and the escrow settles it after 120 seconds |
| 4 | **Worker.** Deploy. Set the secrets. | `/v1/market/helpers` lists the three helpers with records read from ENS |
| 5 | **Governed account.** Create it. Register `fundTask`. Create the agent role. Point both vaults' controller at the account. Run one allowed and one rejected transaction and keep both hashes. | Both transactions are on the explorer: one succeeded, one reverted |
| 6 | **End to end, no phone.** Press **Run a demo task** on the live board. | A task goes from posted to settled with no manual step except "mark as paid" |
| 7 | **End to end, with the phone.** Onboard in the Simulator, go quiet, say yes. | The video script runs start to finish |
| 8 | Write every address and transaction link into the README. | — |

The exact calls for steps 1, 2 and 3 are in [research/03-crypto-stack-feasibility.md](research/03-crypto-stack-feasibility.md), sections B, C and E.

## Checks before recording

- The live board loads in a private browser window and resolves the helpers.
- The phone vault holds exactly 40 USDC, so the swap is needed and is for exactly $30.20.
- The weekly cap has room for the recorded run and one retake.
- The rejected transaction can be reproduced on demand.
- The Simulator's notifications are allowed, and Do Not Disturb is off on the Mac.
- The Worker's logs are open in a second window (`wrangler tail`).

## Running cost

Sepolia gas is close to free at today's base fee. Cloudflare usage is a handful of Durable Objects and a few thousand requests. Claude Opus 5.5 in fast mode costs $8 per million input tokens and $40 per million output tokens. One task makes four short calls, so a full run costs a few cents.

# Running the demo

How to run the whole story on the live system, for a recording or for live judging. Written on 6 December 2026 after the first full run through the app and the deployed Worker. Every step below was done that way at least once.

## What you need open

- **The Simulator** (iPhone 18 Pro) with HELD installed. Build it from `ios/` as the README says.
- **The live board**: https://held.olivemike.workers.dev, in a browser window beside the Simulator.
- **A terminal** at the root of the repository, with the test keys loaded: `set -a; . ./.env; set +a`.

In the app, a long press on the heading at the top of Home opens the demo controls. The server address there must be `https://held.olivemike.workers.dev`.

## Before each session: check the vaults have room

The vaults count what they have spent per day and per week on-chain, and nothing can reset that. So the limits are used up by rehearsals exactly as they would be by real payments.

| Vault | One run uses | Limit | Runs it allows |
|---|---|---|---|
| Sepolia, the phone's | $70.20, approved by the phone | $250 a day, $250 a week | 3 |
| Hedera, the phone's | $34 by the server alone, then $62 approved by the phone | $250 a day and a week in total, $100 a day and a week by the server alone | 2 |

The current vaults were deployed fresh on 6 December 2026 at 07:44 and 07:47 UTC. The Hedera one has not been used. The Sepolia one has been through one run, so it has two left, and it holds 40 test USDC again so the next run is $30.20 short and has to swap. When one is used up:

```sh
contracts/script/fresh-phone-vault.sh hedera     # or: sepolia
(cd backend && bunx wrangler deploy)
```

Then wait for the Worker to pick the new vault up. This takes two to five minutes, not seconds: the long-lived part of the Worker (the Durable Objects) keeps running the previous version for a while after a deploy. It is ready when `build.live` is `true` here, and the vault addresses are the new ones:

```sh
curl -s https://held.olivemike.workers.dev/v1/market/config
```

The same wait applies after any `wrangler deploy`. Do not start a run inside it.

Afterwards, in the app: demo controls, **Start over**, and set up again. Setup is what puts the phone's key on the new vault. Then commit the changed file in `contracts/deployments` and put the new address in the README.

## Between runs on Hedera: get the HBAR back

Each run sells about 36 HBAR from the Hedera vault for test USDC, which ends up with the helper, Jo. The faucet only gives so much a day. Once a run's two Hedera bills have settled:

```sh
contracts/script/hedera/recycle.sh
```

It sells Jo's test USDC back for HBAR on the same pool and sends the HBAR to the phone vault. The vault needs about 40 HBAR before a run. After the script, it prints what the vault holds.

Gas on Hedera is paid by the server key (`0x1A2545C58D8F675d27BB0A426D2b09657b887a9c`, about 7 HBAR a run, 28 HBAR in it now). If it runs low, send it HBAR from the faucet.

## The run

Real waiting times are in the right-hand column. In the video they are cut, and each cut is said out loud.

| # | Where | Do this | You should see | Wait |
|---|---|---|---|---|
| 1 | App | Demo controls, **Start over**, then go through setup | Home: "A normal day." Four things: meds, phone bill $64.20, power bill $30, car insurance $58 | 20 s for setup to reach both chains |
| 2 | App | Show **Plan** and **Wallet** | The limits, and the balances on both chains | |
| 3 | App | Demo controls, **Go quiet now** | The question: "You've been quiet for a bit. Want me to take a few things off your plate?" | 6 s |
| 4 | App | **Yes, take over** | Home: "I've got the essentials." Activity: the phone bill is posted, the helpers bid, HELD chooses Mira and says why, the phone approves, the money is in escrow with an Etherscan link | about 1 min |
| 5 | Board | In the helper console, choose `mira.heldapp.eth`, then **I've paid it** | The task moves to "reported" | 15 s |
| 6 | App | Demo controls, **Deliver the biller's message** | Activity: the confirmation from Telco matches. A countdown starts | 2 min, then the helper is paid |
| 7 | App | Demo controls, **Go offline** | The "Phone off (demo)" tag on Home | |
| 8 | Board | **Demo clock: a day passes** | After a minute of silence the runtime carries on alone. Two tasks appear on the board. The power bill goes to Jo, on Hedera, with a HashScan link. The car insurance is held, with the reason | about 2 min |
| 9 | Board | On the held car insurance, **Send it anyway** | The vault refuses it. The HashScan link shows the revert with `OverCap` | 20 s |
| 10 | Board | In the helper console, choose `jo.heldapp.eth`, then **I've paid it** for the power bill | "reported", then "proposed" | No biller's message this time, so the wait is 5 min. Carry on meanwhile |
| 11 | App | Demo controls, **Come back** | "Welcome back. Nothing is on fire." | |
| 12 | App | Open **What I did**, **Settling**, then **What's waiting** | The car insurance: "I kept this one for you", the reason, and **Approve** | Up to 30 s for the request to arrive |
| 13 | App | **Approve** | "Nothing is waiting for you." On the board the car insurance is funded on Hedera, approved by the phone | 20 s |
| 14 | Board | In the helper console, as Jo, **I've paid it** for the car insurance | It settles after the wait | 5 min |
| 15 | Board | Scroll to "The agent's decisions", open the topic on HashScan | Every step above, in order, with its reason | |

Things to know while running it:

- **Start over clears the board.** It removes that phone's tasks from the live board. After the last take, leave the app as it is: the tasks of that run are what a judge sees when they open the link.
- **The demo clock moves for everyone.** "A day passes" is one clock for the whole Worker, so dates on the board run ahead of the real date after step 8.
- **The request to approve lasts ten minutes.** If you wait longer at step 12, HELD asks again by itself within a minute.
- **The live board has its own two vaults**, with smaller limits ($20 a task, $60 a day, $120 a week). The two "Run a demo task" buttons use those and do not touch the phone's vaults. On Hedera that vault holds about 14 HBAR, which is two or three demo tasks.

## If something is not as described

| What you see | Why | What to do |
|---|---|---|
| A bill is held, and the reason names the limit for the day or the week | The vault has been through its runs | A fresh vault, as above |
| A Hedera bill is held, and the reason says the vault is short of HBAR | The Hedera vault has sold its HBAR in earlier runs | `recycle.sh`, or send HBAR to the vault's address |
| "Not connected." in the demo controls | The server address is wrong, or the phone is "offline" from an earlier take | Check the address. **Come back** |
| Nothing happens after **Yes, take over** | The Worker was redeployed in the last five minutes | Wait, then **Start over** |
| The approval at step 4 does not happen | The phone's key is not on the vault: the vault was replaced after setup | **Start over** and set up again |
| A task stays "reported" | The waiting time after a helper reports is 1 min before HELD weighs the evidence, then 2 or 5 min | Wait. The board shows the time it can settle |
| `fresh-phone-vault.sh sepolia` stops at "funder puts 40000000 USDC units" | The Sepolia funder key holds 19 test USDC and a new vault takes 40. The rest has been paid out to Mira | Send some back first: `~/.foundry/bin/cast send 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238 "transfer(address,uint256)" 0x76B89f6c5607a456a8D8C519f5E110efe4E7710B 60000000 --mnemonic "$DEMO_MNEMONIC" --mnemonic-index 5 --rpc-url https://ethereum-sepolia-rpc.publicnode.com` |
| An old "$8 to Telco" task at the top of the board | Left from a rehearsal. It was posted when no helper could take it | Leave it. It is an honest hold |

## The video

Two to four minutes, 720p or better, recorded from the screen, narrated by a person, not sped up. Waiting may be cut.

| Time | Screen | Say |
|---|---|---|
| 0:00 | App: Home, a normal day | Who this is for, and the problem: the bill is not hard, opening the letter is |
| 0:15 | App: Plan, Wallet | Limits set on a good day. They live in a vault contract. HELD's key can do one thing: fund a task inside them |
| 0:30 | App: the question, **Yes, take over** | Notice, ask once |
| 0:40 | App: Activity. Board: helpers | Helpers are ENS names. Their records say what they take and how they want to be paid. They bid, Claude chooses and says why |
| 1:00 | App: funded. Etherscan | The phone signed. One transaction: the vault checked the signature and the limits, resolved the name, bought exactly the missing USDC on Uniswap, opened the escrow |
| 1:20 | Board: Mira pays. App: the biller's message, the countdown | An independent check before release. Cut the 2 minutes, say so |
| 1:40 | App: **Go offline**. Board: a day passes | The phone dies. The runtime carries on alone, with lower limits |
| 1:55 | Board: the power bill, Jo. HashScan | Jo's name asks for USDC on Hedera, so the name chose the chain. The agent's facts, its choice, its reason. One transaction: HBAR sold on SaucerSwap for exactly the shortfall, and the escrow |
| 2:25 | Board: car insurance held. **Send it anyway**. HashScan | Too large for the agent alone, so it waits. Forced through, the contract refuses |
| 2:45 | HashScan: the topic | Every decision, both chains, one log |
| 3:00 | App: **Come back**, Welcome back, **Approve** | The calm return. A person approves the large one, and the vault checks that signature on Hedera |
| 3:25 | README: architecture, what is a stand-in | The three partners, and what is not real yet |

That is about 3:40. The first thing to shorten is Plan and Wallet.

## The contracts, step by step

A page that runs a model of the vault and the escrow in the browser, for when a judge asks "what stops the agent?" and the real waiting times are too long to show. It is at `/lifecycle/` on the Worker after the next `wrangler deploy`, and it opens straight from `backend/public/lifecycle/index.html` with no server.

| To show | Do this |
|---|---|
| The usual story | Press **Next** until it says "Helper paid". Five presses |
| A limit holding | Choose **Hedera testnet**, then under Fund a task choose **Car insurance** and **Fund the task**. The list beside it stops at check 5, `OverCap(1)` |
| A tampered request | Under "How it is sent", choose any line under "Things that should be refused", then **Fund the task** |
| A dispute | Under "Set the state", **Frozen, two objections**. The only calls that still move the task are the arbitrator's |
| The limits running out | On Hedera, press **Fund the task** three times. The third is refused, `OverCap(2)`. **To the next day** does not free it: the week's count is full too |

A link opens it on a chain and in a state: `lifecycle/?rail=hedera&state=frozen1`. Nothing on that page touches a chain, and it says so. The real transactions are on the board.

## The submission

The form text is in [07-submission.md](07-submission.md). The order that works:

1. Push the repository, so the links in the form resolve.
2. Open the live board in a private window and press both "Run a demo task" buttons once.
3. Upload the video.
4. Fill the form, choosing the three partner prizes.
5. Send the Uniswap feedback form with the link to `FEEDBACK.md`.

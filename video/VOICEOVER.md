# Voice-over script

Written by `node join.mjs` from [scenes.mjs](scenes.mjs) and the parts in `out/parts`. Edit the words in `scenes.mjs`, not here.

The video is 3:36 long. The script is 360 words without the optional sentences, about 2:36 of speech at 2.3 words a second. A sentence in [brackets] is optional: say it if you are ahead.

| Scene | Start | End | On screen | Say |
|---|---|---|---|---|
| 1. title | 0:00 (0.0s) | 0:11 | Title card | For people with complex PTSD, bills still come due on hard days. HELD hires helpers to pay them within limits you set. |
| 2. helpers-from-ens | 0:11 (11.9s) | 0:30 | The live board. The three helper cards, read from ENS. Spotlight on Jo's "Paid on Hedera". | These are live reads from Sepolia and Hedera testnet. Each helper is an ENS name. HELD reads what jobs they take, where to request bids, and which chain and token they want for payment. |
| 3. check-any-name | 0:30 (30.3s) | 0:44 | "Check any name": jo.heldapp.eth typed in, checked record by record. Zoom on the payment preference. | Jo's ENS v2 record encodes the payment preference as an ERC-7930 address: USDC on Hedera. |
| 4. the-question | 0:44 (44.2s) | 0:51 | Card: the one question the app asks, and the plan's limits. | HELD asks once. You tap yes, and the agent works within the limits you set. |
| 5. bids-and-choice | 0:51 (51.8s) | 1:09 | The phone bill appears as a task. Two helpers bid. Claude chooses Mira, with its reason. | Two helpers bid on the phone bill. HELD checks each bid signature against the address from ENS. Claude picks Mira, explains its choice, and HELD checks the decision against your plan. |
| 6. one-transaction | 1:09 (69.4s) | 1:27 | The funding step: approved by the phone's key, short by $30.20, exactly that bought with WETH. | Your phone signs the approval. The vault checks the caps and resolves Mira's ENS name. An exact-output swap on Uniswap buys the missing USDC, and the vault funds escrow. All in one transaction. |
| 7. paid-and-settled | 1:27 (87.8s) | 1:48 | The helper console: Mira presses "I've paid it". The waiting time, the payout, her record going from 12 to 13. | Mira pays the bill up front. Once the biller confirms it, either side has time to dispute the release. Escrow then pays Mira, and HELD updates her completion count on ENS. |
| 8. phone-off-hedera | 1:48 (108.3s) | 2:12 | Card: the phone goes off. "A day passes" is pressed. The power bill goes to Jo and is funded on Hedera by the server alone. | A day after the phone goes offline, HELD can act under a lower spending cap. Jo's ENS record routes the power bill to Hedera. The vault swaps HBAR for the missing USDC on SaucerSwap and funds escrow without a phone signature. |
| 9. held-then-refused | 2:12 (132.9s) | 2:30 | The car insurance is held, with the reason. "Send it anyway" is pressed and the vault refuses it. | Car insurance exceeds the cap for acting without phone approval, so HELD waits. We send the transaction anyway. The Hedera vault enforces the cap on-chain and reverts. |
| 10. the-vaults-checks | 2:30 (150.9s) | 2:42 | The contracts page, on Hedera: funding the car insurance alone stops at check 5, OverCap(1). | This contract model shows which check fails. With the helper fee, it's sixty-two dollars against a fifty-dollar cap. The error is OverCap. |
| 11. welcome-back | 2:42 (162.6s) | 2:55 | Card: "Welcome back. Nothing is on fire." Then the car insurance, funded on Hedera with the phone's approval. | When you're back, you approve the insurance bill on your phone. The Hedera vault verifies the phone's P-256 signature on-chain before funding escrow. |
| 12. decision-log | 2:55 (175.8s) | 3:12 | The live board's "The agent's decisions", then the same topic on HashScan. | HELD writes every decision to Hedera Consensus Service. The log records what the agent knew, what it chose, and why. You can verify those entries on HashScan. [One topic covers both chains.] |
| 13. the-real-run | 3:12 (192.6s) | 3:36 | Explorers: the 6 December run. The Sepolia funding with its Uniswap swap, the Hedera funding with its SaucerSwap swap, and the reverted over-limit call. | Here are three transactions from our testnet run. On Sepolia, the Uniswap swap and escrow deposit share one transaction. On Hedera, the vault swaps on SaucerSwap and funds escrow with the phone offline. The insurance transaction reverts with OverCap. |

## Which scenes name each sponsor

- **ENS:** scenes 2, 3, 5, 6, 7, 8
- **Hedera:** scenes 2, 3, 8, 9, 11, 12, 13
- **Uniswap:** scenes 6, 13

## Sources

- Scene 1: a title card
- Scene 2: the deployed Worker and public explorers
- Scene 3: the deployed Worker and public explorers
- Scene 4: a title card
- Scene 5: the Worker run locally in simulation (the board says "Simulated chains", the caption bar says "Replay")
- Scene 6: the Worker run locally in simulation (the board says "Simulated chains", the caption bar says "Replay")
- Scene 7: the Worker run locally in simulation (the board says "Simulated chains", the caption bar says "Replay")
- Scene 8: the Worker run locally in simulation (the board says "Simulated chains", the caption bar says "Replay")
- Scene 9: the Worker run locally in simulation (the board says "Simulated chains", the caption bar says "Replay")
- Scene 10: the contracts page, a model that runs in the browser
- Scene 11: the Worker run locally in simulation (the board says "Simulated chains", the caption bar says "Replay")
- Scene 12: the deployed Worker and public explorers
- Scene 13: the deployed Worker and public explorers

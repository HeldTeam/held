#!/usr/bin/env bash
# Exports the deployment settings from shared/constants.json. Source it: `. script/sepolia-env.sh [throwaway]`.
C="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/shared/constants.json"
j() { jq -r "$1" "$C"; }
key() { j ".keys[\"$1\"].address"; }
export DEPLOYER_INDEX=10
export USDC=$(j .sepolia.usdc) WETH=$(j .sepolia.weth)
export SWAP_ROUTER=$(j .sepolia.uniswap.swapRouter02) POOL_FEE=$(j .sepolia.uniswap.poolFee)
export UNIVERSAL_RESOLVER=$(j .sepolia.ens.universalResolver)
export OWNER=$(key 9) CONTROLLER=$(key 1) SETTLER=$(key 2) ARBITRATOR=$(key 4) FEE_RECIPIENT=$(key 3)
export COMMISSION=$(j .demo.commission) COOL_OFF_CHECKED=$(j .demo.coolOffSeconds) COOL_OFF_UNCHECKED=$(j .demo.coolOffUncheckedSeconds)
export MAX_FEE=$(j .demo.caps.maxFee)
for tier in phone server; do
  T=$(echo $tier | tr a-z A-Z)
  export PHONE_${T}_PER_TASK=$(j .demo.caps.sepolia.$tier.perTask) PHONE_${T}_PER_DAY=$(j .demo.caps.sepolia.$tier.perDay) PHONE_${T}_PER_WEEK=$(j .demo.caps.sepolia.$tier.perWeek)
  export BOARD_${T}_PER_TASK=$(j .demo.caps.board.$tier.perTask) BOARD_${T}_PER_DAY=$(j .demo.caps.board.$tier.perDay) BOARD_${T}_PER_WEEK=$(j .demo.caps.board.$tier.perWeek)
done
export PHONE_FUND_USDC=$(j .demo.funding.sepolia.phoneVault.usdc) PHONE_FUND_WETH=$(j .demo.funding.sepolia.phoneVault.weth)
export BOARD_FUND_USDC=$(j .demo.funding.sepolia.boardVault.usdc) BOARD_FUND_WETH=$(j .demo.funding.sepolia.boardVault.weth)
if [ "${1:-}" = "throwaway" ]; then
  # Key 10 plays owner, controller, settler; tiny funding so the first task needs a swap.
  ME=$(key 10)
  export OWNER=$ME CONTROLLER=$ME SETTLER=$ME
  export PHONE_FUND_USDC=0 PHONE_FUND_WETH=2000000000000000 BOARD_FUND_USDC=0 BOARD_FUND_WETH=0
fi

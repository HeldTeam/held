#!/usr/bin/env bash
# Test-network housekeeping for Hedera, between rehearsals.
#
# Every run of the demo sells the vault's test HBAR for test USDC, and that USDC ends up with the
# helper (Jo, key 7). The faucet gives a fixed amount of HBAR a day, so after a few runs the vault
# is short. This sells Jo's test USDC back for HBAR on the same SaucerSwap pool and sends the HBAR
# to the phone vault named in deployments/hedera-testnet.json (or to the address given).
#
# Usage (with the repo's .env loaded):  contracts/script/hedera/recycle.sh [keep-usdc] [to]
#   keep-usdc  whole test USDC to leave with Jo (default 0)
#   to         where the HBAR goes (default: the current phone vault)
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -n "${DEMO_MNEMONIC:-}" ] || { echo "DEMO_MNEMONIC is not set: load the .env file first" >&2; exit 1; }
CAST=${CAST:-$HOME/.foundry/bin/cast}
RPC=${RPC:-https://testnet.hashio.io/api}
C=../shared/constants.json
USDC=$(jq -r .hederaTestnet.usdc "$C")
WHBAR=$(jq -r .hederaTestnet.whbarToken "$C")
ROUTER=$(jq -r .hederaTestnet.saucerswap.v1Router "$C")
JO=$(jq -r '.keys["7"].address' "$C")
KEEP=$(( ${1:-0} * 1000000 ))
TO=${2:-$(jq -r .vaults.phone deployments/hedera-testnet.json)}

# send <key index> <gas limit> <cast send args…>; stops if the transaction reverted.
send() {
  local index=$1 gas=$2; shift 2
  local out status
  out=$("$CAST" send "$@" --mnemonic "$DEMO_MNEMONIC" --mnemonic-index "$index" --rpc-url "$RPC" --gas-limit "$gas" --legacy --json) || { echo "the node refused it: $(jq -r '.errors[0].message // .' <<<"$out" 2>/dev/null | head -c 300)" >&2; exit 1; }
  status=$(jq -r .status <<<"$out")
  echo "  $(jq -r .transactionHash <<<"$out") status $status"
  [ "$status" = "0x1" ] || { echo "that transaction reverted; stopping" >&2; exit 1; }
}
hbar() { "$CAST" balance "$1" --rpc-url "$RPC" -e; }

HAVE=$("$CAST" call "$USDC" "balanceOf(address)(uint256)" "$JO" --rpc-url "$RPC" | awk '{print $1}')
SELL=$(( HAVE - KEEP ))
[ "$SELL" -gt 0 ] || { echo "Jo holds $HAVE USDC units; nothing to sell"; exit 0; }

# The relay refuses a transaction unless the sender could pay for its whole gas limit, and Hedera
# charges for at least 80% of that limit. At 1,840 gwei the calls below cost about 4 HBAR, so Jo
# keeps 6 HBAR from each run of this script and the next run pays for itself.
if [ "$(hbar "$JO" | cut -d. -f1)" -lt 3 ]; then
  echo "the funder (key 0) lends Jo 3 HBAR for gas"
  send 0 100000 "$JO" --value 3ether
fi

OUT=$("$CAST" call "$ROUTER" "getAmountsOut(uint256,address[])(uint256[])" "$SELL" "[$USDC,$WHBAR]" --rpc-url "$RPC" | tr -d '[]' | awk -F, '{print $2}' | awk '{print $1}')
MIN=$(( OUT * 98 / 100 ))
echo "Jo sells $SELL USDC units for about $OUT tinybar (at least $MIN)"
ALLOWED=$("$CAST" call "$USDC" "allowance(address,address)(uint256)" "$JO" "$ROUTER" --rpc-url "$RPC" | awk '{print $1}')
[ "$ALLOWED" -ge "$SELL" ] || send 7 1000000 "$USDC" "approve(address,uint256)" "$ROUTER" "$SELL"
send 7 1300000 "$ROUTER" "swapExactTokensForETH(uint256,uint256,address[],address,uint256)" "$SELL" "$MIN" "[$USDC,$WHBAR]" "$JO" "$(( $(date +%s) + 600 ))"

# Send on everything but 6 HBAR.
SENDING=$(python3 -c "print(max(0, $("$CAST" balance "$JO" --rpc-url "$RPC") // 10**18 - 6))")
[ "$SENDING" -gt 0 ] || { echo "Jo holds 6 HBAR or less after the swap; nothing to send on"; exit 0; }
echo "Jo sends $SENDING HBAR to $TO"
send 7 300000 "$TO" --value "${SENDING}ether"
echo "$TO now holds $(hbar "$TO") HBAR"

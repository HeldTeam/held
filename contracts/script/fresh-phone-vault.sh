#!/usr/bin/env bash
# A fresh vault for the phone runtime on one chain, as a new user would get at setup.
#
# Why: the vault counts what it has spent per day and per week on-chain, and nobody can reset
# that, HELD included. After a few rehearsals a vault is honestly at its limit. This deploys a
# new one against the same escrow, moves the test money across with the owner's key, and points
# deployments/<chain>.json at it. Redeploy the Worker afterwards so it picks up the new address.
#
# Usage (from anywhere, with the repo's .env loaded):  contracts/script/fresh-phone-vault.sh sepolia|hedera
set -euo pipefail
CHAIN=${1:?sepolia or hedera}
cd "$(dirname "$0")/.."
[ -n "${DEMO_MNEMONIC:-}" ] || { echo "DEMO_MNEMONIC is not set: load the .env file first" >&2; exit 1; }
FORGE=${FORGE:-$HOME/.foundry/bin/forge}
CAST=${CAST:-$HOME/.foundry/bin/cast}
C=../shared/constants.json
key() { jq -r ".keys[\"$1\"].address" "$C"; }

# send <key index> <gas limit> <cast send args…>; prints the hash, stops if the transaction reverted.
send() {
  local index=$1 gas=$2; shift 2
  local out status
  out=$("$CAST" send "$@" --mnemonic "$DEMO_MNEMONIC" --mnemonic-index "$index" --rpc-url "$RPC" --gas-limit "$gas" $LEGACY --json) || { echo "the node refused it: $(jq -r '.errors[0].message // .' <<<"$out" 2>/dev/null | head -c 300)" >&2; exit 1; }
  status=$(jq -r .status <<<"$out")
  echo "  $(jq -r .transactionHash <<<"$out") status $status"
  [ "$status" = "0x1" ] || { echo "that transaction reverted; stopping" >&2; exit 1; }
}
balance() { "$CAST" call "$1" "balanceOf(address)(uint256)" "$2" --rpc-url "$RPC" | awk '{print $1}'; }

if [ "$CHAIN" = sepolia ]; then
  RPC=${RPC:-https://ethereum-sepolia-rpc.publicnode.com}; LEGACY=""
  OUT=deployments/sepolia.json; FUNDER=10
  . script/sepolia-env.sh
  SCRIPT=script/DeploySepolia.s.sol:DeployPhoneVault; RUN=broadcast/DeploySepolia.s.sol/11155111/run-latest.json
  WANT_USDC=$PHONE_FUND_USDC
else
  RPC=${RPC:-https://testnet.hashio.io/api}; LEGACY="--legacy"
  OUT=deployments/hedera-testnet.json; FUNDER=12
  USDC=$(jq -r .hederaTestnet.usdc "$C" 2>/dev/null); [ "$USDC" != null ] || USDC=0x0000000000000000000000000000000000001549
  SCRIPT=script/hedera/HederaDeploy.s.sol:DeployPhoneVault; RUN=broadcast/HederaDeploy.s.sol/296/run-latest.json
  WANT_USDC=$(jq -r .demo.funding.hederaTestnet.phoneVault.usdc "$C")
fi

OLD=$(jq -r .vaults.phone "$OUT")
export ESCROW=$(jq -r .escrow "$OUT")
echo "old phone vault $OLD, escrow $ESCROW"

"$FORGE" script "$SCRIPT" --rpc-url "$RPC" --broadcast --slow $LEGACY >/dev/null
NEW=$("$CAST" to-check-sum-address "$(jq -r '.transactions[0].contractAddress' "$RUN")")
TX=$(jq -r '.transactions[0].hash' "$RUN")
echo "new phone vault $NEW ($TX)"

echo "owner takes the old vault's USDC out to the funder"
HAVE=$(balance "$USDC" "$OLD")
[ "$HAVE" = 0 ] || send 9 1000000 "$OLD" "withdraw(address,address,uint256)" "$USDC" "$(key $FUNDER)" "$HAVE"

echo "funder puts $WANT_USDC USDC units into the new vault"
send $FUNDER 1000000 "$USDC" "transfer(address,uint256)" "$NEW" "$WANT_USDC"

if [ "$CHAIN" = sepolia ]; then
  echo "owner moves the old vault's WETH across; the funder tops it up to $PHONE_FUND_WETH"
  HAVE=$(balance "$WETH" "$OLD")
  [ "$HAVE" = 0 ] || send 9 200000 "$OLD" "withdraw(address,address,uint256)" "$WETH" "$NEW" "$HAVE"
  SHORT=$(( PHONE_FUND_WETH - $(balance "$WETH" "$NEW") ))
  if [ "$SHORT" -gt 0 ]; then
    MINE=$(balance "$WETH" "$(key $FUNDER)")
    [ "$MINE" -ge "$SHORT" ] || send $FUNDER 100000 "$WETH" "deposit()" --value $(( SHORT - MINE ))
    send $FUNDER 200000 "$WETH" "transfer(address,uint256)" "$NEW" "$SHORT"
  fi
else
  echo "owner moves the old vault's HBAR across"
  TINY=$(( $("$CAST" balance "$OLD" --rpc-url "$RPC") / 10000000000 ))   # weibar over RPC, tinybar in the contract
  [ "$TINY" = 0 ] || send 9 200000 "$OLD" "withdrawHbar(address,uint256)" "$NEW" "$TINY"
fi

jq --arg v "$NEW" --arg t "$TX" --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  '.vaults.phone = $v | .txs.phoneVault = $t | .deployedAt = $at' "$OUT" > "$OUT.tmp" && mv "$OUT.tmp" "$OUT"
cat "$OUT"
echo "Done. Verify the source if this one is for the recording:"
echo "  $FORGE verify-contract --chain-id $(jq -r .chainId "$OUT") --verifier sourcify $NEW src/$([ "$CHAIN" = sepolia ] && echo HeldVaultSepolia.sol:HeldVaultSepolia || echo HeldVaultHedera.sol:HeldVaultHedera)"

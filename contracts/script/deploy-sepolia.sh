#!/usr/bin/env bash
# Deploys HeldEscrow + phone and board HeldVaultSepolia, funds them, writes deployments/sepolia.json
# and exports the ABIs. Needs DEMO_MNEMONIC (load the repo's .env first). Usage: script/deploy-sepolia.sh [throwaway]
set -euo pipefail
cd "$(dirname "$0")/.."
FORGE=${FORGE:-$HOME/.foundry/bin/forge}
RPC=${RPC:-https://ethereum-sepolia-rpc.publicnode.com}
. script/sepolia-env.sh "${1:-}"
"$FORGE" script script/DeploySepolia.s.sol:DeploySepolia --rpc-url "$RPC" --broadcast --slow -vv
RUN=broadcast/DeploySepolia.s.sol/11155111/run-latest.json
created() { jq -r "[.transactions[] | select(.transactionType==\"CREATE\")][$1] | .$2" "$RUN"; }
addr() { cast to-check-sum-address "$(created "$1" contractAddress)"; }
OUT=deployments/sepolia.json
[ "${1:-}" = "throwaway" ] && OUT=deployments/sepolia-throwaway.json
jq -n --arg escrow "$(addr 0)" --arg phone "$(addr 1)" --arg board "$(addr 2)" \
  --arg usdc "$USDC" --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --arg te "$(created 0 hash)" --arg tp "$(created 1 hash)" --arg tb "$(created 2 hash)" \
  '{chainId: 11155111, escrow: $escrow, vaults: {phone: $phone, board: $board}, usdc: $usdc, deployedAt: $at,
    txs: {escrow: $te, phoneVault: $tp, boardVault: $tb}}' > "$OUT"
cat "$OUT"
mkdir -p abi
"$FORGE" inspect src/HeldEscrow.sol:HeldEscrow abi --json > abi/HeldEscrow.json
"$FORGE" inspect src/HeldVaultSepolia.sol:HeldVaultSepolia abi --json > abi/HeldVault.json

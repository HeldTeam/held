#!/usr/bin/env bash
# Live rehearsal on Hedera testnet against the throwaway escrow + vault (every role = key 12).
# Usage (from the repo root): bash contracts/script/hedera/rehearse.sh <escrow> <vault> <step>
# Steps: setup | fund | task | done | propose | settle | overcap | recover
# Prints one JSON line per transaction: {step, hash, status, gasUsed, hashscan}.
set -euo pipefail
cd "$(dirname "$0")/../../.."
set -a; . ./.env; set +a
RPC=https://testnet.hashio.io/api
USDC=0x0000000000000000000000000000000000001549
K12=0x9F543CF8d99aFa75E9e6BC9E89C4d5eE4d61db54
ESC=$1; VAULT=$2; STEP=$3
STATE=contracts/script/hedera/rehearsal-task.txt
TUPLE="(bytes32,bytes,address,uint256,uint256,uint64,uint256)"
JO=0x026a6f0768656c646170700365746800 # jo.heldapp.eth, DNS-encoded

send() { # name, to, sig, args... ; GAS and VALUE from the environment
  local name=$1 to=$2; shift 2
  local out
  out=$(cast send "$to" "$@" --mnemonic "$DEMO_MNEMONIC" --mnemonic-index 12 --rpc-url $RPC \
        --gas-limit "${GAS:-1000000}" ${VALUE:+--value $VALUE} --json 2>/dev/null) || { echo "{\"step\":\"$name\",\"error\":$(jq -Rs . <<<"$out")}"; return 1; }
  jq -c --arg s "$name" '{step:$s, hash:.transactionHash, status:.status, gasUsed:.gasUsed, hashscan:("https://hashscan.io/testnet/transaction/"+.transactionHash)}' <<<"$out"
}

case $STEP in
  setup)
    GAS=1000000 send vault.setup "$VAULT" "setup()"
    GAS=1000000 send escrow.associate "$ESC" "associate()" ;;
  fund)
    GAS=1000000 send usdc.transfer "$USDC" "transfer(address,uint256)" "$VAULT" 6000000
    VALUE=15ether GAS=100000 send vault.hbar "$VAULT" ;;
  task)
    ID=0x$(openssl rand -hex 32); echo "$ID" > $STATE
    Q=$(cast call "$VAULT" "quote(uint256)(uint256)" 4000000 --rpc-url $RPC | awk '{print $1}')
    MAXIN=$((Q * 102 / 100)); DL=$(( $(date +%s) + 86400 ))
    echo "{\"taskId\":\"$ID\",\"quoteTinybar\":$Q,\"maxInTinybar\":$MAXIN}"
    GAS=3000000 send vault.fundTask "$VAULT" "fundTask($TUPLE,bytes)" "($ID,$JO,$K12,8000000,2000000,$DL,$MAXIN)" 0x ;;
  done)
    GAS=500000 send escrow.reportDone "$ESC" "reportDone(bytes32,bytes32)" "$(cat $STATE)" "$(cast keccak proof)" ;;
  propose)
    GAS=500000 send escrow.proposeRelease "$ESC" "proposeRelease(bytes32,bool)" "$(cat $STATE)" true ;;
  settle)
    GAS=1000000 send escrow.settle "$ESC" "settle(bytes32)" "$(cat $STATE)" ;;
  overcap)
    ID=0x$(openssl rand -hex 32); DL=$(( $(date +%s) + 86400 ))
    GAS=3000000 send vault.fundTask.overcap "$VAULT" "fundTask($TUPLE,bytes)" "($ID,$JO,$K12,45000000,10000000,$DL,1000000000)" 0x || true ;;
  recover)
    BAL=$(cast balance "$VAULT" --rpc-url $RPC); TB=$(python3 -c "print($BAL // 10**10)")
    GAS=200000 send vault.withdrawHbar "$VAULT" "withdrawHbar(address,uint256)" $K12 $TB ;;
esac

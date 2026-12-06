// Checks the phone-approval path on the real phone vaults, spending only one setApprovalKey per rail:
// 1. key 9 sets a throwaway P-256 key; 2. the vault's approvalDigest equals sha256 of our 352-byte message;
// 3. a phone-approved fundTask (high s, normalised by the Worker's code) passes in simulation.
//   set -a; . ../.env; set +a; bun scripts/real-approval-check.ts [sepolia|hedera]
import { createPublicClient, fallback, http, type Abi } from "viem";
import { hederaTestnet, sepolia } from "viem/chains";
import vaultAbi from "../../contracts/abi/HeldVault.json";
import constants from "../../shared/constants.json";
import { RealChain } from "../src/chain/real";
import { deployments } from "../src/chain/deployments";
import { approvalMessage, dnsEncode, normalizeSignature, P256_N, sha256 } from "../src/chain/approval";
import { account } from "../src/keys";
import type { Env } from "../src/env";

const rail = (process.argv[2] ?? "sepolia") as "sepolia" | "hedera";
const env = { DEMO_MNEMONIC: process.env.DEMO_MNEMONIC ?? "", SIMULATE: "0" } as unknown as Env;
const chain = new RealChain(env);
const d = deployments[rail]!;
const vault = d.vaults.phone;
const pub = createPublicClient({
  chain: rail === "sepolia" ? sepolia : hederaTestnet,
  transport: fallback((rail === "sepolia" ? constants.sepolia.rpc : constants.hederaTestnet.rpc).map((u) => http(u))),
});
const hex = (b: Uint8Array) => "0x" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

const kp = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"])) as CryptoKeyPair;
const raw = new Uint8Array((await crypto.subtle.exportKey("raw", kp.publicKey)) as ArrayBuffer);
const qx = hex(raw.slice(1, 33)) as `0x${string}`;
const qy = hex(raw.slice(33, 65)) as `0x${string}`;
const set = await chain.setApprovalKey(rail, vault, qx, qy);
console.log(`setApprovalKey on ${rail}: ${set.reverted ? "REVERTED " + set.detail : "ok"} ${set.hash}`);

for (let i = 0; i < 10; i++) {
  const k = (await pub.readContract({ address: vault, abi: vaultAbi as Abi, functionName: "approvalKey" })) as readonly string[];
  if (k[0].toLowerCase() === qx.toLowerCase() && k[1].toLowerCase() === qy.toLowerCase()) {
    console.log("approvalKey visible on chain");
    break;
  }
  console.log("approvalKey not visible yet", k[0].slice(0, 12));
  await new Promise((r) => setTimeout(r, 3000));
}
const helperName = rail === "sepolia" ? "mira.heldapp.eth" : "jo.heldapp.eth";
const helper = (rail === "sepolia" ? constants.keys["5"].address : constants.keys["7"].address) as `0x${string}`;
const nonce = (await pub.readContract({ address: vault, abi: vaultAbi as Abi, functionName: "approvalNonce" })) as bigint;
const t = {
  taskId: hex(crypto.getRandomValues(new Uint8Array(32))) as `0x${string}`,
  helperName, helper, amount: 1_000_000n, fee: 2_000_000n, deadline: BigInt(Math.floor(Date.now() / 1000) + 86400), maxIn: 0n,
};
const msg = await approvalMessage({ vault, chainId: d.chainId, nonce, ...t });
const local = hex(await sha256(msg));
const onchain = (await pub.readContract({
  address: vault, abi: vaultAbi as Abi, functionName: "approvalDigest",
  args: [{ ...t, helperName: dnsEncode(helperName) }],
})) as string;
console.log(`digest local ${local}\ndigest chain ${onchain}\n${local === onchain ? "MATCH" : "MISMATCH"}`);

const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, msg));
let s = BigInt(hex(sig.slice(32)));
if (s <= P256_N / 2n) s = P256_N - s; // make it high, as CryptoKit may
const signature = normalizeSignature(hex(sig.slice(0, 32)) + s.toString(16).padStart(64, "0"));
try {
  await pub.simulateContract({
    address: vault, abi: vaultAbi as Abi, functionName: "fundTask",
    args: [{ ...t, helperName: dnsEncode(helperName) }, signature],
    account: account(env, 1),
    ...(rail === "hedera" ? { gas: 2_500_000n } : {}),
  });
  console.log("phone-approved fundTask simulation: PASSES");
  if (rail === "hedera") {
    const gas = await pub.estimateContractGas({
      address: vault, abi: vaultAbi as Abi, functionName: "fundTask", args: [{ ...t, helperName: dnsEncode(helperName) }, signature], account: account(env, 1),
    }).catch((e) => `estimate failed: ${String(e).slice(0, 120)}`);
    console.log(`estimated gas: ${gas}`);
  }
} catch (err) {
  console.log(`phone-approved fundTask simulation: REVERTS ${(err as Error).message.slice(0, 300)}`);
}

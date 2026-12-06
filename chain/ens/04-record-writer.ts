// Grant key 8 the right to set ONLY the `held.record` text record on our resolver, then prove it:
// key 8 writes held.record (through the Worker module), and key 8 cannot set an address record
// or any other text key. Safe to run twice.
//   set -a; . ./.env; set +a; bun run chain/ens/04-record-writer.ts [--dry-run] [--onchain-denial]
// --onchain-denial also sends a real (failing) setAddress from key 8, so the revert is visible on Etherscan.
import { encodeFunctionData, keccak256, toHex, type Hex } from "viem";
import { account, dnsEncode, keyAddr, publicClient, readDirect, readParent, resolverAbi, tx, wallet, waitTx } from "./lib";
import { writeTrackRecord } from "../../backend/src/names/index";

const DRY = process.argv.includes("--dry-run");
const ONCHAIN_DENIAL = process.argv.includes("--onchain-denial");
const ROLE_SET_TEXT = 1n << 4n;
const RECORD_KEY = "held.record";
const p = readParent();
const writer = account(8);
const resource = BigInt(keccak256(toHex(RECORD_KEY)));
const mira = `mira.${p.parent}`;

const has = await publicClient.readContract({ address: p.resolver, abi: resolverAbi, functionName: "hasRoles", args: [resource, ROLE_SET_TEXT, writer.address] });
console.log(`key 8 ${writer.address} has ROLE_SET_TEXT on "${RECORD_KEY}": ${has}`);
if (!has) {
  // The setter calldata only names the kind of call and its argument (the key); the name inside is ignored.
  const setter = encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dnsEncode(mira), RECORD_KEY, ""] });
  const { request } = await publicClient.simulateContract({
    account: account(11), address: p.resolver, abi: resolverAbi, functionName: "grantSetterRoles", args: [setter, writer.address],
  });
  if (DRY) console.log("  [dry-run] grantSetterRoles simulates ok");
  else await waitTx(await wallet(11).writeContract(request as any), "grantSetterRoles(setText held.record) -> key 8");
}

async function denied(label: string, data: Hex) {
  try {
    await publicClient.call({ account: writer, to: p.resolver, data });
    console.log(`  FAIL ${label}: key 8 was allowed`);
    return false;
  } catch (e: any) {
    const msg = e?.shortMessage ?? e?.message ?? String(e);
    const ok = /EACUnauthorizedAccountRoles|0x4b27a133|revert/i.test(msg) || /reverted/i.test(msg);
    console.log(`  ${ok ? "PASS" : "FAIL"} ${label}: reverted (${msg.split("\n")[0].slice(0, 120)})`);
    return ok;
  }
}

let ok = true;
console.log("Proof (eth_call as key 8):");
ok = (await denied("setAddress(mira, 60, key 8)", encodeFunctionData({ abi: resolverAbi, functionName: "setAddress", args: [dnsEncode(mira), 60n, writer.address] }))) && ok;
ok = (await denied('setText(mira, "agent-endpoint[a2a]", ...)', encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dnsEncode(mira), "agent-endpoint[a2a]", "https://evil.invalid"] }))) && ok;
ok = (await denied('setText(mira, "held.pay", ...)', encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dnsEncode(mira), "held.pay", "eip155:1:0x0000000000000000000000000000000000000001"] }))) && ok;

if (!DRY) {
  // Real write by key 8 through the Worker module: rewrite mira's current record unchanged.
  const cur = JSON.parse((await readDirect(p.resolver, mira, "text", RECORD_KEY)) as string || '{"done":12,"disputed":0}');
  const hash = await writeTrackRecord({ DEMO_MNEMONIC: process.env.DEMO_MNEMONIC!, PARENT_NAME: p.parent } as any, mira, cur);
  await waitTx(hash, `writeTrackRecord(${mira}, ${JSON.stringify(cur)}) signed by key 8`);
  if (ONCHAIN_DENIAL) {
    const h = await wallet(8).sendTransaction({
      to: p.resolver,
      data: encodeFunctionData({ abi: resolverAbi, functionName: "setAddress", args: [dnsEncode(mira), 60n, writer.address] }),
      gas: 120_000n,
    });
    const r = await publicClient.waitForTransactionReceipt({ hash: h });
    console.log(`  on-chain denial: setAddress by key 8 -> ${r.status} ${tx(h)}`);
    ok = r.status === "reverted" && ok;
  }
  const addrNow = await readDirect(p.resolver, mira, "addr", 60n);
  console.log(`  mira addr(60) still ${addrNow} (key 5 is ${keyAddr(5)})`);
  ok = String(addrNow).toLowerCase() === keyAddr(5).toLowerCase() && ok;
}
console.log(ok ? "record writer: all checks passed" : "record writer: CHECKS FAILED");
process.exit(ok ? 0 : 1);

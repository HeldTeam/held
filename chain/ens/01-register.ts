// Register the parent .eth name on ENSv2 Sepolia with our own Permissioned Resolver.
// Safe to run twice: skips what is already done. `--dry-run` only simulates.
//   set -a; . ./.env; set +a; bun run chain/ens/01-register.ts [--dry-run]
import { encodeAbiParameters, encodeFunctionData, keccak256, parseAbi, toHex, zeroAddress, type Address, type Hex } from "viem";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ENS, PARENT_CANDIDATES, PARENT_FILE, account, publicClient, readParent, resolverAbi, wallet, waitTx, writeParent, tx,
} from "./lib";

const DRY = process.argv.includes("--dry-run");
const KEY = 11;
const DURATION = 2_419_200n; // 28 days, the registrar's minimum
const ALL_ROLES = BigInt("0x" + "1".repeat(64));
const ZERO32 = ("0x" + "0".repeat(64)) as Hex;
const STATE_FILE = join(import.meta.dir, "register-state.json");

const registrarAbi = parseAbi([
  "function isAvailable(string label) view returns (bool)",
  "function makeCommitment(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, bytes32 referrer) pure returns (bytes32)",
  "function commit(bytes32 commitment)",
  "function commitmentAt(bytes32 commitment) view returns (uint64)",
  "function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)",
  "function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) returns (uint256)",
  "error CommitmentTooNew(bytes32 commitment, uint64 validFrom, uint64 blockTimestamp)",
  "error NameNotAvailable(string label)",
  "error UnexpiredCommitmentExists(bytes32 commitment)",
]);
const factoryAbi = parseAbi([
  "function deployProxy(address implementation, uint256 salt, bytes data) returns (address)",
  "function predictProxyAddress(address deployer, uint256 salt) view returns (address)",
]);
const erc20Abi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
]);

const me = account(KEY);
const owner = me.address;
const w = wallet(KEY);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function send(label: string, args: any) {
  const { request } = await publicClient.simulateContract({ account: me, ...args });
  if (DRY) {
    console.log(`  [dry-run] ${label}: simulation ok`);
    return null;
  }
  const hash = await w.writeContract(request as any);
  await waitTx(hash, label);
  return hash;
}

async function main() {
  console.log(`owner (key ${KEY}): ${owner}${DRY ? "  [dry-run]" : ""}`);
  const bal = await publicClient.getBalance({ address: owner });
  console.log(`balance: ${Number(bal) / 1e18} ETH`);

  // Already done?
  if (existsSync(PARENT_FILE)) {
    const p = readParent();
    const r = await publicClient.getEnsResolver({ name: p.parent }).catch(() => null);
    if (r && r.toLowerCase() === p.resolver.toLowerCase()) {
      console.log(`already registered: ${p.parent} -> resolver ${p.resolver}`);
      return;
    }
  }

  // 1. Our Permissioned Resolver, deployed through the VerifiableFactory.
  const salt = BigInt(
    keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "address" }, { type: "uint256" }], [keccak256(toHex("OwnedResolver")), owner, 0n])),
  );
  const resolver = (await publicClient.readContract({
    address: ENS.verifiableFactory, abi: factoryAbi, functionName: "predictProxyAddress", args: [owner, salt],
  })) as Address;
  const code = await publicClient.getCode({ address: resolver });
  if (code && code !== "0x") {
    console.log(`resolver already deployed: ${resolver}`);
  } else {
    const initData = encodeFunctionData({ abi: resolverAbi, functionName: "initialize", args: [[{ account: owner, roleBitmap: ALL_ROLES }], []] });
    console.log(`deploying resolver at ${resolver}`);
    await send("deployProxy", { address: ENS.verifiableFactory, abi: factoryAbi, functionName: "deployProxy", args: [ENS.permissionedResolverImpl, salt, initData] });
  }

  // 2. Pick a label: one we already started on, else the first free one.
  let state: { label: string; secret: Hex; committedAt?: number; commitTx?: string } | null =
    existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : null;
  if (state && !(await publicClient.readContract({ address: ENS.ethRegistrar, abi: registrarAbi, functionName: "isAvailable", args: [state.label] }))) {
    // Taken: by us (finished) or by someone else.
    const r = await publicClient.getEnsResolver({ name: `${state.label}.eth` }).catch(() => null);
    if (r && r.toLowerCase() === resolver.toLowerCase()) {
      writeParent({ parent: `${state.label}.eth`, resolver, owner });
      console.log(`registered earlier: ${state.label}.eth; wrote parent.json`);
      return;
    }
    console.log(`${state.label}.eth was taken by someone else; picking again`);
    state = null;
  }
  if (!state) {
    let label: string | undefined;
    for (const c of PARENT_CANDIDATES) {
      const free = await publicClient.readContract({ address: ENS.ethRegistrar, abi: registrarAbi, functionName: "isAvailable", args: [c] });
      console.log(`  ${c}.eth available: ${free}`);
      if (free) { label = c; break; }
    }
    if (!label) throw new Error("every candidate parent name is taken");
    const secret = toHex(crypto.getRandomValues(new Uint8Array(32)));
    state = { label, secret };
    if (!DRY) writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
  }
  const { label, secret } = state;
  console.log(`parent: ${label}.eth`);

  // 3. Pay with the registrar's MockUSDC (free mint).
  const [base, premium] = await publicClient.readContract({
    address: ENS.ethRegistrar, abi: registrarAbi, functionName: "getRegisterPrice", args: [label, DURATION, ENS.mockUsdc],
  });
  const price = base + premium;
  console.log(`price: ${Number(price) / 1e6} MockUSDC for 28 days`);
  const musdc = await publicClient.readContract({ address: ENS.mockUsdc, abi: erc20Abi, functionName: "balanceOf", args: [owner] });
  if (musdc < price) await send("MockUSDC.mint", { address: ENS.mockUsdc, abi: erc20Abi, functionName: "mint", args: [owner, 100_000_000n] });
  const allowance = await publicClient.readContract({ address: ENS.mockUsdc, abi: erc20Abi, functionName: "allowance", args: [owner, ENS.ethRegistrar] });
  if (allowance < price) await send("MockUSDC.approve", { address: ENS.mockUsdc, abi: erc20Abi, functionName: "approve", args: [ENS.ethRegistrar, 100_000_000n] });

  // 4. Commit, wait 60 s, register.
  const commitment = await publicClient.readContract({
    address: ENS.ethRegistrar, abi: registrarAbi, functionName: "makeCommitment",
    args: [label, owner, secret, zeroAddress, resolver, DURATION, ZERO32],
  });
  let at = await publicClient.readContract({ address: ENS.ethRegistrar, abi: registrarAbi, functionName: "commitmentAt", args: [commitment] });
  if (at === 0n) {
    const h = await send("commit", { address: ENS.ethRegistrar, abi: registrarAbi, functionName: "commit", args: [commitment] });
    if (DRY) { console.log("  [dry-run] stopping before the 60 s wait and register"); return; }
    state.commitTx = h!;
    writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
    at = await publicClient.readContract({ address: ENS.ethRegistrar, abi: registrarAbi, functionName: "commitmentAt", args: [commitment] });
  } else {
    console.log(`commitment already made at ${at}`);
  }
  for (;;) {
    const block = await publicClient.getBlock();
    const wait = Number(at) + 62 - Number(block.timestamp);
    if (wait <= 0) break;
    console.log(`  waiting ${wait}s for the commitment to age...`);
    await sleep(Math.min(wait, 15) * 1000);
  }
  const regHash = await send("register", {
    address: ENS.ethRegistrar, abi: registrarAbi, functionName: "register",
    args: [label, owner, secret, zeroAddress, resolver, DURATION, ENS.mockUsdc, ZERO32],
  });
  writeParent({ parent: `${label}.eth`, resolver, owner });
  console.log(`registered ${label}.eth  ${regHash ? tx(regHash) : ""}`);
  console.log(`wrote ${PARENT_FILE}`);
}

main().catch((e) => { console.error(e?.shortMessage ?? e?.message ?? e); process.exit(1); });

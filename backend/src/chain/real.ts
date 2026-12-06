// The real chain client: viem on Ethereum Sepolia and Hedera testnet (JSON-RPC relay).
// Every send goes through the Market Durable Object, which serialises sends per key and rail.
// A revert is a normal outcome: it comes back as { reverted: true, detail }, never as a throw.
import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  fallback,
  http,
  parseAbi,
  type Abi,
  type Chain as ViemChain,
  type PublicClient,
} from "viem";
import { hederaTestnet, sepolia } from "viem/chains";
import vaultAbiJson from "../../../contracts/abi/HeldVault.json";
import escrowAbiJson from "../../../contracts/abi/HeldEscrow.json";
import { constants } from "../config";
import type { Env, Rail } from "../env";
import { account } from "../keys";
import { dnsEncode } from "./approval";
import { deployments } from "./deployments";
import {
  ESCROW_STATES,
  type Chain,
  type EscrowTask,
  type FundResult,
  type Hex,
  type RailConfig,
  type SettleResult,
  type TaskRequest,
  type TxResult,
  type WalletRaw,
} from "./types";

const VAULT_ABI = vaultAbiJson as unknown as Abi;
const ESCROW_ABI = escrowAbiJson as unknown as Abi;
const ERC20 = parseAbi(["function balanceOf(address) view returns (uint256)"]);
const QUOTER = parseAbi([
  "function quoteExactOutputSingle((address tokenIn, address tokenOut, uint256 amount, uint24 fee, uint160 sqrtPriceLimitX96) params) returns (uint256 amountIn, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)",
]);
const SAUCER = parseAbi(["function getAmountsIn(uint256 amountOut, address[] path) view returns (uint256[] amounts)"]);

// Hedera gas limits (chain/hedera/NOTES.md). The relay checks balance >= gas limit x price before sending.
const HEDERA_GAS: Record<string, bigint> = {
  fundTaskPhone: 2_500_000n, // measured 1,244,539 without a swap
  fundTaskPhoneSwap: 3_500_000n,
  fundTaskServer: 2_000_000n, // measured 1,156,538 with a swap
  setApprovalKey: 300_000n,
  reportDone: 200_000n,
  proposeRelease: 200_000n,
  proposeRefund: 200_000n,
  settle: 2_000_000n, // estimated 1,568,318: two token transfers through the Token Service
};


function viemChain(rail: Rail): ViemChain {
  return rail === "sepolia" ? sepolia : hederaTestnet;
}

function rpcs(rail: Rail): string[] {
  return rail === "sepolia" ? constants.sepolia.rpc : constants.hederaTestnet.rpc;
}

function transport(rail: Rail) {
  return fallback(rpcs(rail).map((u) => http(u, { timeout: 25_000, retryCount: 1 })));
}

function revertReason(err: unknown): string {
  if (err instanceof BaseError) {
    const r = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (r instanceof ContractFunctionRevertedError) {
      const name = r.data?.errorName;
      if (name) return r.data?.args?.length ? `${name}(${r.data.args.map(String).join(",")})` : name;
      if (r.reason) return r.reason;
    }
    return err.shortMessage.slice(0, 200);
  }
  return err instanceof Error ? err.message.slice(0, 200) : String(err).slice(0, 200);
}

export class RealChain implements Chain {
  readonly mode = "real" as const;
  private pubs = new Map<Rail, PublicClient>();
  constructor(private env: Env) {}

  config(rail: Rail): RailConfig | null {
    const d = deployments[rail];
    if (!d) return null;
    return { chainId: d.chainId, escrow: d.escrow, vaults: d.vaults, usdc: d.usdc };
  }

  private must(rail: Rail): RailConfig {
    const c = this.config(rail);
    if (!c) throw new Error(`nothing deployed on ${rail} yet`);
    return c;
  }

  private pub(rail: Rail): PublicClient {
    let p = this.pubs.get(rail);
    if (!p) {
      p = createPublicClient({ chain: viemChain(rail), transport: transport(rail) }) as PublicClient;
      this.pubs.set(rail, p);
    }
    return p;
  }

  async wallet(rail: Rail, vault: Hex): Promise<WalletRaw> {
    const c = this.must(rail);
    const p = this.pub(rail);
    const read = <T>(functionName: string) => p.readContract({ address: vault, abi: VAULT_ABI, functionName }) as Promise<T>;
    const [usdc, native, caps, spent, nonce] = await Promise.all([
      p.readContract({ address: c.usdc, abi: ERC20, functionName: "balanceOf", args: [vault] }),
      rail === "sepolia"
        ? p.readContract({ address: constants.sepolia.weth as Hex, abi: ERC20, functionName: "balanceOf", args: [vault] })
        : p.getBalance({ address: vault }).then((weibar) => weibar / 10_000_000_000n), // weibar -> tinybar
      read<readonly [{ perTask: bigint; perDay: bigint; perWeek: bigint }, { perTask: bigint; perDay: bigint; perWeek: bigint }, bigint]>("caps"),
      read<readonly [bigint, bigint, bigint, bigint]>("spent"),
      read<bigint>("approvalNonce"),
    ]);
    return {
      usdc,
      native,
      caps: {
        phone: { perTask: caps[0].perTask, perDay: caps[0].perDay, perWeek: caps[0].perWeek },
        server: { perTask: caps[1].perTask, perDay: caps[1].perDay, perWeek: caps[1].perWeek },
        maxFee: caps[2],
      },
      spent: { day: spent[0], week: spent[1], serverDay: spent[2], serverWeek: spent[3] },
      nonce,
    };
  }

  async quote(rail: Rail, shortfall: bigint): Promise<bigint> {
    if (shortfall <= 0n) return 0n;
    const p = this.pub(rail);
    if (rail === "sepolia") {
      const u = constants.sepolia.uniswap;
      const { result } = await p.simulateContract({
        address: u.quoterV2 as Hex,
        abi: QUOTER,
        functionName: "quoteExactOutputSingle",
        args: [{ tokenIn: constants.sepolia.weth as Hex, tokenOut: constants.sepolia.usdc as Hex, amount: shortfall, fee: u.poolFee, sqrtPriceLimitX96: 0n }],
      });
      return result[0];
    }
    const h = constants.hederaTestnet;
    const amounts = await p.readContract({
      address: h.saucerswap.v1Router as Hex,
      abi: SAUCER,
      functionName: "getAmountsIn",
      args: [shortfall, [h.whbarToken as Hex, h.usdc as Hex]],
    });
    return amounts[0]; // tinybar
  }

  /** Simulate (for the reason), then send unless the simulation reverted and `always` is off. */
  private async send(
    rail: Rail,
    keyIndex: number,
    address: Hex,
    abi: Abi,
    functionName: string,
    args: readonly unknown[],
    gasKey: string,
    always = false,
  ): Promise<TxResult & { logs?: { address: string; topics: Hex[]; data: Hex }[] }> {
    const acct = account(this.env, keyIndex);
    const p = this.pub(rail);
    let simReason: string | undefined;
    // Hedera: the relay checks balance >= gas limit x price, so ask for what the call needs (+30%), not a fixed ceiling.
    let gas = HEDERA_GAS[gasKey];
    if (rail === "hedera") {
      try {
        const est = await p.estimateContractGas({ address, abi, functionName, args, account: acct });
        gas = (est * 13n) / 10n;
      } catch {
        /* reverts or the estimate failed: keep the fixed limit; the simulation below gives the reason */
      }
    }
    try {
      await p.simulateContract({ address, abi, functionName, args, account: acct, ...(rail === "hedera" ? { gas } : {}) });
    } catch (err) {
      simReason = revertReason(err);
      if (!always) return { hash: "", reverted: true, detail: simReason };
    }
    const w = createWalletClient({ account: acct, chain: viemChain(rail), transport: transport(rail) });
    let hash: Hex;
    try {
      if (rail === "hedera") {
        const gasPrice = await p.getGasPrice();
        hash = await w.writeContract({ address, abi, functionName, args, chain: hederaTestnet, account: acct, gas, gasPrice, type: "legacy" });
      } else {
        hash = await w.writeContract({ address, abi, functionName, args, chain: sepolia, account: acct, ...(always && simReason ? { gas: 500_000n } : {}) });
      }
    } catch (err) {
      return { hash: "", reverted: true, detail: `not sent: ${simReason ?? revertReason(err)}` };
    }
    let receipt;
    try {
      receipt = await p.waitForTransactionReceipt({ hash, timeout: 120_000, pollingInterval: 2_000 });
    } catch {
      // sent but not confirmed in time: the runtime reads the chain's state on its next wake
      return { hash, reverted: false, detail: "sent; confirmation not seen yet" };
    }
    if (receipt.status !== "success") {
      const out = rail === "hedera" && receipt.gasUsed >= gas ? "out of gas" : undefined;
      return { hash, reverted: true, detail: simReason ?? out ?? "reverted" };
    }
    return { hash, reverted: false, logs: receipt.logs as unknown as { address: string; topics: Hex[]; data: Hex }[] };
  }

  async setApprovalKey(rail: Rail, vault: Hex, qx: Hex, qy: Hex): Promise<TxResult> {
    return this.send(rail, 9, vault, VAULT_ABI, "setApprovalKey", [qx, qy], "setApprovalKey");
  }

  async fundTask(rail: Rail, vault: Hex, t: TaskRequest, approval: Hex, always = false): Promise<FundResult> {
    const phone = approval !== "0x" && approval.length > 2;
    const req = {
      taskId: t.taskId, helperName: dnsEncode(t.helperName), helper: t.helper, amount: t.amount, fee: t.fee,
      deadline: t.deadline, maxIn: t.maxIn,
    };
    const res = await this.send(rail, 1, vault, VAULT_ABI, "fundTask", [req, approval], phone ? (t.maxIn > 0n ? "fundTaskPhoneSwap" : "fundTaskPhone") : "fundTaskServer", always);
    let shortfall = 0n;
    let spentIn = 0n;
    for (const log of res.logs ?? []) {
      try {
        const ev = decodeEventLog({ abi: VAULT_ABI, data: log.data, topics: log.topics as [Hex, ...Hex[]] });
        if (ev.eventName === "TaskFunded") {
          const a = ev.args as unknown as { shortfall: bigint; spentIn: bigint };
          shortfall = a.shortfall;
          spentIn = a.spentIn;
        }
      } catch {
        /* another contract's log */
      }
    }
    return { hash: res.hash, reverted: res.reverted, detail: res.detail, shortfall, spentIn };
  }

  async getTask(rail: Rail, taskId: Hex): Promise<EscrowTask | null> {
    const c = this.must(rail);
    const t = (await this.pub(rail).readContract({ address: c.escrow, abi: ESCROW_ABI, functionName: "getTask", args: [taskId] })) as {
      payer: Hex; helper: Hex; amount: bigint; fee: bigint; deadline: bigint; settleableAt: bigint; state: number; objections: number; proofHash: Hex;
    };
    const state = ESCROW_STATES[Number(t.state)] ?? "None";
    if (state === "None") return null;
    return {
      payer: t.payer, helper: t.helper, amount: t.amount, fee: t.fee, deadline: BigInt(t.deadline), settleableAt: BigInt(t.settleableAt),
      state, objections: Number(t.objections), proofHash: t.proofHash,
    };
  }

  async reportDone(rail: Rail, helperKey: number, taskId: Hex, proofHash: Hex): Promise<TxResult> {
    const { logs: _l, ...r } = await this.send(rail, helperKey, this.must(rail).escrow, ESCROW_ABI, "reportDone", [taskId, proofHash], "reportDone");
    return r;
  }

  async proposeRelease(rail: Rail, taskId: Hex, checked: boolean): Promise<TxResult> {
    const { logs: _l, ...r } = await this.send(rail, 2, this.must(rail).escrow, ESCROW_ABI, "proposeRelease", [taskId, checked], "proposeRelease");
    return r;
  }

  async proposeRefund(rail: Rail, taskId: Hex): Promise<TxResult> {
    const { logs: _l, ...r } = await this.send(rail, 2, this.must(rail).escrow, ESCROW_ABI, "proposeRefund", [taskId], "proposeRefund");
    return r;
  }

  async settle(rail: Rail, taskId: Hex): Promise<SettleResult> {
    const res = await this.send(rail, 2, this.must(rail).escrow, ESCROW_ABI, "settle", [taskId], "settle");
    let toHelper = false;
    let toHelperAmount = 0n;
    let commission = 0n;
    let refunded = 0n;
    for (const log of res.logs ?? []) {
      try {
        const ev = decodeEventLog({ abi: ESCROW_ABI, data: log.data, topics: log.topics as [Hex, ...Hex[]] });
        if (ev.eventName === "Settled") {
          const a = ev.args as unknown as { toHelper: boolean; toHelperAmount: bigint; commissionPaid: bigint; refunded: bigint };
          toHelper = a.toHelper;
          toHelperAmount = a.toHelperAmount;
          commission = a.commissionPaid;
          refunded = a.refunded;
        }
      } catch {
        /* not ours */
      }
    }
    return { hash: res.hash, reverted: res.reverted, detail: res.detail, toHelper, toHelperAmount, commission, refunded };
  }
}

export function makeRealChain(env: Env): Chain {
  return new RealChain(env);
}

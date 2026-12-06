// A simulated chain for SIMULATE=1: the vault's tiers, caps, nonce and approval check, the shortfall swap,
// and the escrow's states with the real cool-off timing. State lives in the Market Durable Object's storage.
import { constants } from "../config";
import type { Rail } from "../env";
import { randomHex } from "../money";
import { approvalMessage, verifyP256 } from "./approval";
import type {
  CapsRaw,
  Chain,
  EscrowState,
  EscrowTask,
  FundResult,
  Hex,
  RailConfig,
  SettleResult,
  TaskRequest,
  TxResult,
  WalletRaw,
} from "./types";

export interface JsonStore {
  get<T>(key: string): T | undefined;
  put(key: string, value: unknown): void;
}

export const SIM_ADDRESSES: Record<Rail, RailConfig> = {
  sepolia: {
    chainId: constants.sepolia.chainId,
    escrow: "0x5e5c000000000000000000000000000000000001",
    vaults: { phone: "0x5e5c0000000000000000000000000000000000a1", board: "0x5e5c0000000000000000000000000000000000b1" },
    usdc: constants.sepolia.usdc as Hex,
  },
  hedera: {
    chainId: constants.hederaTestnet.chainId,
    escrow: "0x4ede000000000000000000000000000000000001",
    vaults: { phone: "0x4ede0000000000000000000000000000000000a1", board: "0x4ede0000000000000000000000000000000000b1" },
    usdc: constants.hederaTestnet.usdc as Hex,
  },
};

// Simulated prices, set to what the two test pools quoted on 6 December 2026 so a simulated run
// sells about what a real one does. Neither is a market price.
const USDC_PER_WETH = 46_700n; // Sepolia 0.05% pool: 1 WETH = about 46,700 test USDC
const TINYBAR_PER_100_USDC_UNITS = 4_148n; // SaucerSwap testnet: 1 USDC = about 0.4148 HBAR

type VaultState = {
  rail: Rail;
  usdc: string;
  native: string;
  caps: { phone: Record<string, string>; server: Record<string, string>; maxFee: string };
  spent: { day: string; week: string; serverDay: string; serverWeek: string; dayIdx: number; weekIdx: number };
  nonce: string;
  key?: { x: string; y: string };
};

type EscrowRow = {
  payer: string;
  helper: string;
  helperName: string;
  amount: string;
  fee: string;
  deadline: string;
  settleableAt: string;
  state: EscrowState;
  objections: number;
  proofHash: string;
};

function capsFrom(c: { perTask: string; perDay: string; perWeek: string }) {
  return { perTask: c.perTask, perDay: c.perDay, perWeek: c.perWeek };
}

function freshVault(rail: Rail, which: "phone" | "board"): VaultState {
  const railKey = rail === "sepolia" ? "sepolia" : "hederaTestnet";
  const caps = which === "board" ? constants.demo.caps.board : constants.demo.caps[railKey];
  const f = constants.demo.funding[railKey][which === "phone" ? "phoneVault" : "boardVault"] as Record<string, string>;
  const native = rail === "sepolia" ? BigInt(f.weth) : BigInt(f.hbar) * 100_000_000n;
  return {
    rail,
    usdc: f.usdc,
    native: native.toString(),
    caps: { phone: capsFrom(caps.phone), server: capsFrom(caps.server), maxFee: constants.demo.caps.maxFee },
    spent: { day: "0", week: "0", serverDay: "0", serverWeek: "0", dayIdx: 0, weekIdx: 0 },
    nonce: "0",
  };
}

export class SimChain implements Chain {
  readonly mode = "simulated" as const;
  constructor(
    private store: JsonStore,
    private resolveName: (name: string, rail: Rail) => string | undefined,
    private coolOffMs: { checked: number; unchecked: number },
  ) {}

  config(rail: Rail): RailConfig {
    return SIM_ADDRESSES[rail];
  }

  /** Puts every vault back to its starting balances and clears the escrow. */
  reset(extra: { rail: Rail; address: string }[] = []): void {
    for (const { rail, address } of extra) {
      const key = this.vaultKey(rail, address);
      const prev = this.store.get<VaultState>(key);
      this.store.put(key, { ...freshVault(rail, "phone"), key: prev?.key });
    }
    for (const rail of ["sepolia", "hedera"] as Rail[]) {
      for (const which of ["phone", "board"] as const) {
        const key = this.vaultKey(rail, SIM_ADDRESSES[rail].vaults[which]);
        const prev = this.store.get<VaultState>(key);
        this.store.put(key, { ...freshVault(rail, which), key: prev?.key }); // the approval key stays
      }
    }
    this.store.put("sim:escrow", {});
  }

  private vaultKey(rail: Rail, vault: string) {
    return `sim:vault:${rail}:${vault.toLowerCase()}`;
  }

  private vault(rail: Rail, vault: Hex): VaultState {
    const key = this.vaultKey(rail, vault);
    let v = this.store.get<VaultState>(key);
    if (!v) {
      const cfg = SIM_ADDRESSES[rail];
      const which = vault.toLowerCase() === cfg.vaults.board.toLowerCase() ? "board" : "phone";
      v = freshVault(rail, which);
      this.store.put(key, v);
    }
    const now = Math.floor(Date.now() / 1000);
    const dayIdx = Math.floor(now / 86400);
    const weekIdx = Math.floor(now / (7 * 86400));
    if (v.spent.dayIdx !== dayIdx) Object.assign(v.spent, { day: "0", serverDay: "0", dayIdx });
    if (v.spent.weekIdx !== weekIdx) Object.assign(v.spent, { week: "0", serverWeek: "0", weekIdx });
    return v;
  }

  private escrow(): Record<string, EscrowRow> {
    return this.store.get<Record<string, EscrowRow>>("sim:escrow") ?? {};
  }

  private saveEscrow(e: Record<string, EscrowRow>) {
    this.store.put("sim:escrow", e);
  }

  private capsRaw(v: VaultState): CapsRaw {
    const c = (x: Record<string, string>) => ({ perTask: BigInt(x.perTask), perDay: BigInt(x.perDay), perWeek: BigInt(x.perWeek) });
    return { phone: c(v.caps.phone), server: c(v.caps.server), maxFee: BigInt(v.caps.maxFee) };
  }

  async wallet(rail: Rail, vault: Hex): Promise<WalletRaw> {
    const v = this.vault(rail, vault);
    return {
      usdc: BigInt(v.usdc),
      native: BigInt(v.native),
      caps: this.capsRaw(v),
      spent: { day: BigInt(v.spent.day), week: BigInt(v.spent.week), serverDay: BigInt(v.spent.serverDay), serverWeek: BigInt(v.spent.serverWeek) },
      nonce: BigInt(v.nonce),
    };
  }

  async quote(rail: Rail, shortfall: bigint): Promise<bigint> {
    if (shortfall <= 0n) return 0n;
    // WETH wei = units * 1e18 / (1e6 * USDC_PER_WETH), rounded up
    if (rail === "sepolia") return (shortfall * 10n ** 12n + USDC_PER_WETH - 1n) / USDC_PER_WETH;
    return (shortfall * TINYBAR_PER_100_USDC_UNITS + 99n) / 100n; // tinybar, rounded up
  }

  async setApprovalKey(rail: Rail, vault: Hex, qx: Hex, qy: Hex): Promise<TxResult> {
    const v = this.vault(rail, vault);
    v.key = { x: qx, y: qy };
    this.store.put(this.vaultKey(rail, vault), v);
    return { hash: randomHex(32), reverted: false };
  }

  async fundTask(rail: Rail, vault: Hex, t: TaskRequest, approval: Hex): Promise<FundResult> {
    const hash = randomHex(32);
    const no = (detail: string): FundResult => ({ hash, reverted: true, detail, shortfall: 0n, spentIn: 0n });
    const v = this.vault(rail, vault);
    const caps = this.capsRaw(v);
    let tier: "phone" | "server" = "server";
    if (approval !== "0x" && approval.length > 2) {
      if (!v.key || approval.length !== 2 + 128) return no("BadApproval");
      const msg = await approvalMessage({
        vault, chainId: SIM_ADDRESSES[rail].chainId, nonce: BigInt(v.nonce), taskId: t.taskId, helperName: t.helperName,
        helper: t.helper, amount: t.amount, fee: t.fee, deadline: t.deadline, maxIn: t.maxIn,
      });
      if (!(await verifyP256(v.key, msg, approval))) return no("BadApproval");
      tier = "phone";
    }
    const x = t.amount + t.fee;
    const s = { day: BigInt(v.spent.day), week: BigInt(v.spent.week), serverDay: BigInt(v.spent.serverDay), serverWeek: BigInt(v.spent.serverWeek) };
    if (t.fee > caps.maxFee) return no("FeeTooHigh");
    const limits = tier === "phone" ? caps.phone : caps.server;
    if (x > limits.perTask) return no("OverCap(1)");
    if (tier === "server") {
      if (s.serverDay + x > caps.server.perDay) return no("OverCap(2)");
      if (s.serverWeek + x > caps.server.perWeek) return no("OverCap(3)");
    }
    if (s.day + x > caps.phone.perDay) return no("OverCap(2)");
    if (s.week + x > caps.phone.perWeek) return no("OverCap(3)");
    const resolved = this.resolveName(t.helperName, rail);
    if (rail === "sepolia" && (!resolved || resolved.toLowerCase() !== t.helper.toLowerCase())) return no("HelperMismatch");
    if (BigInt(t.helper) === 0n) return no("HelperMismatch");
    const esc = this.escrow();
    const ekey = `${rail}:${t.taskId.toLowerCase()}`;
    if (esc[ekey]) return no("task exists");

    let usdc = BigInt(v.usdc);
    let native = BigInt(v.native);
    let shortfall = 0n;
    let spentIn = 0n;
    if (usdc < x) {
      shortfall = x - usdc;
      spentIn = await this.quote(rail, shortfall);
      if (spentIn > t.maxIn || spentIn > native) return no("PriceAboveLimit");
      native -= spentIn;
      usdc += shortfall;
    }
    usdc -= x;
    if (tier === "phone") v.nonce = (BigInt(v.nonce) + 1n).toString();
    v.usdc = usdc.toString();
    v.native = native.toString();
    v.spent.day = (s.day + x).toString();
    v.spent.week = (s.week + x).toString();
    if (tier === "server") {
      v.spent.serverDay = (s.serverDay + x).toString();
      v.spent.serverWeek = (s.serverWeek + x).toString();
    }
    this.store.put(this.vaultKey(rail, vault), v);
    esc[ekey] = {
      payer: vault, helper: t.helper, helperName: t.helperName, amount: t.amount.toString(), fee: t.fee.toString(),
      deadline: t.deadline.toString(), settleableAt: "0", state: "Funded", objections: 0, proofHash: `0x${"0".repeat(64)}`,
    };
    this.saveEscrow(esc);
    return { hash, reverted: false, shortfall, spentIn };
  }

  async getTask(rail: Rail, taskId: Hex): Promise<EscrowTask | null> {
    const r = this.escrow()[`${rail}:${taskId.toLowerCase()}`];
    if (!r) return null;
    return {
      payer: r.payer as Hex, helper: r.helper as Hex, amount: BigInt(r.amount), fee: BigInt(r.fee), deadline: BigInt(r.deadline),
      settleableAt: BigInt(r.settleableAt), state: r.state, objections: r.objections, proofHash: r.proofHash as Hex,
    };
  }

  private mutate(rail: Rail, taskId: Hex, f: (r: EscrowRow) => string | null): TxResult {
    const hash = randomHex(32);
    const esc = this.escrow();
    const r = esc[`${rail}:${taskId.toLowerCase()}`];
    if (!r) return { hash, reverted: true, detail: "no such task" };
    const err = f(r);
    if (err) return { hash, reverted: true, detail: err };
    this.saveEscrow(esc);
    return { hash, reverted: false };
  }

  async reportDone(rail: Rail, _helperKey: number, taskId: Hex, proofHash: Hex): Promise<TxResult> {
    return this.mutate(rail, taskId, (r) => {
      if (r.state !== "Funded") return `not funded (${r.state})`;
      r.state = "Reported";
      r.proofHash = proofHash;
      return null;
    });
  }

  async proposeRelease(rail: Rail, taskId: Hex, checked: boolean): Promise<TxResult> {
    return this.mutate(rail, taskId, (r) => {
      if (!["Funded", "Reported", "Frozen"].includes(r.state)) return `cannot propose from ${r.state}`;
      r.state = "ReleaseProposed";
      const ms = checked ? this.coolOffMs.checked : this.coolOffMs.unchecked;
      r.settleableAt = Math.floor((Date.now() + ms) / 1000).toString();
      return null;
    });
  }

  async proposeRefund(rail: Rail, taskId: Hex): Promise<TxResult> {
    return this.mutate(rail, taskId, (r) => {
      if (!["Funded", "Frozen"].includes(r.state)) return `cannot refund from ${r.state}`;
      r.state = "RefundProposed";
      r.settleableAt = Math.floor((Date.now() + this.coolOffMs.checked) / 1000).toString();
      return null;
    });
  }

  async settle(rail: Rail, taskId: Hex): Promise<SettleResult> {
    let toHelper = false;
    let toHelperAmount = 0n;
    let commission = 0n;
    let refunded = 0n;
    let payer = "";
    let total = 0n;
    const res = this.mutate(rail, taskId, (r) => {
      if (r.state !== "ReleaseProposed" && r.state !== "RefundProposed") return `nothing to settle (${r.state})`;
      if (Date.now() / 1000 < Number(r.settleableAt)) return "still cooling off";
      total = BigInt(r.amount) + BigInt(r.fee);
      if (r.state === "ReleaseProposed") {
        toHelper = true;
        commission = BigInt(constants.demo.commission);
        toHelperAmount = total - commission;
      } else {
        refunded = total;
        payer = r.payer;
      }
      r.state = "Settled";
      return null;
    });
    if (!res.reverted && refunded > 0n) {
      const v = this.vault(rail, payer as Hex);
      v.usdc = (BigInt(v.usdc) + refunded).toString();
      this.store.put(this.vaultKey(rail, payer), v);
    }
    return { ...res, toHelper, toHelperAmount, commission, refunded };
  }
}

// One interface for the simulated and the real chain. Both live inside the Market Durable Object,
// so every transaction from one key is sent from one place, one at a time.
import type { Rail } from "../env";

export type Hex = `0x${string}`;

export type CapsRaw = {
  phone: { perTask: bigint; perDay: bigint; perWeek: bigint };
  server: { perTask: bigint; perDay: bigint; perWeek: bigint };
  maxFee: bigint;
};

export type WalletRaw = {
  usdc: bigint;
  native: bigint; // WETH wei or tinybar
  caps: CapsRaw;
  spent: { day: bigint; week: bigint; serverDay: bigint; serverWeek: bigint };
  nonce: bigint;
};

export type TaskRequest = {
  taskId: Hex;
  helperName: string; // full ENS name; DNS-encoded on the way in
  helper: Hex;
  amount: bigint;
  fee: bigint;
  deadline: bigint;
  maxIn: bigint;
};

export type TxResult = {
  hash: string;
  reverted: boolean;
  detail?: string; // the revert reason, in plain words for the log
};

export type FundResult = TxResult & { shortfall: bigint; spentIn: bigint };

export type SettleResult = TxResult & { toHelper: boolean; toHelperAmount: bigint; commission: bigint; refunded: bigint };

export const ESCROW_STATES = ["None", "Funded", "Reported", "ReleaseProposed", "RefundProposed", "Frozen", "Settled"] as const;
export type EscrowState = (typeof ESCROW_STATES)[number];

export type EscrowTask = {
  payer: Hex;
  helper: Hex;
  amount: bigint;
  fee: bigint;
  deadline: bigint;
  settleableAt: bigint;
  state: EscrowState;
  objections: number;
  proofHash: Hex;
};

export type RailConfig = {
  chainId: number;
  escrow: Hex;
  vaults: { phone: Hex; board: Hex };
  usdc: Hex;
};

export interface Chain {
  readonly mode: "simulated" | "real";
  config(rail: Rail): RailConfig | null;
  wallet(rail: Rail, vault: Hex): Promise<WalletRaw>;
  /** Native in (WETH wei or tinybar) for exactly `shortfall` USDC units. */
  quote(rail: Rail, shortfall: bigint): Promise<bigint>;
  setApprovalKey(rail: Rail, vault: Hex, qx: Hex, qy: Hex): Promise<TxResult>;
  /** `always` sends even when a simulation says it will revert (the demo's forced send). */
  fundTask(rail: Rail, vault: Hex, t: TaskRequest, approval: Hex, always?: boolean): Promise<FundResult>;
  getTask(rail: Rail, taskId: Hex): Promise<EscrowTask | null>;
  reportDone(rail: Rail, helperKey: number, taskId: Hex, proofHash: Hex): Promise<TxResult>;
  proposeRelease(rail: Rail, taskId: Hex, checked: boolean): Promise<TxResult>;
  proposeRefund(rail: Rail, taskId: Hex): Promise<TxResult>;
  settle(rail: Rail, taskId: Hex): Promise<SettleResult>;
}

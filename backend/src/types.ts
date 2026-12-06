// Shapes frozen in shared/api.md.
import type { Rail } from "./env";
export type { Rail } from "./env";

export type Caps = { perTask: string; perWeek: string; maxFee: string; serverPerTask: string; serverPerWeek: string };

export type Plan = {
  caps: Caps;
  hiring: { bills: boolean };
  swapAllowed: boolean;
};

export type ItemStatus = "open" | "in_progress" | "held" | "settling" | "done";

export type Item = {
  id: string;
  title: string;
  kind: "bill" | "reminder";
  critical: boolean;
  category?: string; // bills only: "phone" | "utilities" | "insurance"
  biller?: string;
  amount?: string;
  reference?: string;
  dueAt?: string;
  status: ItemStatus;
};

export type P256Key = { x: string; y: string };

export type TaskState =
  | "posted"
  | "chosen"
  | "held"
  | "funded"
  | "reported"
  | "proposed"
  | "settled"
  | "refunded"
  | "declined";

export type Bid = { helper: string; fee: string; turnaroundHours: number; rail: Rail; at: string };

export type Funding = {
  decision: "fund" | "wait" | "hold" | "decline";
  reason: string;
  tier?: "phone" | "server";
  shortfall?: string;
  sold?: string;
  tx?: string;
  explorerUrl?: string;
};

export type Task = {
  id: string;
  itemId: string;
  rail?: Rail;
  state: TaskState;
  title: string;
  category: string;
  amount: string;
  maxFee: string;
  deadline: string;
  bids: Bid[];
  chosen?: { helper: string; fee: string; reason: string };
  funding?: Funding;
  settleableAt?: string;
  byServerAlone: boolean;
  createdAt?: string; // added for the board: newest first
};

export type Helper = {
  name: string;
  label: string;
  addresses: { sepolia?: string; hedera?: string };
  context: unknown | null;
  endpoint: string | null;
  payment: { rail: Rail; token: string } | null;
  record: { done: number; disputed: number } | null;
};

export type FeedType =
  | "note"
  | "task.posted"
  | "bid.received"
  | "bid.chosen"
  | "funding.decided"
  | "funding.held"
  | "approval.request"
  | "tx.sent"
  | "tx.confirmed"
  | "helper.done"
  | "evidence"
  | "settlement.proposed"
  | "settlement.objected"
  | "settlement.settled"
  | "continuation.started"
  | "continuation.ended";

export type FeedEvent = {
  seq: number;
  at: string;
  type: FeedType;
  taskId?: string;
  itemId?: string;
  line: string;
  data?: Record<string, unknown>;
};

export type ApprovalRequest = {
  requestId: string;
  rail: Rail;
  chainId: number;
  vault: string;
  nonce: string;
  taskId: string;
  helperName: string;
  helper: string;
  amountUnits: string;
  feeUnits: string;
  deadline: string;
  maxIn: string;
  display: { amount: string; fee: string; swap: string | null; helper: string };
  expiresAt: string;
};

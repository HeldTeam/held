// The task-log entry. Frozen in shared/task-log.md.
import type { Rail } from "../env";

export type LogStep =
  | "task.posted"
  | "bid.chosen"
  | "funding.decided"
  | "funding.sent"
  | "funding.held"
  | "funding.refused"
  | "evidence.weighed"
  | "settlement.proposed"
  | "settlement.settled"
  | "continuation.started"
  | "continuation.ended";

export interface LogEntry {
  v: 1;
  task: string;
  step: LogStep;
  rail?: Rail;
  tier?: "phone" | "server";
  facts?: Record<string, string>;
  decision?: string;
  reason?: string;
  tx?: string;
  at: string;
}

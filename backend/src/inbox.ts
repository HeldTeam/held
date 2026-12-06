// POST /v1/inbox/:token — signed submissions from helper agents, for one task.
import type { Env } from "./env";
import { verifySubmission } from "./directory";
import { marketStub, runtimeStub } from "./stubs";

export type InboxBody =
  | { type: "bid"; fee: string; turnaroundHours: number }
  | { type: "done"; proofRef: string }
  | { type: "cancel" }
  | { type: "message"; text: string };

export async function handleInbox(
  env: Env,
  token: string,
  sub: { from?: unknown; signature?: unknown; body?: unknown },
): Promise<{ accepted: boolean; reason?: string }> {
  const from = typeof sub.from === "string" ? sub.from.trim().toLowerCase() : "";
  const signature = typeof sub.signature === "string" ? sub.signature : "";
  const body = typeof sub.body === "string" ? sub.body : "";
  if (!from || !/^0x[0-9a-fA-F]+$/.test(signature) || !body) return { accepted: false, reason: "from, signature and body are required" };
  if (body.length > 4000) return { accepted: false, reason: "body too long" };
  const target = await marketStub(env).lookupInbox(token);
  if (!target) return { accepted: false, reason: "unknown inbox" };
  let parsed: InboxBody;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { accepted: false, reason: "body is not JSON" };
  }
  if (!parsed || typeof parsed !== "object" || !["bid", "done", "cancel", "message"].includes((parsed as { type: string }).type)) {
    return { accepted: false, reason: "unknown body type" };
  }
  let ok = false;
  try {
    ok = await verifySubmission(env, from, body, signature as `0x${string}`);
  } catch (err) {
    return { accepted: false, reason: `could not check the name: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!ok) return { accepted: false, reason: "signature does not match the name" };
  return runtimeStub(env, target.runtimeId).submit(target.taskId, from, parsed);
}

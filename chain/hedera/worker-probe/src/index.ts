// Probe Worker for the task log. GET /submit writes a test entry, GET /read reads back.
import { readEntries, submitEntry } from "../../../../backend/src/log";
import type { Env } from "../../../../backend/src/env";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const topic = url.searchParams.get("topic");
    const e: Env = { ...env, LOG_TOPIC_ID: topic ?? env.LOG_TOPIC_ID, SIMULATE: url.searchParams.get("sim") ?? env.SIMULATE };
    try {
      if (url.pathname === "/submit") {
        const id = crypto.getRandomValues(new Uint8Array(32));
        const task = "0x" + Array.from(id, (b) => b.toString(16).padStart(2, "0")).join("");
        const t0 = Date.now();
        const r = await submitEntry(e, {
          v: 1,
          task,
          step: "task.posted",
          rail: "hedera",
          reason: "Probe entry from workerd: checks that the task log submits from a Cloudflare Worker.",
          at: new Date().toISOString(),
        });
        return Response.json({ task, ms: Date.now() - t0, ...r });
      }
      if (url.pathname === "/sdk") {
        // Offline check: the SDK loads in workerd and its SHA-384 (the 4856 fault) works with the shim.
        const sdk = await import("@hiero-ledger/sdk");
        const key = sdk.PrivateKey.generateECDSA();
        const tx = new sdk.TopicMessageSubmitTransaction()
          .setTopicId(sdk.TopicId.fromString("0.0.1"))
          .setMessage("probe")
          .setNodeAccountIds([sdk.AccountId.fromString("0.0.3")])
          .setTransactionId(sdk.TransactionId.generate(sdk.AccountId.fromString("0.0.2")))
          .freeze();
        await tx.sign(key);
        const hash = await tx.getTransactionHash();
        return Response.json({ ok: true, hashBytes: hash.length, hasWindow: typeof (globalThis as any).window });
      }
      if (url.pathname === "/read") return Response.json(await readEntries(e, Number(url.searchParams.get("limit") ?? 10)));
      return new Response("GET /submit or /read (?topic=0.0.x, ?sim=1)", { status: 404 });
    } catch (err) {
      return Response.json({ error: String(err), stack: (err as Error)?.stack }, { status: 500 });
    }
  },
};

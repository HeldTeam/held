// The Worker: routes from shared/api.md. Runtime routes are forwarded to the user's Runtime Durable Object;
// everything shared (chain, helpers, task index, log, demo clock) goes through the one Market Durable Object.
import { chainId, constants, explorer, addressUrl, parentName, simulate, KEY } from "./config";
import { checkName } from "./directory";
import type { Env, Rail } from "./env";
import { handleInbox } from "./inbox";
import { account } from "./keys";
import { randomToken } from "./money";
import { DEMO_RUNTIME_ID, marketStub, runtimeStub } from "./stubs";
import { extractFacts } from "./ai/decide";
import type { Hex } from "./chain/types";
import type { Item, Plan } from "./types";
import identity from "../../chain/hedera/identity.json";

export { Runtime } from "./runtime";
export { Market } from "./market";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });
}

function withCors(res: Response): Response {
  if (res.status === 101 || res.webSocket) return res;
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v);
  return out;
}

async function body(request: Request): Promise<Record<string, unknown>> {
  return (await request.json().catch(() => ({}))) as Record<string, unknown>;
}

function isKey(k: unknown): k is { x: string; y: string } {
  const o = k as { x?: unknown; y?: unknown };
  return !!o && typeof o.x === "string" && typeof o.y === "string" && /^0x[0-9a-fA-F]{64}$/.test(o.x) && /^0x[0-9a-fA-F]{64}$/.test(o.y);
}

const DEMO_PLAN: Plan = {
  caps: { perTask: "20.00", perWeek: "120.00", maxFee: "6.00", serverPerTask: "20.00", serverPerWeek: "120.00" },
  hiring: { bills: true },
  swapAllowed: true,
};

async function railVaults(env: Env, which: "phone" | "board") {
  const market = marketStub(env);
  const out: Record<Rail, Hex | null> = { sepolia: null, hedera: null };
  for (const rail of ["sepolia", "hedera"] as Rail[]) {
    const cfg = await market.railConfig(rail);
    out[rail] = cfg?.vaults[which] ?? null;
  }
  return out;
}

async function createRuntime(env: Env, request: Request, origin: string): Promise<Response> {
  const b = await body(request);
  const plan = b.plan as Plan | undefined;
  const items = b.items as Item[] | undefined;
  const phone = b.phone as { approvalKey?: unknown; userKey?: unknown } | undefined;
  if (!plan?.caps || !Array.isArray(items) || !phone || !isKey(phone.approvalKey)) {
    return json({ error: "plan, items and phone.approvalKey { x, y } are required" }, 400);
  }
  const market = marketStub(env);
  await market.setOrigin(origin);
  const id = randomToken(16);
  const token = randomToken(24);
  const vaults = await railVaults(env, "phone");
  if (simulate(env)) {
    // each runtime gets its own simulated phone vaults, so parallel test runs never swap each other's approval key
    vaults.sepolia = `0x5e5ca1${id}00` as Hex;
    vaults.hedera = `0x4edea1${id}00` as Hex;
  }
  // Key 9 stands in for the user's passkey and sets the phone's approval key on both phone vaults.
  const set = await Promise.all(
    (["sepolia", "hedera"] as Rail[]).map(async (rail) => {
      const v = vaults[rail];
      if (!v) return { rail, ok: false, detail: "no vault deployed" };
      try {
        const key = phone.approvalKey as { x: string; y: string };
        const r = await market.setApprovalKey(rail, v, key.x as Hex, key.y as Hex);
        return { rail, ok: !r.reverted, tx: r.hash, detail: r.detail };
      } catch (err) {
        return { rail, ok: false, detail: err instanceof Error ? err.message : String(err) };
      }
    }),
  );
  await runtimeStub(env, id).create({
    id, token, kind: "phone", origin, plan, items, vaults,
    phone: { approvalKey: phone.approvalKey as { x: string; y: string }, userKey: isKey(phone.userKey) ? phone.userKey : undefined },
  });
  await market.addRuntime(id);
  const vaultOut = (rail: Rail) =>
    vaults[rail] ? { address: vaults[rail], chainId: chainId(rail), explorerUrl: addressUrl(rail, vaults[rail]!) } : null;
  return json({ id, token, vaults: { sepolia: vaultOut("sepolia"), hedera: vaultOut("hedera") }, approvalKeySet: set });
}

async function ensureDemo(env: Env, origin: string) {
  const rt = runtimeStub(env, DEMO_RUNTIME_ID);
  if (!(await rt.exists())) {
    await rt.create({
      id: DEMO_RUNTIME_ID, token: randomToken(24), kind: "demo", origin, plan: DEMO_PLAN, items: [],
      phone: null, vaults: await railVaults(env, "board"),
    });
    await marketStub(env).addRuntime(DEMO_RUNTIME_ID);
  }
  return rt;
}

const DEMO_ITEMS: Record<string, { title: string; category: string; biller: string; amount: string }> = {
  "small-sepolia": { title: "Phone top-up", category: "phone", biller: "Telco", amount: "8.00" },
  "small-hedera": { title: "Power bill", category: "utilities", biller: "PowerCo", amount: "8.00" },
  "large-hedera": { title: "Car insurance", category: "insurance", biller: "SafeDrive", amount: "30.00" },
};

function agentCard(env: Env, origin: string) {
  return {
    name: `agent.${parentName(env)}`,
    description: "HELD keeps a person's essential bills paid while they are unwell or away. It hires human helpers and holds the money in escrow until the bill is confirmed paid.",
    url: `${origin}/v1/inbox`,
    version: "0.1.0",
    capabilities: { streaming: false },
    skills: [
      {
        id: "bill-payment",
        name: "Bill payment tasks",
        description: "Posts bill-payment tasks to helpers named under the parent ENS name, takes signed bids at a per-task inbox, and pays through escrow.",
      },
    ],
    submissions: {
      endpoint: `${origin}/v1/inbox/{token}`,
      format: "{ from: <ens name>, signature: EIP-191 personal_sign over body, body: <json string> }",
      bodies: ["bid { fee, turnaroundHours }", "done { proofRef }", "cancel", "message { text }"],
    },
    identity: { ens: `agent.${parentName(env)}`, address: env.DEMO_MNEMONIC ? account(env, KEY.server).address : null },
    log: { hedera: { topicId: env.LOG_TOPIC_ID || null } },
  };
}

function agentRegistration(env: Env, origin: string) {
  return {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: `agent.${parentName(env)}`,
    description: "HELD: hires human helpers to pay essential bills when its person goes quiet, with money held in escrow.",
    image: `${origin}/icon.svg`,
    services: [
      { name: "A2A", endpoint: `${origin}/.well-known/agent-card.json`, version: "0.3.0" },
      { name: "ENS", endpoint: `agent.${parentName(env)}` },
      { name: "web", endpoint: `${origin}/` },
    ],
    registrations: [{ agentId: Number(identity.agentId), agentRegistry: `eip155:${constants.hederaTestnet.chainId}:${identity.registry}` }],
    supportedTrust: ["reputation"],
  };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    const origin = url.origin;
    const p = url.pathname;
    const m = request.method;
    try {
      // ---- runtimes
      if (p === "/v1/runtimes" && m === "POST") return await createRuntime(env, request, origin);
      const rt = p.match(/^\/v1\/runtimes\/([0-9a-f]{32}|demo)(\/.*)?$/);
      if (rt) {
        if (rt[1] === DEMO_RUNTIME_ID && !(rt[2] ?? "").startsWith("/feed")) return json({ error: "not found" }, 404);
        return withCors(await runtimeStub(env, rt[1]).fetch(request));
      }

      // ---- inbox
      const inbox = p.match(/^\/v1\/inbox\/([A-Za-z0-9]+)$/);
      if (inbox && m === "POST") return json(await handleInbox(env, inbox[1], await body(request)));

      // ---- relay
      if (p === "/v1/ai/extract" && m === "POST") {
        const b = await body(request);
        if (typeof b.text !== "string" || !b.text.trim()) return json({ error: "text is required" }, 400);
        const { by: _by, ...facts } = await extractFacts(env, b.text);
        return json(facts);
      }

      // ---- market
      const market = marketStub(env);
      if (p === "/v1/market/tasks" && m === "GET") return json({ tasks: await market.listTasks() });
      if (p === "/v1/market/helpers" && m === "GET") return json({ parent: parentName(env), helpers: await market.helpers(origin) });
      const hn = p.match(/^\/v1\/market\/helpers\/([^/]+)$/);
      if (hn && m === "GET") return json(await checkName(env, decodeURIComponent(hn[1]).toLowerCase(), origin));
      if (p === "/v1/market/log" && m === "GET") {
        const topicId = simulate(env) ? null : env.LOG_TOPIC_ID || null;
        const entries = await market.logRead(Number(url.searchParams.get("limit") ?? 50));
        return json({ topicId, explorerUrl: topicId ? `${constants.hederaTestnet.explorer}/topic/${topicId}` : null, simulated: simulate(env), entries });
      }
      if (p === "/v1/market/config" && m === "GET") {
        const rails: Record<string, unknown> = {};
        for (const rail of ["sepolia", "hedera"] as Rail[]) {
          const cfg = await market.railConfig(rail);
          rails[rail] = cfg ? { chainId: cfg.chainId, escrow: cfg.escrow, vaults: cfg.vaults, usdc: cfg.usdc, explorer: explorer(rail) } : null;
        }
        // After a deploy the market object runs the previous version for a few minutes. `live` says when it has caught up.
        const built = await market.builtWith().catch(() => null);
        const version = env.CF_VERSION_METADATA?.id ?? null;
        return json({
          parent: parentName(env), rails, topicId: env.LOG_TOPIC_ID || null, simulated: simulate(env),
          chain: await market.chainMode().catch(() => "unavailable"),
          build: { worker: version, market: built?.version ?? null, live: Boolean(built) && built?.version === version, deployments: built?.deployments ?? null },
        });
      }

      // ---- helper agents
      const hp = p.match(/^\/v1\/helpers\/([a-z0-9-]+)\/(rfq|done|tasks)$/);
      if (hp) {
        const [, label, what] = hp;
        if (what === "rfq" && m === "POST") {
          const b = await body(request);
          for (const k of ["taskId", "title", "category", "amount", "maxFee", "deadline", "inbox"]) {
            if (typeof b[k] !== "string") return json({ error: `${k} is required` }, 400);
          }
          ctx.waitUntil(market.rfq(label, b as never).catch(() => undefined));
          return json({ ok: true });
        }
        if (what === "done" && m === "POST") {
          const b = await body(request);
          const res = await market.helperDone(label, String(b.taskId ?? ""));
          return json(res, res.ok ? 200 : 409);
        }
        if (what === "tasks" && m === "GET") return json({ tasks: await market.helperTasks(label) });
      }

      // ---- demo
      if (p === "/v1/demo/run" && m === "POST") {
        const b = await body(request);
        const kind = typeof b.item === "string" && DEMO_ITEMS[b.item] ? b.item : "small-sepolia";
        await market.setOrigin(origin);
        const demo = await ensureDemo(env, origin);
        const offset = await market.clockOffset();
        const spec = DEMO_ITEMS[kind];
        const item: Item = {
          id: `demo-${randomToken(4)}`, title: spec.title, kind: "bill", critical: true, category: spec.category, biller: spec.biller,
          amount: spec.amount, reference: `DEMO-${randomToken(3).toUpperCase()}`, dueAt: new Date(Date.now() + offset + 20 * 3600_000).toISOString(),
          status: "open",
        };
        return json({ taskId: await demo.demoItem(item) });
      }
      if (p === "/v1/demo/advance" && m === "POST") {
        const b = await body(request);
        const hours = Number(b.hours);
        if (!Number.isFinite(hours) || hours <= 0 || hours > 24 * 30) return json({ error: "hours must be a positive number" }, 400);
        const res = await market.advance(hours);
        const ids = await market.runtimeIds();
        await Promise.all(ids.map((id) => runtimeStub(env, id).poke().catch(() => undefined)));
        return json({ ok: true, now: res.now });
      }
      if (p === "/v1/demo/force" && m === "POST") {
        const b = await body(request);
        const found = await market.findTask(String(b.taskId ?? ""));
        if (!found) return json({ error: "no such task" }, 404);
        const res = await runtimeStub(env, found.runtimeId).force(String(b.taskId));
        if (!res.ok) return json({ error: res.reason }, 409);
        return json({ tx: res.tx, reverted: res.reverted, explorerUrl: res.explorerUrl, detail: res.detail });
      }

      // ---- identity
      if (p === "/.well-known/agent-card.json") return json(agentCard(env, origin));
      if (p === "/.well-known/agent-registration.json") return json(agentRegistration(env, origin));

      if (p.startsWith("/v1/")) return json({ error: "not found" }, 404);
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.log(`request ${m} ${p} threw: ${err instanceof Error ? err.stack : String(err)}`);
      return json({ error: "something went wrong on our side" }, 500);
    }
  },
};

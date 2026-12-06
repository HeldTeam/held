// Shared by record.mjs, join.mjs and vo.mjs: paths, the local Worker in simulation, the phone's part
// of the story (played through the Worker's API, as the app does), and the "director" a scene uses.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const OUT = join(HERE, "out");
export const PARTS = join(OUT, "parts");
export const SHOTS = join(OUT, "shots");
export const VO = join(HERE, "vo");
export const LIVE = process.env.HELD_LIVE ?? "https://held.olivemike.workers.dev";
export const PORT = Number(process.env.HELD_SIM_PORT ?? 8799);
export const SIM = `http://localhost:${PORT}`;
export const WORDS_PER_SECOND = 2.3;

for (const d of [OUT, PARTS, SHOTS, VO]) mkdirSync(d, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const pad2 = (n) => String(n).padStart(2, "0");
export const partName = (scene) => `${pad2(scene.n)}-${scene.slug}`;
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The words a narrator says for a scene. Sentences in [brackets] are optional and are left out unless asked for. */
export function spoken(say, withOptional = false) {
  const text = withOptional ? say.replace(/[\[\]]/g, "") : say.replace(/\[[^\]]*\]/g, "");
  return text.replace(/\s+/g, " ").trim();
}
export const wordCount = (text) => (text.match(/\S+/g) ?? []).length;

/** A recorded or generated voice file for a scene, if there is one: vo/NN-slug.(wav|m4a|mp3|aiff). */
export function voiceFile(scene) {
  const base = partName(scene);
  for (const f of existsSync(VO) ? readdirSync(VO) : []) {
    if (f.replace(/\.(wav|m4a|mp3|aiff|aac|flac)$/i, "") === base && f !== base) return join(VO, f);
  }
  return null;
}

export function mediaSeconds(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim();
  return Number(out);
}

/** How long a scene has to last for its narration: the audio file's length if there is one, the word count otherwise. */
export function narrationSeconds(scene) {
  const f = voiceFile(scene);
  if (f) return mediaSeconds(f);
  return wordCount(spoken(scene.say)) / WORDS_PER_SECOND;
}

// ---------------------------------------------------------------- the Worker, in simulation

/** Starts `wrangler dev` in SIMULATE mode with empty storage, so every take begins from the same state. */
export async function startSim({ rules = false } = {}) {
  const state = join(OUT, ".sim-state");
  rmSync(state, { recursive: true, force: true });
  const vars = {
    SIMULATE: "1",
    BID_WINDOW_SECONDS: "4",
    BASE_ALARM_SECONDS: "3",
    SILENT_SECONDS: "8",
    COOL_OFF_SECONDS: "4",
    COOL_OFF_UNCHECKED_SECONDS: "12",
    APPROVAL_TTL_SECONDS: "900",
    ...(rules ? { AI_MODE: "rules" } : {}),
  };
  const args = ["wrangler", "dev", "--port", String(PORT), "--inspector-port", String(PORT + 1), "--persist-to", state, "--show-interactive-dev-session=false"];
  for (const [k, v] of Object.entries(vars)) args.push("--var", `${k}:${v}`);
  const child = spawn("bunx", args, { cwd: join(HERE, "..", "backend"), stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1", FORCE_COLOR: "0" } });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const stop = () => { try { child.kill("SIGTERM"); } catch { /* gone */ } };
  process.on("exit", stop);
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    if (child.exitCode !== null) throw new Error(`wrangler dev stopped:\n${log.slice(-2000)}`);
    try {
      const res = await fetch(`${SIM}/v1/market/config`);
      if (res.ok && (await res.json()).simulated === true) return { stop, log: () => log };
    } catch { /* not up yet */ }
  }
  stop();
  throw new Error(`wrangler dev did not come up:\n${log.slice(-2000)}`);
}

// ---------------------------------------------------------------- the phone's part

const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h) => Uint8Array.from((h.replace(/^0x/, "").match(/../g) ?? []).map((x) => parseInt(x, 16)));
function word(v) {
  const out = new Uint8Array(32);
  for (let i = 31; i >= 0; i--) { out[i] = Number(v & 0xffn); v >>= 8n; }
  return out;
}
function dnsEncode(name) {
  const out = [];
  for (const l of name.split(".")) { const b = new TextEncoder().encode(l); out.push(b.length, ...b); }
  out.push(0);
  return Uint8Array.from(out);
}
/** The 352-byte message the phone signs (shared/contracts.md), rebuilt from the request's fields. */
async function approvalMessage(r) {
  const nameHash = new Uint8Array(await crypto.subtle.digest("SHA-256", dnsEncode(r.helperName)));
  const fields = [
    word(BigInt(r.vault)), word(BigInt(r.chainId)), word(BigInt(r.nonce)), word(1n), fromHex(r.taskId), nameHash,
    word(BigInt(r.helper)), word(BigInt(r.amountUnits)), word(BigInt(r.feeUnits)), word(BigInt(r.deadline)), word(BigInt(r.maxIn)),
  ];
  const msg = new Uint8Array(352);
  fields.forEach((f, i) => msg.set(f, i * 32));
  return msg;
}

/** The same bills the app is seeded with (ios/Held/Core/Seed.swift) and the plan from the README. */
export const BILLS = {
  phone: { title: "Pay $64.20 to Telco", biller: "Telco", amount: "64.20", reference: "TL-48213" },
  power: { title: "Pay $30 to Northside Power", biller: "Northside Power", amount: "30.00", reference: "NP-77120" },
  car: { title: "Pay $58 to Harbour Insurance", biller: "Harbour Insurance", amount: "58.00", reference: "HI-30981" },
};

/**
 * The story, as ordered steps. Each step has `act` (what the phone or a helper does, through the API) and
 * `settle` (wait until the Worker has finished reacting). A scene that presses a real button on camera calls
 * `settle(step)` afterwards instead of `run(step)`. `reach(step)` plays every earlier step off camera.
 */
export class Story {
  static ORDER = ["setup", "goQuiet", "approvePhoneBill", "miraPays", "billerConfirms", "phoneOff", "dayPasses", "force", "comeBack", "approveCar"];

  constructor(base = SIM) {
    this.base = base;
    this.done = new Set();
    this.events = [];
    this.task = {};
    this.beating = false;
  }

  async call(method, path, body, auth = true) {
    const res = await fetch(this.base + path, {
      method,
      headers: { "content-type": "application/json", ...(auth && this.token ? { authorization: `Bearer ${this.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    try { return JSON.parse(text); } catch { throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 200)}`); }
  }

  async wait(pred, what, timeoutMs = 90_000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const hit = this.events.find(pred);
      if (hit) return hit;
      await sleep(150);
    }
    throw new Error(`timed out waiting for ${what}`);
  }

  latest(pred) { return [...this.events].reverse().find(pred); }

  beat(on) {
    if (on === this.beating) return;
    this.beating = on;
    if (!on) return;
    (async () => {
      while (this.beating) {
        await this.call("POST", `${this.rt}/heartbeat`, {}).catch(() => undefined);
        await sleep(2000);
      }
    })();
  }

  async sign(req) {
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, this.keys.privateKey, await approvalMessage(req)));
    let s = BigInt("0x" + hex(sig.slice(32)));
    if (s > N / 2n) s = N - s;
    return "0x" + hex(sig.slice(0, 32)) + s.toString(16).padStart(64, "0");
  }

  async approve(taskId) {
    const ask = await this.wait((e) => e.type === "approval.request" && e.taskId === taskId, "the approval request");
    const req = this.latest((e) => e.type === "approval.request" && e.taskId === taskId).data ?? ask.data;
    const res = await this.call("POST", `${this.rt}/approvals`, { requestId: req.requestId, signature: await this.sign(req) });
    if (!res.ok) throw new Error(`approval refused: ${JSON.stringify(res)}`);
  }

  steps = {
    setup: {
      act: async () => {
        this.keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
        const raw = new Uint8Array(await crypto.subtle.exportKey("raw", this.keys.publicKey));
        const approvalKey = { x: "0x" + hex(raw.slice(1, 33)), y: "0x" + hex(raw.slice(33, 65)) };
        const h = (n) => new Date(Date.now() + n * 3600_000).toISOString();
        const plan = { caps: { perTask: "150.00", perWeek: "400.00", maxFee: "10.00", serverPerTask: "50.00", serverPerWeek: "100.00" }, hiring: { bills: true }, swapAllowed: true };
        const bill = (id, title, category, b, hours) => ({ id, title, kind: "bill", critical: true, category, biller: b.biller, amount: b.amount, reference: b.reference, dueAt: h(hours), status: "open" });
        const items = [
          { id: "meds", title: "Meds", kind: "reminder", critical: true, status: "open" },
          bill("phone-bill", "Phone bill", "phone", BILLS.phone, 20),
          bill("power-bill", "Power bill", "utilities", BILLS.power, 44),
          bill("car-insurance", "Car insurance", "insurance", BILLS.car, 46),
        ];
        const created = await this.call("POST", "/v1/runtimes", { plan, items, phone: { approvalKey } }, false);
        if (!created.id) throw new Error(`could not create the runtime: ${JSON.stringify(created)}`);
        this.id = created.id; this.token = created.token; this.rt = `/v1/runtimes/${created.id}`;
        await this.call("POST", `${this.rt}/reset`, {});
        this.ws = new WebSocket(`${this.base.replace(/^http/, "ws")}${this.rt}/feed?token=${this.token}`);
        this.ws.onmessage = (m) => {
          const ev = JSON.parse(String(m.data));
          if (this.events.some((e) => e.seq === ev.seq)) return;
          this.events.push(ev);
          if (process.env.HELD_FEED) console.log(`      feed ${ev.type.padEnd(20)} ${ev.line}`);
        };
        await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
        this.beat(true);
      },
      settle: async () => {},
    },
    goQuiet: {
      act: () => this.call("POST", `${this.rt}/dark-state`, { on: true }),
      settle: async () => {
        const posted = await this.wait((e) => e.type === "task.posted" && e.itemId === "phone-bill", "the phone bill to be posted");
        this.task.phone = posted.taskId;
        await this.wait((e) => e.type === "approval.request" && e.taskId === posted.taskId, "the approval request for the phone bill");
      },
    },
    approvePhoneBill: {
      act: () => this.approve(this.task.phone),
      settle: () => this.wait((e) => e.type === "tx.confirmed" && e.taskId === this.task.phone && e.data.what === "fund", "the phone bill to be funded"),
    },
    miraPays: {
      act: async () => {
        const res = await this.call("POST", "/v1/helpers/mira/done", { taskId: this.task.phone }, false);
        if (!res.ok) throw new Error(`mira could not report: ${JSON.stringify(res)}`);
      },
      settle: () => this.wait((e) => e.type === "helper.done" && e.taskId === this.task.phone, "mira's report"),
    },
    billerConfirms: {
      act: () => this.call("POST", `${this.rt}/confirmations`, { biller: BILLS.phone.biller, amount: BILLS.phone.amount, reference: BILLS.phone.reference }),
      settle: () => this.wait((e) => e.type === "settlement.settled" && e.taskId === this.task.phone, "the phone bill to settle"),
    },
    phoneOff: {
      act: async () => { this.beat(false); await sleep(2200); },
      settle: async () => {},
    },
    dayPasses: {
      act: () => this.call("POST", "/v1/demo/advance", { hours: 24 }, false),
      settle: async () => {
        const power = await this.wait((e) => e.type === "task.posted" && e.itemId === "power-bill", "the power bill to be posted");
        const car = await this.wait((e) => e.type === "task.posted" && e.itemId === "car-insurance", "the car insurance to be posted");
        this.task.power = power.taskId; this.task.car = car.taskId;
        await this.wait((e) => e.type === "tx.confirmed" && e.taskId === power.taskId && e.data.what === "fund", "the power bill to be funded", 150_000);
        await this.wait((e) => e.type === "funding.held" && e.taskId === car.taskId, "the car insurance to be held", 150_000);
      },
    },
    force: {
      act: async () => {
        const res = await this.call("POST", "/v1/demo/force", { taskId: this.task.car }, false);
        if (!res.reverted) throw new Error(`the vault did not refuse: ${JSON.stringify(res)}`);
      },
      settle: async () => { await sleep(600); },
    },
    comeBack: {
      act: async () => { this.beat(true); },
      settle: async () => {
        await this.wait((e) => e.type === "continuation.ended", "the phone to be back");
        const since = this.events.findIndex((e) => e.type === "continuation.ended");
        await this.wait((e) => e.type === "approval.request" && e.taskId === this.task.car && this.events.indexOf(e) > since, "the approval request for the car insurance");
      },
    },
    approveCar: {
      act: () => this.approve(this.task.car),
      settle: () => this.wait((e) => e.type === "tx.confirmed" && e.taskId === this.task.car && e.data.what === "fund" && !e.data.reverted, "the car insurance to be funded"),
    },
  };

  /** Do a step through the API and wait for it. */
  async run(name) { await this.steps[name].act(); await this.settle(name); }
  /** Start a step through the API, without waiting. */
  async act(name) { await this.steps[name].act(); }
  /** Wait for a step whose action was a real button press on camera. */
  async settle(name) { await this.steps[name].settle(); this.done.add(name); }
  /** Play every step before `name`, off camera. */
  async reach(name) {
    for (const step of Story.ORDER) {
      if (step === name) return;
      if (!this.done.has(step)) {
        process.stdout.write(`      off camera: ${step}\n`);
        await this.run(step);
      }
    }
    if (name) throw new Error(`no step called ${name}`);
  }
  close() { this.beat(false); try { this.ws?.close(); } catch { /* closed */ } }
}

// ---------------------------------------------------------------- the director

/** What a scene uses to drive the page and the overlay. Every method waits for its own motion to finish. */
export function director(page, scene, t) {
  const hv = (fn, ...args) => page.evaluate(([f, a]) => window.__hv[f](...a), [fn, args]);
  const BADGE = { live: "Live · Sepolia + Hedera testnet", replay: "Replay · simulated chains", model: "Model · runs in the browser", card: "" };
  let cap = null;
  let shots = 0;
  let marks = 0;
  const d = {
    page,
    /** Seconds since this scene began on camera. */
    now: () => (Date.now() - t.start) / 1000,
    async hold(seconds) {
      // HELD_SHOTS=1 saves a still at the start of every hold, for checking a scene without decoding video
      if (process.env.HELD_SHOTS) await d.shot(`${String(++shots).padStart(2, "0")}-at-${d.now().toFixed(0)}s`);
      await sleep(seconds * 1000);
    },
    async goto(url, opts = {}) {
      await page.goto(url, { waitUntil: opts.waitUntil ?? "load", timeout: 45_000 });
      if (cap) await hv("caption", ...cap);
    },
    async caption(title, line) { cap = [title, line ?? "", BADGE[scene.source] ?? ""]; await hv("caption", ...cap); },
    noCaption: () => { cap = null; return hv("caption", null); },
    /** Re-apply the caption after a click that loaded a new page. */
    async arrived() { await page.waitForLoadState("load"); if (cap) await hv("caption", ...cap); },
    /** Give an element found by a Playwright locator a CSS selector the overlay can follow. */
    async mark(locator) {
      const id = `m${++marks}`;
      await locator.first().evaluate((el, v) => el.setAttribute("data-hv-mark", v), id);
      return `[data-hv-mark="${id}"]`;
    },
    spot: async (css, opts = {}) => {
      if (!opts.stay) await hv("reveal", css);
      if (!(await hv("spot", css, opts))) throw new Error(`nothing to spotlight at ${css}`);
    },
    unspot: () => hv("spot", null),
    stamp: async (css, text, small) => { if (!(await hv("stamp", css, text, small))) throw new Error(`nothing to stamp at ${css}`); },
    unstamp: () => hv("stamp", null),
    zoom: async (css, scale) => { if (!(await hv("zoom", css, scale))) throw new Error(`nothing to zoom on at ${css}`); },
    unzoom: () => hv("zoom", null),
    card: (c) => hv("card", c),
    hide: (sels) => hv("hide", sels),
    scrollTo: async (css, block) => { if (!(await hv("scrollTo", css, block))) throw new Error(`nothing to scroll to at ${css}`); },
    /** Wait for an element to exist (and optionally to contain some text). */
    async see(css, { text, timeout = 60_000 } = {}) {
      const loc = text ? page.locator(css, { hasText: text }).first() : page.locator(css).first();
      await loc.waitFor({ state: "visible", timeout });
      return loc;
    },
    /** Move to an element, pause so the viewer sees where, then press it. */
    async click(target, { before = 0.55, after = 0.4 } = {}) {
      const loc = typeof target === "string" ? page.locator(target).first() : target;
      await loc.scrollIntoViewIfNeeded();
      await loc.hover();
      await sleep(before * 1000);
      await loc.click();
      await sleep(after * 1000);
    },
    async type(css, text) {
      const loc = page.locator(css).first();
      await loc.hover();
      await sleep(350);
      await loc.click();
      await loc.pressSequentially(text, { delay: 55 });
      await sleep(300);
    },
    /** A still for checking a scene without decoding the video. */
    shot: (name) => page.screenshot({ path: join(SHOTS, `${partName(scene)}-${name}.png`) }).catch(() => undefined),
  };
  return d;
}

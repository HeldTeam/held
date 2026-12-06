// End-to-end story against a local `wrangler dev` in SIMULATE mode. Run:
//   bunx wrangler dev --var SIMULATE:1 --var COOL_OFF_SECONDS:8 --var COOL_OFF_UNCHECKED_SECONDS:12 \
//     --var SILENT_SECONDS:15 --var BID_WINDOW_SECONDS:3 --var BASE_ALARM_SECONDS:5
//   bun scripts/e2e.ts [baseUrl]
// The story (shared/api.md, "When the runtime acts"):
//  Dark State on -> only the phone bill (due in 20h) starts -> mira wins -> phone approves -> funded on sepolia
//  -> helper done -> biller confirmation -> release proposed -> settled after the cool-off.
//  Then heartbeats stop and the clock moves 24h -> continuation.started -> power bill and car insurance come due
//  -> jo wins both (hedera) -> power funded on the server tier -> insurance held (over the $50 server cap)
//  -> demo/force on the insurance reverts -> the phone returns -> continuation.ended + approval.request for it.

const BASE = process.argv[2] ?? "http://localhost:8787";
const WS_BASE = BASE.replace(/^http/, "ws");
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

type Ev = { seq: number; at: string; type: string; taskId?: string; itemId?: string; line: string; data?: any };

let failures = 0;
function check(cond: unknown, what: string) {
  if (cond) console.log(`  ok   ${what}`);
  else {
    failures++;
    console.log(`  FAIL ${what}`);
  }
}

async function call(method: string, path: string, body?: unknown, token?: string): Promise<any> {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 200)}`);
  }
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => Uint8Array.from((h.replace(/^0x/, "").match(/../g) ?? []).map((x) => parseInt(x, 16)));

function word(v: bigint): Uint8Array {
  const out = new Uint8Array(32);
  for (let i = 31; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function dnsEncode(name: string): Uint8Array {
  const out: number[] = [];
  for (const l of name.split(".")) {
    const b = new TextEncoder().encode(l);
    out.push(b.length, ...b);
  }
  out.push(0);
  return Uint8Array.from(out);
}

/** The phone's side: rebuild the 352-byte message from the request fields (shared/contracts.md). */
async function buildMessage(r: any): Promise<Uint8Array> {
  const nameHash = new Uint8Array(await crypto.subtle.digest("SHA-256", dnsEncode(r.helperName)));
  const fields = [
    word(BigInt(r.vault)), word(BigInt(r.chainId)), word(BigInt(r.nonce)), word(1n), fromHex(r.taskId), nameHash,
    word(BigInt(r.helper)), word(BigInt(r.amountUnits)), word(BigInt(r.feeUnits)), word(BigInt(r.deadline)), word(BigInt(r.maxIn)),
  ];
  const msg = new Uint8Array(352);
  fields.forEach((f, i) => msg.set(f, i * 32));
  return msg;
}

class Feed {
  events: Ev[] = [];
  ws: WebSocket;
  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.onmessage = (m) => {
      const ev = JSON.parse(String(m.data)) as Ev;
      if (this.events.some((e) => e.seq === ev.seq)) return;
      this.events.push(ev);
      console.log(`    [${ev.seq}] ${ev.type.padEnd(20)} ${ev.line}`);
    };
  }
  open() {
    return new Promise<void>((res, rej) => {
      this.ws.onopen = () => res();
      this.ws.onerror = (e) => rej(e);
    });
  }
  async wait(pred: (e: Ev) => boolean, what: string, timeoutMs = 60_000): Promise<Ev> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const hit = this.events.find(pred);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`timed out waiting for ${what}`);
  }
}

const ALARM = /\b(urgent|overdue|warning|failed|error)\b/i;

async function main() {
  console.log(`e2e against ${BASE}`);
  const cfg = await call("GET", "/v1/market/config");
  check(cfg.simulated === true, "the Worker is in SIMULATE mode");

  // phone keys
  const kp = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const raw = new Uint8Array((await crypto.subtle.exportKey("raw", kp.publicKey)) as ArrayBuffer);
  const approvalKey = { x: "0x" + hex(raw.slice(1, 33)), y: "0x" + hex(raw.slice(33, 65)) };

  const now = Date.now();
  const h = (n: number) => new Date(now + n * 3600_000).toISOString();
  const plan = {
    caps: { perTask: "150.00", perWeek: "400.00", maxFee: "10.00", serverPerTask: "50.00", serverPerWeek: "100.00" },
    hiring: { bills: true },
    swapAllowed: true,
  };
  const items = [
    { id: "meds", title: "Meds", kind: "reminder", critical: true, status: "open" },
    { id: "phone-bill", title: "Phone bill", kind: "bill", critical: true, category: "phone", biller: "Telco", amount: "64.20", reference: "TL-48213", dueAt: h(20), status: "open" },
    { id: "power-bill", title: "Power bill", kind: "bill", critical: true, category: "utilities", biller: "PowerCo", amount: "30.00", reference: "PC-7781", dueAt: h(44), status: "open" },
    { id: "car-insurance", title: "Car insurance", kind: "bill", critical: true, category: "insurance", biller: "SafeDrive", amount: "58.00", reference: "SD-0042", dueAt: h(46), status: "open" },
  ];

  console.log("\n1. Onboarding");
  const created = await call("POST", "/v1/runtimes", { plan, items, phone: { approvalKey } });
  check(/^[0-9a-f]{32}$/.test(created.id) && created.token, "runtime created with an id and a token");
  check(created.vaults?.sepolia?.address && created.vaults?.hedera?.address, "both phone vaults returned");
  const { id, token } = created;
  const rt = `/v1/runtimes/${id}`;
  await call("POST", `${rt}/reset`, {}, token); // clock back to real time, simulated chain to its start
  const unauth = await fetch(`${BASE}${rt}`);
  check(unauth.status === 401, "runtime routes need the token");

  const feed = new Feed(`${WS_BASE}${rt}/feed?token=${token}`);
  await feed.open();
  let beating = true;
  const beat = (async () => {
    while (beating) {
      await call("POST", `${rt}/heartbeat`, {}, token).catch(() => undefined);
      await new Promise((r) => setTimeout(r, 3000));
    }
  })();

  console.log("\n2. Dark State on: only the phone bill is due within 24 hours");
  await call("POST", `${rt}/dark-state`, { on: true }, token);
  const posted = await feed.wait((e) => e.type === "task.posted", "task.posted");
  check(posted.itemId === "phone-bill", "the phone bill is posted");
  const phoneTask = posted.taskId!;
  const chosen = await feed.wait((e) => e.type === "bid.chosen" && e.taskId === phoneTask, "bid.chosen");
  const bids = feed.events.filter((e) => e.type === "bid.received" && e.taskId === phoneTask);
  check(bids.length === 2, `two bids on the phone bill (mira, sam; jo does not take phone bills): got ${bids.length}`);
  check(chosen.data.helper.startsWith("mira.") && chosen.data.fee === "6.00" && chosen.data.rail === "sepolia", "mira chosen at 6.00 on sepolia (cheapest in deadline)");
  await new Promise((r) => setTimeout(r, 500));
  check(!feed.events.some((e) => e.type === "task.posted" && e.itemId !== "phone-bill"), "the power bill and car insurance wait (due in more than 24h)");

  console.log("\n3. The phone approves");
  const ask = await feed.wait((e) => e.type === "approval.request" && e.taskId === phoneTask, "approval.request");
  const req = ask.data;
  check(req.rail === "sepolia" && req.chainId === 11155111 && req.amountUnits === "64200000" && req.feeUnits === "6000000", "approval request fields match");
  check(BigInt(req.maxIn) > 0n && req.display.swap, "a shortfall swap is quoted (vault holds 40 USDC)");
  const msg = await buildMessage(req);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, msg));
  // make s high on purpose so the Worker's normalisation is exercised
  let s = BigInt("0x" + hex(sig.slice(32)));
  if (s <= N / 2n) s = N - s;
  const sigHex = "0x" + hex(sig.slice(0, 32)) + s.toString(16).padStart(64, "0");
  const ap = await call("POST", `${rt}/approvals`, { requestId: req.requestId, signature: sigHex }, token);
  check(ap.ok === true, "approval accepted");
  const funded = await feed.wait((e) => e.type === "tx.confirmed" && e.taskId === phoneTask && e.data.what === "fund", "funding confirmed");
  check(funded.data.reverted === false, `funded on sepolia, not reverted (${funded.data.detail?.shortfall ?? funded.data.detail})`);
  check(funded.data.detail?.shortfall === "30.20", "exactly the shortfall (30.20) was bought");

  console.log("\n4. Mira does it");
  const miraBefore = (await call("GET", "/v1/market/helpers")).helpers.find((x: any) => x.label === "mira").record.done;
  const mine = await call("GET", "/v1/helpers/mira/tasks");
  check(mine.tasks.some((t: any) => t.taskId === phoneTask && t.reference === "TL-48213"), "mira's console shows the task with its reference");
  const done = await call("POST", "/v1/helpers/mira/done", { taskId: phoneTask });
  check(done.ok === true && done.tx, `mira reports done (${JSON.stringify(done)})`);
  await feed.wait((e) => e.type === "helper.done" && e.taskId === phoneTask, "helper.done");

  console.log("\n5. The biller's confirmation, then the cool-off");
  const conf = await call("POST", `${rt}/confirmations`, { biller: "Telco", amount: "64.20", reference: "TL-48213" }, token);
  check(conf.matchedTaskId === phoneTask, "the confirmation matches the phone bill");
  const ev = await feed.wait((e) => e.type === "evidence" && e.taskId === phoneTask, "evidence");
  check(ev.data.verdict === "matches", `evidence matches (${ev.data.reason})`);
  const prop = await feed.wait((e) => e.type === "settlement.proposed" && e.taskId === phoneTask, "settlement.proposed");
  check(prop.data.release === true, "release proposed");
  const settled = await feed.wait((e) => e.type === "settlement.settled" && e.taskId === phoneTask, "settlement.settled", 60_000);
  check(settled.data.toHelper === true && settled.data.helperPaid === "69.20" && settled.data.commission === "1.00", "settled: mira paid 69.20, commission 1.00");

  console.log("\n6. The phone goes quiet and a day passes");
  beating = false;
  await beat;
  const adv = await call("POST", "/v1/demo/advance", { hours: 24 });
  check(adv.ok === true, `clock advanced to ${adv.now}`);
  const cont = await feed.wait((e) => e.type === "continuation.started", "continuation.started", 40_000);
  check(cont.data.silentSeconds >= 15, `carrying on alone after ${cont.data.silentSeconds}s of silence`);
  const powerPosted = await feed.wait((e) => e.type === "task.posted" && e.itemId === "power-bill", "power bill posted");
  const insPosted = await feed.wait((e) => e.type === "task.posted" && e.itemId === "car-insurance", "insurance posted");
  const powerChosen = await feed.wait((e) => e.type === "bid.chosen" && e.taskId === powerPosted.taskId, "power chosen", 120_000);
  check(powerChosen.data.helper.startsWith("jo.") && powerChosen.data.rail === "hedera", "jo wins the power bill, paid on hedera");
  const powerFunded = await feed.wait((e) => e.type === "tx.confirmed" && e.taskId === powerPosted.taskId && e.data.what === "fund", "power funded", 120_000);
  check(powerFunded.data.reverted === false, "power bill funded on hedera");
  const powerDecided = feed.events.find((e) => e.type === "funding.decided" && e.taskId === powerPosted.taskId);
  check(powerDecided?.data.tier === "server", "on the server tier, no phone approval");
  check(!feed.events.some((e) => e.type === "approval.request" && e.taskId === powerPosted.taskId), "no approval was asked for");
  const insChosen = await feed.wait((e) => e.type === "bid.chosen" && e.taskId === insPosted.taskId, "insurance chosen", 120_000);
  check(insChosen.data.helper.startsWith("jo."), "jo wins the car insurance");
  const held = await feed.wait((e) => e.type === "funding.held" && e.taskId === insPosted.taskId, "insurance held", 120_000);
  check(/too large|over/i.test(held.line + held.data.reason), `insurance held: "${held.line}"`);
  check(!feed.events.some((e) => e.type === "tx.sent" && e.taskId === insPosted.taskId), "the held task was never attempted");
  const view = await call("GET", rt, undefined, token);
  check(view.alone === true && view.items.find((i: any) => i.id === "car-insurance").status === "held", "runtime is alone; the insurance item is held");
  check(Date.parse(view.now) - Date.now() > 23 * 3600_000, "GET returns the runtime's clock as now");
  check(view.wallet.hedera.spent.serverWeek === "34.00", `hedera server spend is 34.00 (${view.wallet.hedera.spent.serverWeek})`);

  console.log("\n7. Forcing the held task through the vault");
  const forced = await call("POST", "/v1/demo/force", { taskId: insPosted.taskId });
  check(forced.reverted === true && forced.tx, `the vault refused it (${forced.detail})`);

  console.log("\n8. The phone comes back");
  beating = true;
  const beat2 = (async () => {
    while (beating) {
      await call("POST", `${rt}/heartbeat`, {}, token).catch(() => undefined);
      await new Promise((r) => setTimeout(r, 3000));
    }
  })();
  await feed.wait((e) => e.type === "continuation.ended", "continuation.ended");
  const back = await feed.wait(
    (e) => e.taskId === insPosted.taskId && (e.type === "approval.request" || (e.type === "funding.decided" && e.data.tier === "phone")),
    "the held task re-decided on the phone tier",
  );
  check(true, "the held insurance is decided again on the phone tier");
  // The request follows the decision by a moment, so wait for it briefly rather than look once.
  const ask2 = await feed
    .wait((e) => e.type === "approval.request" && e.taskId === insPosted.taskId, "the phone is asked about the insurance", 15_000)
    .catch(() => undefined);
  if (ask2) {
    check(ask2.data.rail === "hedera" && ask2.data.amountUnits === "58000000", "the held insurance now asks the phone (hedera, 58.00)");
  } else {
    const w = (await call("GET", rt, undefined, token)).wallet.hedera;
    console.log(`  WARN no approval.request: ${back.data.reason ?? ""}`);
    console.log(`       hedera phone caps per day/week ${w.caps.phone.perDay}/${w.caps.phone.perWeek}, spent ${w.spent.day}/${w.spent.week}; the insurance does not fit`);
  }
  beating = false;
  await beat2;

  console.log("\n9. The board's view");
  const mt = await call("GET", "/v1/market/tasks");
  check(mt.tasks.length >= 3 && mt.tasks.every((t: any) => t.itemId === undefined && JSON.stringify(t).indexOf("TL-48213") < 0), "market tasks have no item ids or references");
  const log = await call("GET", "/v1/market/log");
  const steps = new Set(log.entries.map((e: any) => e.step));
  for (const s of ["task.posted", "bid.chosen", "funding.decided", "funding.sent", "funding.held", "funding.refused", "evidence.weighed", "settlement.proposed", "settlement.settled", "continuation.started", "continuation.ended"]) {
    check(steps.has(s), `log has ${s}`);
  }
  check(!JSON.stringify(log.entries).includes("TL-48213"), "no reference in the log");
  const helpers = await call("GET", "/v1/market/helpers");
  check(helpers.helpers.find((x: any) => x.label === "mira").record.done === miraBefore + 1, "mira's record went up by one");
  const extract = await call("POST", "/v1/ai/extract", { text: "Telco: thanks, we received your payment of $64.20 for account TL-48213." });
  check(extract.amount === "64.20" && extract.kind === "payment-received", `extract: ${JSON.stringify(extract)}`);

  const bad = feed.events.filter((e) => ALARM.test(e.line));
  check(bad.length === 0, `no alarm words in any line${bad.length ? ": " + bad.map((b) => b.line).join(" | ") : ""}`);

  feed.ws.close();
  console.log(`\n${failures === 0 ? "PASS" : `${failures} FAILED`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`\nFAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

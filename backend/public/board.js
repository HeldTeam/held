// HELD live board. Plain JavaScript, no build step.
// Everything shown is fetched from the Worker, which reads names from ENS, state from the two
// chains and the decision log from Hedera. Nothing here is hard-coded except labels.
//
// Names and records come from ENS and anyone can set them, so every value is escaped before it
// reaches the page and every link is checked to be http(s).

const $ = (id) => document.getElementById(id);

const STATE = {
  posted: "Collecting bids",
  chosen: "Helper chosen",
  held: "Held for the user",
  funded: "In escrow",
  reported: "Helper says it's paid",
  proposed: "Waiting time",
  settled: "Settled",
  refunded: "Returned to the vault",
  declined: "Not taken",
};

const STEP = {
  "task.posted": "Task posted",
  "bid.chosen": "Helper chosen",
  "funding.decided": "Funding decided",
  "funding.sent": "Money sent to escrow",
  "funding.held": "Held for the user",
  "funding.refused": "The vault refused it",
  "evidence.weighed": "Evidence weighed",
  "settlement.proposed": "Release proposed",
  "settlement.settled": "Settled",
  "continuation.started": "Server carried on alone",
  "continuation.ended": "The phone is back",
};

const DECISION = { fund: "Fund", wait: "Wait", hold: "Hold", decline: "Decline", release: "Release", refund: "Refund", server: "Server", phone: "Phone" };
const RAIL = { sepolia: "Ethereum Sepolia", hedera: "Hedera testnet" };
const RAIL_SHORT = { sepolia: "Ethereum", hedera: "Hedera" };
const ZERO_TASK = /^0x0+$/;

let config = null;
let helpers = [];
let consoleLabel = null;
let showAllTasks = false;
const open = new Set();          // <details> the reader has opened, kept across refreshes
const records = new Map();       // helper name -> checks, once asked for
const forced = new Map();        // task id -> result of "send it anyway"
const last = new WeakMap();      // element -> last html, so unchanged sections are left alone

// ---------- small helpers ----------

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function safeUrl(url) {
  try {
    const u = new URL(String(url));
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

function link(url, text, cls = "out") {
  const href = safeUrl(url);
  return href ? `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text);
}

function setHTML(el, html) {
  if (last.get(el) === html) return;
  last.set(el, html);
  el.innerHTML = html;
}

const short = (hex) => (typeof hex === "string" && hex.length > 14 ? `${hex.slice(0, 6)}…${hex.slice(-4)}` : hex ?? "");
const money = (amount) => (amount == null || amount === "" ? "" : `$${amount}`);
const firstName = (name) => {
  const label = String(name ?? "").split(".")[0];
  return label ? label[0].toUpperCase() + label.slice(1) : "";
};

function when(iso, withSeconds = false) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const opts = { hour: "2-digit", minute: "2-digit", hour12: false };
  if (withSeconds) opts.second = "2-digit";
  return d.toLocaleTimeString([], opts);
}

function day(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.toLocaleDateString([], { day: "numeric", month: "short" })}, ${when(iso)}`;
}

// Log facts are strings as the user would read them; a timestamp is shown as a short date.
const fact = (value) => (/^\d{4}-\d\d-\d\dT/.test(String(value)) ? day(value) : value);

function explorer(rail) {
  return config?.rails?.[rail]?.explorer ?? null;
}

function addressUrl(rail, address) {
  const base = explorer(rail);
  return base && address ? `${base}/address/${address}` : null;
}

function txUrl(rail, tx) {
  const base = explorer(rail);
  if (!base || !tx) return null;
  return rail === "hedera" ? `${base}/transaction/${tx}` : `${base}/tx/${tx}`;
}

async function api(path, body) {
  const res = await fetch(path, body === undefined ? undefined : {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) throw new Error(data?.error || data?.reason || `The runtime answered ${res.status}.`);
  return data;
}

function note(text) {
  const el = $("action-note");
  el.textContent = text;
  el.hidden = !text;
}

// ---------- helpers, read from ENS ----------

function checksList(checks) {
  if (!checks?.length) return `<p class="note">No records came back for that name.</p>`;
  return `<ul class="checks">${checks.map((c) => `
    <li>
      <span class="${c.ok ? "tick" : "dash"}" aria-hidden="true">${c.ok ? "✓" : "–"}</span>
      <span><span class="rec">${esc(c.record)}</span><br><span class="detail">${esc(c.detail)}</span></span>
    </li>`).join("")}</ul>`;
}

function helperCard(h) {
  const ctx = h.context && typeof h.context === "object" ? h.context : {};
  const tasks = Array.isArray(ctx.tasks) ? ctx.tasks.join(", ") : "";
  const rail = h.payment?.rail;
  const address = h.addresses?.[rail] ?? h.addresses?.sepolia ?? h.addresses?.hedera;
  const rec = h.record;
  const key = `records:${h.name}`;
  const checks = records.get(h.name);
  return `
  <article class="card helper" data-helper="${esc(h.label)}">
    <div class="row-top">
      <h3>${link(`https://sepolia.app.ens.domains/${encodeURIComponent(h.name)}`, h.name, "")}</h3>
      ${rail ? `<span class="pill" data-part="rail">Paid on ${esc(RAIL_SHORT[rail] ?? rail)}</span>` : ""}
    </div>
    <dl class="facts">
      ${tasks ? `<dt>Takes</dt><dd>${esc(tasks)}</dd>` : ""}
      ${ctx.minFee ? `<dt>Fee</dt><dd>from ${esc(money(ctx.minFee))}, within ${esc(ctx.turnaroundHours)} hours</dd>` : ""}
      ${rec ? `<dt>Record</dt><dd data-part="record">${esc(rec.done)} done, ${rec.disputed ? `${esc(rec.disputed)} disputed` : "none disputed"}</dd>` : ""}
      ${address ? `<dt>Address</dt><dd class="mono">${link(addressUrl(rail ?? "sepolia", address), short(address))}</dd>` : ""}
      ${h.endpoint ? `<dt>Bid requests</dt><dd class="mono">${esc(h.endpoint)}</dd>` : ""}
    </dl>
    <details data-key="${esc(key)}" data-name="${esc(h.name)}" ${open.has(key) ? "open" : ""}>
      <summary>The records behind this card</summary>
      ${checks ? checksList(checks) : `<p class="note">Reading the name…</p>`}
    </details>
  </article>`;
}

function renderHelpers() {
  const list = $("helper-list");
  if (!helpers.length) {
    setHTML(list, `<div class="card skeleton">No helper names resolved yet.</div>`);
    return;
  }
  setHTML(list, helpers.map(helperCard).join(""));
}

async function loadHelpers() {
  try {
    const data = await api("/v1/market/helpers");
    helpers = data.helpers ?? [];
    renderHelpers();
    renderTabs();
  } catch {
    if (!helpers.length) setHTML($("helper-list"), `<div class="card skeleton">Can't reach the runtime right now. Trying again shortly.</div>`);
  }
}

async function loadRecords(name) {
  try {
    const data = await api(`/v1/market/helpers/${encodeURIComponent(name)}`);
    records.set(name, data.checks ?? []);
  } catch {
    records.set(name, [{ record: "lookup", ok: false, detail: "The lookup didn't come back. Close and open this to try again." }]);
  }
  renderHelpers();
}

async function checkName(event) {
  event.preventDefault();
  const name = $("check-name").value.trim().toLowerCase();
  const out = $("check-result");
  if (!name) return;
  out.innerHTML = `<p class="note">Reading ${esc(name)} from ENS…</p>`;
  try {
    const data = await api(`/v1/market/helpers/${encodeURIComponent(name)}`);
    const usable = data.checks?.length && data.checks.every((c) => c.ok);
    out.innerHTML = `
      <p class="small"><span class="pill ${usable ? "" : "amber"}">${usable ? "A helper HELD can hire" : "Not a helper HELD can hire yet"}</span>
      <span class="soft">&nbsp;${esc(name)}, checked record by record just now.</span></p>
      ${checksList(data.checks)}`;
  } catch (error) {
    out.innerHTML = `<p class="note">${esc(error.message)}</p>`;
  }
}

// ---------- tasks ----------

function bidsBlock(task) {
  if (!task.bids?.length) return `<p class="soft">Waiting for bids.</p>`;
  return `<div class="bids">${task.bids.map((b) => `
    <div class="bid ${task.chosen?.helper === b.helper ? "won" : ""}">
      <b>${esc(firstName(b.helper))}</b> ${esc(money(b.fee))}<br>
      <span class="soft">${esc(b.turnaroundHours)} h · ${esc(RAIL_SHORT[b.rail] ?? b.rail)}</span>
    </div>`).join("")}</div>`;
}

function fundingBlock(task) {
  const f = task.funding;
  if (!f) return "";
  const held = f.decision === "hold";
  const tier = f.tier === "server" ? "Server alone, lower limits" : f.tier === "phone" ? "Approved by the phone's key" : "";
  const bits = [];
  if (f.shortfall && Number(f.shortfall) > 0) {
    bits.push(f.sold ? `Short by ${esc(money(f.shortfall))}, so the vault sold ${esc(f.sold)} for it.` : `Short by ${esc(money(f.shortfall))}.`);
  }
  const result = forced.get(task.id);
  return `
  <div class="step" data-part="funding">
    <span class="label">Funding</span>
    <div>
      <p><span class="pill ${held ? "amber" : ""}">${esc(DECISION[f.decision] ?? f.decision)}</span>
        ${tier && !held ? `<span class="pill quiet">${esc(tier)}</span>` : ""}
        ${f.explorerUrl ? `&nbsp;<span data-part="tx">${link(f.explorerUrl, "Transaction")}</span>` : ""}</p>
      <p class="why">${esc(f.reason)} ${bits.join(" ")}</p>
      ${held && task.state === "held" && task.chosen ? `
      <div class="force">
        ${result ? `<p class="small"><span class="pill amber">The vault refused it</span> ${result.explorerUrl ? link(result.explorerUrl, "See the reverted transaction") : ""}</p>
          <p class="why">The agent's own rule held this. The same limit is written into the vault, so even a server that ignored the rule could not move the money.</p>`
        : `<button class="small" data-action="force" data-task="${esc(task.id)}">Send it anyway</button>
          <p class="why">Demo only. Skips the agent's rule and sends this to the vault, to show the contract refuses it too.</p>`}
      </div>` : ""}
    </div>
  </div>`;
}

function settleBlock(task) {
  if (task.state === "settled") {
    return `<div class="step" data-part="escrow"><span class="label">Escrow</span><div><p>Released to ${esc(firstName(task.chosen?.helper))}. The waiting time passed with no objection.</p></div></div>`;
  }
  if (task.state === "refunded") {
    return `<div class="step" data-part="escrow"><span class="label">Escrow</span><div><p>Returned to the user's vault.</p></div></div>`;
  }
  if (task.state === "reported") {
    return `<div class="step" data-part="escrow"><span class="label">Escrow</span><div><p>${esc(firstName(task.chosen?.helper))} says it's paid. The agent is checking for the biller's confirmation.</p></div></div>`;
  }
  if (task.state === "proposed" && task.settleableAt) {
    return `<div class="step" data-part="escrow"><span class="label">Escrow</span><div><p>Release proposed. <span data-until="${esc(task.settleableAt)}"></span></p><p class="why">Either side can object during the waiting time.</p></div></div>`;
  }
  if (task.state === "funded") {
    return `<div class="step" data-part="escrow"><span class="label">Escrow</span><div><p>The money is waiting in escrow until ${esc(firstName(task.chosen?.helper))} pays the bill.</p></div></div>`;
  }
  return "";
}

function taskCard(task) {
  const held = task.state === "held";
  return `
  <article class="card task ${held ? "held" : ""}" data-task="${esc(task.id)}" data-title="${esc(task.title)}" data-state="${esc(task.state)}">
    <div class="title-row">
      <h3>${esc(task.title)}</h3>
      <span class="pill ${held ? "amber" : ""}">${esc(STATE[task.state] ?? task.state)}</span>
      ${task.rail ? `<span class="pill quiet">${esc(RAIL[task.rail] ?? task.rail)}</span>` : ""}
      ${task.byServerAlone ? `<span class="pill amber">Phone was off</span>` : ""}
    </div>
    <p class="meta">${esc(task.category)} · fee up to ${esc(money(task.maxFee))} · due ${esc(day(task.deadline))} · ${task.runtime === "phone" ? "from a user's runtime" : "demo runtime, no phone"} · <span class="mono">${esc(short(task.id))}</span></p>
    <div class="steps">
      <div class="step" data-part="bids"><span class="label">Bids</span><div>${bidsBlock(task)}</div></div>
      ${task.chosen ? `<div class="step" data-part="choice"><span class="label">Choice</span><div><p><b>${esc(task.chosen.helper)}</b> at ${esc(money(task.chosen.fee))}</p><p class="why">${esc(task.chosen.reason)}</p></div></div>` : ""}
      ${fundingBlock(task)}
      ${settleBlock(task)}
    </div>
  </article>`;
}

async function loadTasks() {
  const list = $("task-list");
  try {
    const data = await api("/v1/market/tasks");
    const tasks = data.tasks ?? [];
    if (!tasks.length) {
      setHTML(list, `<div class="card skeleton">No tasks yet. Run a demo task, or hand over from the phone.</div>`);
      return;
    }
    const shown = showAllTasks ? tasks : tasks.slice(0, 4);
    const more = tasks.length > shown.length
      ? `<button id="more-tasks" class="small" data-action="more">Show all ${tasks.length} tasks</button>` : "";
    setHTML(list, shown.map(taskCard).join("") + more);
    tick();
  } catch {
    if (!last.get(list)) setHTML(list, `<div class="card skeleton">Can't reach the runtime right now. Trying again shortly.</div>`);
  }
}

// Counts down every waiting time on the page. Quietly: no colour change at the end.
function tick() {
  for (const el of document.querySelectorAll("[data-until]")) {
    const left = Math.ceil((new Date(el.dataset.until).getTime() - Date.now()) / 1000);
    el.textContent = left > 0
      ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} of the waiting time left.`
      : "The waiting time has ended.";
  }
}

// ---------- helper console ----------

function renderTabs() {
  if (!consoleLabel && helpers.length) consoleLabel = helpers[0].label;
  setHTML($("console-tabs"), helpers.map((h) =>
    `<button class="small" data-action="tab" data-label="${esc(h.label)}" aria-pressed="${h.label === consoleLabel}">${esc(h.name)}</button>`).join(""));
}

async function loadConsole() {
  const list = $("console-list");
  if (!consoleLabel) return;
  try {
    const data = await api(`/v1/helpers/${encodeURIComponent(consoleLabel)}/tasks`);
    // Jobs waiting on the helper come first; finished ones are kept short.
    const all = data.tasks ?? [];
    const jobs = [...all.filter((j) => j.state === "funded"), ...all.filter((j) => j.state !== "funded")].slice(0, 5);
    if (!jobs.length) {
      setHTML(list, `<div class="card skeleton">${esc(firstName(consoleLabel))} hasn't been hired for anything yet.</div>`);
      return;
    }
    setHTML(list, jobs.map((j) => `
      <article class="card job" data-task="${esc(j.taskId)}" data-state="${esc(j.state)}">
        <div>
          <h3>${esc(j.title)}</h3>
          <p>Reference <span class="mono">${esc(j.reference)}</span> · fee ${esc(money(j.fee))} · due ${esc(day(j.deadline))}</p>
          <p class="soft small">${esc(STATE[j.state] ?? j.state)} · paid on ${esc(RAIL_SHORT[j.rail] ?? j.rail)} · <span class="mono">${esc(short(j.taskId))}</span></p>
        </div>
        ${j.state === "funded" ? `<button class="primary" data-action="done" data-task="${esc(j.taskId)}">I've paid it</button>` : ""}
      </article>`).join(""));
  } catch {
    if (!last.get(list)) setHTML(list, `<div class="card skeleton">Can't reach the runtime right now.</div>`);
  }
}

// ---------- the decision log ----------

function entryRow(e) {
  const amber = e.step === "funding.held" || e.step === "funding.refused" || e.decision === "hold";
  const facts = e.facts && typeof e.facts === "object" ? Object.entries(e.facts) : [];
  const links = [];
  if (e.task && !ZERO_TASK.test(e.task)) links.push(`task <span class="mono">${esc(short(e.task))}</span>`);
  if (e.rail) links.push(esc(RAIL[e.rail] ?? e.rail));
  if (e.tier) links.push(e.tier === "server" ? "server tier" : "phone tier");
  if (e.tx && e.rail) links.push(link(txUrl(e.rail, e.tx), "transaction"));
  const decision = e.decision == null ? "" : (DECISION[e.decision] ?? firstName(e.decision));
  return `
  <div class="entry" data-step="${esc(e.step)}">
    <div>
      <div class="seq">#${esc(e.sequence ?? "")}</div>
      <div class="when">${esc(when(e.consensusAt ?? e.at, true))}</div>
    </div>
    <div>
      <div class="what">${esc(STEP[e.step] ?? e.step)} ${decision ? `<span class="pill ${amber ? "amber" : ""}">${esc(decision)}</span>` : ""}</div>
      ${e.reason ? `<p class="reason">${esc(e.reason)}</p>` : ""}
      ${facts.length ? `<div class="chips">${facts.map(([k, v]) => `<span class="chip">${esc(k)} <b>${esc(fact(v))}</b></span>`).join("")}</div>` : ""}
      ${links.length ? `<div class="links">${links.map((l) => `<span>${l}</span>`).join("")}</div>` : ""}
    </div>
  </div>`;
}

async function loadLog() {
  const list = $("log-list");
  try {
    const data = await api("/v1/market/log");
    const source = $("log-source");
    if (data.topicId) {
      setHTML(source, `Topic <span class="mono">${esc(data.topicId)}</span> on Hedera testnet. ${data.explorerUrl ? link(data.explorerUrl, "Read it on HashScan") : ""}`);
    } else {
      setHTML(source, `This runtime is running in simulation, so the log is kept in memory. On the test networks each line is a message on a Hedera topic.`);
    }
    const entries = (data.entries ?? []).slice(0, 40);
    setHTML(list, entries.length
      ? `<div class="card">${entries.map(entryRow).join("")}</div>`
      : `<div class="card skeleton">No decisions yet.</div>`);
  } catch {
    if (!last.get(list)) setHTML(list, `<div class="card skeleton">Can't reach the runtime right now.</div>`);
  }
}

// ---------- contracts ----------

function renderWiring() {
  const rails = config?.rails ?? {};
  const rows = Object.entries(rails).map(([rail, r]) => {
    const line = (label, address, why) => address ? `
      <div><dt>${esc(label)}</dt><dd class="mono">${link(addressUrl(rail, address), address)}</dd>${why ? `<dd class="soft small">${esc(why)}</dd>` : ""}</div>` : "";
    return `
    <article class="card rail">
      <h3>${esc(RAIL[rail] ?? rail)}</h3>
      <p class="sub">Chain ${esc(r.chainId)} · ${rail === "hedera" ? "shortfall bought with HBAR on SaucerSwap" : "shortfall bought with WETH on Uniswap v3"}</p>
      <dl>
        ${line("Escrow", r.escrow, "No owner. Pays the helper or returns to the vault after the waiting time.")}
        ${line("Vault, phone runtime", r.vaults?.phone, "Larger limits when the phone's key signs. Lower limits when the server acts alone.")}
        ${line("Vault, demo runtime", r.vaults?.board, "Used by the demo tasks started from this page. No phone, so server limits only.")}
        ${line("USDC", r.usdc)}
      </dl>
    </article>`;
  });
  setHTML($("wiring-list"), rows.join(""));
}

async function loadConfig() {
  try {
    config = await api("/v1/market/config");
    const mode = $("mode");
    mode.hidden = false;
    mode.textContent = config.simulated ? "Simulated chains" : "Live on Sepolia and Hedera testnet";
    mode.className = config.simulated ? "pill amber" : "pill";
    if (config.parent) {
      const parent = $("parent-link");
      parent.href = `https://sepolia.app.ens.domains/${encodeURIComponent(config.parent)}`;
      parent.textContent = `${config.parent} on ENS`;
      $("check-name").placeholder = `jo.${config.parent}`;
    }
    renderWiring();
    renderHelpers();
  } catch { /* the page still works; links to explorers appear once this loads */ }
}

// ---------- actions ----------

async function act(button, work) {
  const label = button.textContent;
  button.disabled = true;
  try {
    await work();
  } catch (error) {
    note(error.message);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

$("run-sepolia").addEventListener("click", (e) => act(e.currentTarget, async () => {
  await api("/v1/demo/run", { item: "small-sepolia" });
  note("Started. The task appears below as the helpers bid.");
  loadTasks();
}));

$("run-hedera").addEventListener("click", (e) => act(e.currentTarget, async () => {
  await api("/v1/demo/run", { item: "small-hedera" });
  note("Started. The task appears below as the helpers bid.");
  loadTasks();
}));

$("advance").addEventListener("click", (e) => act(e.currentTarget, async () => {
  const data = await api("/v1/demo/advance", { hours: 24 });
  note(`A day has passed on the demo clock${data?.now ? `: it is now ${day(data.now)} there` : ""}. Bills due within a day are picked up on the next check.`);
}));

$("check-form").addEventListener("submit", checkName);

document.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, task, label } = button.dataset;
  if (action === "more") {
    showAllTasks = true;
    loadTasks();
  } else if (action === "tab") {
    consoleLabel = label;
    renderTabs();
    last.delete($("console-list"));
    loadConsole();
  } else if (action === "force") {
    act(button, async () => {
      button.textContent = "Sending…";
      forced.set(task, await api("/v1/demo/force", { taskId: task }));
      await Promise.all([loadTasks(), loadLog()]);
    });
  } else if (action === "done") {
    act(button, async () => {
      button.textContent = "Reporting…";
      await api(`/v1/helpers/${encodeURIComponent(consoleLabel)}/done`, { taskId: task });
      await Promise.all([loadConsole(), loadTasks()]);
    });
  }
});

// <details> does not bubble its toggle event, so listen on the way down.
document.addEventListener("toggle", (event) => {
  const el = event.target;
  if (!(el instanceof HTMLDetailsElement) || !el.dataset.key) return;
  if (el.open) {
    open.add(el.dataset.key);
    if (el.dataset.name && !records.has(el.dataset.name)) loadRecords(el.dataset.name);
  } else {
    open.delete(el.dataset.key);
    if (el.dataset.name) records.delete(el.dataset.name);
  }
}, true);

// ---------- start ----------

async function start() {
  await loadConfig();
  await loadHelpers();
  loadTasks();
  loadLog();
  loadConsole();
  setInterval(() => { if (!document.hidden) { loadTasks(); loadLog(); loadConsole(); } }, 3000);
  setInterval(() => { if (!document.hidden) loadHelpers(); }, 30000);
  setInterval(tick, 1000);
}

start();

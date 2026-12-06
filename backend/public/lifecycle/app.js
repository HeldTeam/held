/* HELD's contracts, step by step: the page. The rules live in model.js; this file sends calls to
 * that model as one party or another, and draws what the two contracts hold afterwards. */
(function () {
  "use strict";

  var M = window.HeldModel;
  var U = M.UNIT;
  var NO_TASK = "0x00000000";

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // ---------------------------------------------------------------- words

  var WHO = {
    owner: "the person", controller: "HELD's server key", settler: "HELD's settler key",
    arbitrator: "the arbitrator", feeRecipient: "HELD's fee account", vault: "the vault",
    escrow: "the escrow", anyone: "someone with no role", stranger: "a stranger's key",
    mira: "Mira", sam: "Sam", jo: "Jo",
  };

  var BILLS = {
    phone: { label: "Phone bill", amount: 6420n * (U / 100n) },
    power: { label: "Power bill", amount: 30n * U },
    car: { label: "Car insurance", amount: 58n * U },
  };

  var NODE_WORDS = {
    none: "No task yet", funded: "Funded", reported: "Reported", release: "Release proposed",
    refund: "Refund proposed", frozen: "Frozen", paid: "Helper paid", back: "Refunded",
  };

  var STATE_NODE = {
    None: "none", Funded: "funded", Reported: "reported", ReleaseProposed: "release",
    RefundProposed: "refund", Frozen: "frozen",
  };

  var EDGE_FN = {
    "none>funded": "fundTask", "funded>reported": "reportDone", "reported>release": "proposeRelease",
    "funded>release": "proposeRelease", "funded>refund": "proposeRefund", "release>frozen": "object",
    "refund>frozen": "object", "frozen>release": "proposeRelease", "frozen>refund": "proposeRefund",
    "release>paid": "settle", "refund>back": "settle", "frozen>paid": "resolve", "frozen>back": "resolve",
  };

  var SET_STATES = [
    ["none", "No task yet"], ["funded", "Funded"], ["reported", "Reported"],
    ["release", "Release proposed"], ["refund", "Refund proposed"],
    ["frozen1", "Frozen, one objection"], ["frozen2", "Frozen, two objections"],
    ["paid", "Helper paid"], ["back", "Refunded"],
  ];

  // The shortest honest way to each state: real calls, in order.
  var ROUTES = {
    none: [],
    funded: ["fund"],
    reported: ["fund", "report"],
    release: ["fund", "report", "releaseChecked"],
    refund: ["fund", "refund"],
    frozen1: ["fund", "report", "releaseChecked", "ownerObject"],
    frozen2: ["fund", "report", "releaseChecked", "ownerObject", "refund", "helperObject"],
    paid: ["fund", "report", "releaseChecked", "wait", "settle"],
    back: ["fund", "refund", "wait", "settle"],
  };

  var GATE = [
    { id: "controller", text: "The call comes from HELD's server key.", err: "NotController" },
    { id: "paused", text: "The vault is not paused.", err: "IsPaused" },
    { id: "approval", text: "The phone's approval covers exactly this request. With none, the server acts alone.", err: "BadApproval" },
    { id: "fee", text: "The fee is within the vault's limit for a fee.", err: "FeeTooHigh" },
    { id: "perTask", text: "The total is within the limit for one task.", err: "OverCap(1)" },
    { id: "serverDay", text: "Alone, the server stays within its own limit for the day.", err: "OverCap(2)", server: true },
    { id: "serverWeek", text: "Alone, the server stays within its own limit for the week.", err: "OverCap(3)", server: true },
    { id: "day", text: "Everything sent today stays within the day's limit.", err: "OverCap(2)" },
    { id: "week", text: "Everything sent this week stays within the week's limit.", err: "OverCap(3)" },
    { id: "helper", text: "", err: "HelperMismatch" },
    { id: "swap", text: "If the vault is short of USDC, it buys exactly the difference, and pays no more than the request allows.", err: "PriceAboveLimit" },
    { id: "open", text: "The escrow takes the money and opens the task.", err: "TaskExists" },
  ];

  // ---------------------------------------------------------------- numbers and time

  function usd(units) {
    var cents = (units + U / 200n) / (U / 100n);
    return "$" + (cents / 100n).toString() + "." + (cents % 100n).toString().padStart(2, "0");
  }

  function nat(value) {
    var R = M.RAILS[S.rail];
    var show = R.native === "WETH" ? 6 : 2;
    var scale = 10n ** BigInt(R.nativeDecimals - show);
    var q = (value + scale / 2n) / scale;
    var one = 10n ** BigInt(show);
    return (q / one).toString() + "." + (q % one).toString().padStart(show, "0") + " " + R.native;
  }

  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function two(n) { return String(n).padStart(2, "0"); }
  function clock(ts) {
    var d = new Date(ts * 1000);
    return two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + ":" + two(d.getUTCSeconds());
  }
  function day(ts) {
    var d = new Date(ts * 1000);
    return DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
  }
  function stamp(ts) {
    var d = new Date(ts * 1000);
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()].slice(0, 3) + " " + clock(ts);
  }
  function span(seconds) {
    var s = Math.max(0, Math.round(seconds));
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    if (d) return d + (d === 1 ? " day" : " days") + (h ? " " + h + " h" : "");
    if (h) return h + " h" + (m ? " " + m + " min" : "");
    if (m) return m + " min" + (r ? " " + r + " s" : "");
    return r + " s";
  }
  function nextDay(now) { return (Math.floor(now / M.DAY) + 1) * M.DAY; }
  function nextWeek(now) { return (Math.floor(now / M.WEEK) + 1) * M.WEEK; }

  function nameOf(id) { return WHO[id] || String(id); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function errText(e) {
    if (e.name === "Error") return 'Error("' + e.args[0] + '")';
    return e.name + (e.args.length ? "(" + e.args.join(", ") + ")" : "");
  }
  function eventOf(r, name) {
    for (var i = 0; i < r.events.length; i += 1) if (r.events[i].name === name) return r.events[i].args;
    return null;
  }

  // ---------------------------------------------------------------- the page's own state

  var S = {
    rail: "sepolia", world: null, log: [], seq: 0, current: null, tasks: {}, order: [],
    form: null, lastFund: null, last: null, lastApproval: null, phones: 1, narrow: false,
  };

  function start(rail) {
    var R = M.RAILS[rail];
    S.rail = rail;
    S.world = M.createWorld(rail);
    S.log = [];
    S.seq = 0;
    S.current = null;
    S.tasks = {};
    S.order = [];
    S.lastFund = null;
    S.last = null;
    S.lastApproval = null;
    S.phones = 1;
    S.form = rail === "hedera" ? { bill: "power", helper: "jo", how: "alone" } : { bill: "phone", helper: "mira", how: "phone" };
    S.world.phone.key = "phone key 1";
    aside("A new vault on " + R.label + ". It holds " + usd(S.world.usdc.vault) + " and " + nat(S.world.native.vault) + ".");
    press("setKey");
    buildHelpers();
  }

  function aside(text) {
    var entry = { kind: "aside", at: S.world.now, text: text };
    S.log.push(entry);
    S.last = entry;
  }

  function context() {
    var w = S.world;
    var t = S.current ? M.taskOf(w, S.current) : null;
    return {
      task: S.current || NO_TASK,
      has: Boolean(S.current),
      helper: (t && w.names[t.helperName]) || S.form.helper,
      form: S.form,
      lastApproval: S.lastApproval,
    };
  }

  // ---------------------------------------------------------------- what each button sends

  /** HELD's server builds a request and sends it, as it should or in one of the ways it should not. */
  function fundCall(w, c, from) {
    var form = c.form;
    var how = from === "stranger" ? "alone" : form.how;
    var spec = { amount: BILLS[form.bill].amount, helper: form.helper };
    if (how === "fee") spec.fee = 12n * U;
    if (how === "twice" && c.has) spec.taskId = c.task;
    var t = M.makeRequest(w, spec);
    var signed = null;
    var approval = null;
    if (how === "amount") {
      signed = t;
      approval = M.sign(w, t);
      t = Object.assign({}, t, { amount: t.amount + 20n * U });
    } else if (how === "replay") {
      approval = c.lastApproval || M.sign(w, M.makeRequest(w, spec));
    } else if (how === "address") {
      t = Object.assign({}, t, { helper: "stranger" });
      approval = M.sign(w, t);
    } else if (how !== "alone") {
      approval = M.sign(w, t);
    }
    var price = w.priceBps;
    if (how === "price") w.priceBps = Math.round(price * 1.05);
    var receipt = M.fundTask(w, from || "controller", t, approval);
    w.priceBps = price;
    return { receipt: receipt, request: t, approval: approval, how: how, signed: signed };
  }

  var ACTS = {
    fund: function (w, c) { return fundCall(w, c); },
    report: function (w, c) { return M.reportDone(w, c.helper, c.task, "0x" + (0x51a7 + w.taskCounter).toString(16) + "c0de"); },
    helperObject: function (w, c) { return M.object(w, c.helper, c.task); },
    releaseChecked: function (w, c) { return M.proposeRelease(w, "settler", c.task, true); },
    releaseUnchecked: function (w, c) { return M.proposeRelease(w, "settler", c.task, false); },
    refund: function (w, c) { return M.proposeRefund(w, "settler", c.task); },
    ownerObject: function (w, c) { return M.objectTo(w, "owner", c.task); },
    pause: function (w) { return M.setPaused(w, "owner", !w.vault.paused); },
    withdraw: function (w) { return M.withdraw(w, "owner", "owner", 10n * U); },
    setKey: function (w) { return M.setApprovalKey(w, "owner", w.phone.key); },
    settle: function (w, c) { return M.settle(w, "anyone", c.task); },
    resolveHelper: function (w, c) { return M.resolve(w, "arbitrator", c.task, true); },
    resolvePerson: function (w, c) { return M.resolve(w, "arbitrator", c.task, false); },
    xFund: function (w, c) { return fundCall(w, c, "stranger"); },
    xWithdraw: function (w) { return M.withdraw(w, "stranger", "stranger", w.usdc.vault); },
    xPause: function (w) { return M.setPaused(w, "stranger", true); },
    xKey: function (w) { return M.setApprovalKey(w, "stranger", "a stranger's key"); },
    xReport: function (w, c) { return M.reportDone(w, "stranger", c.task); },
    xRelease: function (w, c) { return M.proposeRelease(w, "stranger", c.task, true); },
    xObject: function (w, c) { return M.object(w, "stranger", c.task); },
    xResolve: function (w, c) { return M.resolve(w, "stranger", c.task, true); },
  };

  var CLOCK = {
    t30: function () { return 30; },
    t120: function () { return 120; },
    t300: function () { return 300; },
    tDay: function (now) { return nextDay(now) - now; },
    tWeek: function (now) { return nextWeek(now) - now; },
    wait: function (now) {
      var t = S.current ? M.taskOf(S.world, S.current) : null;
      return t && t.settleableAt > now ? t.settleableAt - now : 0;
    },
  };

  /** Would this call go through if it were sent now? Tried on a copy of everything. */
  function wouldPass(id) {
    var copy = structuredClone(S.world);
    var out = ACTS[id](copy, context());
    return (out.receipt || out).ok;
  }

  function nodeOf(taskId) {
    if (!taskId) return "none";
    var t = M.taskOf(S.world, taskId);
    if (t.state === "Settled") return S.tasks[taskId].outcome || "paid";
    return STATE_NODE[t.state];
  }

  function press(id) {
    if (id === "newPhone") {
      S.phones += 1;
      S.world.phone.key = "phone key " + S.phones;
      aside("The person has a new phone. It made its own key, " + S.world.phone.key + ". The vault still accepts only " + S.world.vault.key + ".");
      return;
    }
    if (CLOCK[id]) {
      var seconds = CLOCK[id](S.world.now);
      if (seconds <= 0) return;
      M.advance(S.world, seconds);
      aside(span(seconds) + " pass. It is " + day(S.world.now) + ", " + clock(S.world.now) + " UTC.");
      return;
    }

    var before = nodeOf(S.current);
    var out = ACTS[id](S.world, context());
    var r = out.receipt || out;
    var extra = out.receipt ? out : {};

    if (r.fn === "fundTask") {
      S.lastFund = { receipt: r, bill: S.form.bill, helper: S.form.helper, how: extra.how };
      if (r.ok) {
        S.current = extra.request.taskId;
        S.order.push(S.current);
        S.tasks[S.current] = { path: ["none>funded"], outcome: null, bill: S.form.bill };
        if (eventOf(r, "TaskFunded").tier === 1) S.lastApproval = extra.approval;
      }
    } else if (r.ok && S.current) {
      var settled = eventOf(r, "Settled");
      if (settled) S.tasks[S.current].outcome = settled.toHelper ? "paid" : "back";
      var after = nodeOf(S.current);
      if (after !== before) S.tasks[S.current].path.push(before + ">" + after);
    }

    S.seq += 1;
    var entry = { kind: "tx", seq: S.seq, at: r.at, receipt: r, text: r.ok ? said(r, extra) : refusal(r, extra), note: unexpected(r, extra) };
    S.log.push(entry);
    S.last = entry;
  }

  // ---------------------------------------------------------------- plain words for what happened

  function said(r, extra) {
    var a = r.args;
    var R = M.RAILS[S.rail];
    var ev;
    switch (r.fn) {
      case "setApprovalKey":
        return "The vault now accepts approvals signed by " + a.key + ", and by no other key.";
      case "setPaused":
        return a.paused
          ? "The vault is paused. It funds nothing until its owner opens it again. Tasks already in the escrow carry on."
          : "The vault is open again.";
      case "withdraw":
        return usd(a.amount) + " left the vault for the person's own wallet.";
      case "fundTask": {
        ev = eventOf(r, "TaskFunded");
        var t = a.request;
        var s = usd(t.amount + t.fee) + " is in the escrow for " + nameOf(ev.helper) + ": " + usd(t.amount) + " for the bill and " + usd(t.fee) + " for the work. ";
        s += ev.tier === 1 ? "The phone approved it." : "The server sent it alone, inside its own smaller limits.";
        if (ev.shortfall > 0n) s += " The vault was " + usd(ev.shortfall) + " short, so it sold " + nat(ev.spentIn) + " on " + R.dex + " for exactly that, in the same transaction.";
        return s + (unexpected(r, extra) ? " " + unexpected(r, extra) : "");
      }
      case "reportDone":
        return cap(nameOf(r.from)) + " says the bill is paid. No money moves on a helper's word alone.";
      case "proposeRelease":
        ev = eventOf(r, "ReleaseProposed");
        return "HELD proposes to pay the helper. " + (a.checkedIndependently
          ? "The biller's own confirmation was checked, so the wait is short. "
          : "Nothing confirmed it independently, so the wait is longer. ")
          + "Either side can object until " + clock(ev.settleableAt) + ".";
      case "proposeRefund":
        ev = eventOf(r, "RefundProposed");
        return "HELD proposes to send the money back to the vault. Either side can object until " + clock(ev.settleableAt) + ".";
      case "object":
      case "objectTo":
        ev = eventOf(r, "Objected");
        return cap(r.fn === "objectTo" ? "the person, through their vault," : nameOf(r.from)) + " objected. The money stays where it is. "
          + (ev.objections === 1 ? "HELD's settler key may make one more proposal." : "That is the second objection, so only the arbitrator can decide now.");
      case "settle":
      case "resolve": {
        ev = eventOf(r, "Settled");
        var lead = r.fn === "resolve" ? "The arbitrator decided for " + (a.toHelper ? "the helper. " : "the person. ") : "";
        return lead + (ev.toHelper
          ? "The helper is paid " + usd(ev.toHelperAmount) + ", and HELD keeps " + usd(ev.commissionPaid) + "."
          : usd(ev.refunded) + " is back in the vault. HELD keeps nothing.");
      }
      default:
        return "";
    }
  }

  /** One of the cases under "should be refused" that went through, and why it did. */
  function unexpected(r, extra) {
    if (!r.ok || r.fn !== "fundTask") return "";
    if (extra.how === "address") return "On this chain the vault cannot look a name up, so it paid the address it was given and not " + r.args.request.helperName + ". The notes at the foot of the page say more.";
    if (extra.how === "price" && eventOf(r, "TaskFunded").shortfall === 0n) return "The vault held enough USDC, so there was nothing to buy and the price did not matter.";
    if (extra.how === "twice") return "There was no earlier task to send again, so this was a first send.";
    return "";
  }

  function wrongState(r) {
    var state = r.error.args[0];
    if (state === "None") return "There is no task yet.";
    if (state === "Settled") return "The task is settled. Nothing more can happen to it.";
    switch (r.fn) {
      case "reportDone":
        return "The helper has already reported this task.";
      case "proposeRelease":
        if (state === "Frozen") return "After two objections only the arbitrator can decide.";
        return "A proposal is already waiting. It is settled or objected to first.";
      case "proposeRefund":
        if (state === "Reported") return "The escrow takes a refund proposal before the helper reports, or after a first objection. From here HELD can propose the release, and the person can object to it.";
        if (state === "Frozen") return "After two objections only the arbitrator can decide.";
        return "A proposal is already waiting. It is settled or objected to first.";
      case "object":
      case "objectTo":
        return "There is nothing to object to. An objection answers a proposal, while its wait runs.";
      case "settle":
        if (state === "Frozen") return "The task is frozen. A new proposal or the arbitrator comes first.";
        return "There is no proposal to settle yet.";
      case "resolve":
        if (state === "Frozen") return "There has been one objection. The arbitrator comes in only after two.";
        return "The arbitrator decides only when a task is frozen after two objections.";
      default:
        return "This call is not allowed while the task is " + state + ".";
    }
  }

  function refusal(r, extra) {
    var e = r.error;
    var w = S.world;
    var R = M.RAILS[S.rail];
    var last = r.checks.length ? r.checks[r.checks.length - 1] : null;
    var d = last ? last.data : {};
    var t = r.args.request;
    switch (e.name) {
      case "NotController":
        return "Only HELD's server key may ask the vault to fund a task. This came from " + nameOf(r.from) + ".";
      case "IsPaused":
        return "The vault is paused. Only its owner can open it again.";
      case "BadApproval":
        if (extra.how === "amount") return "The phone signed " + usd(extra.signed.amount) + ". The request now says " + usd(t.amount) + ", so the approval no longer fits it.";
        if (extra.how === "replay") return "This approval was made for another task. The phone signs the task's id and the vault's counter with everything else, so an approval fits one request, once.";
        if (w.vault.key !== w.phone.key) return "The phone signed with " + w.phone.key + ". The vault accepts only " + w.vault.key + ".";
        return "The approval does not fit this request.";
      case "FeeTooHigh":
        return "The fee is " + usd(d.fee) + ". The vault allows " + usd(d.max) + " at most, whoever approves.";
      case "OverCap": {
        var which = e.args[0];
        if (which === 1) {
          return d.tier === 2
            ? usd(d.x) + " is more than the server may send alone for one task, which is " + usd(d.cap) + ". It needs the phone's approval."
            : usd(d.x) + " is more than the limit for one task, " + usd(d.cap) + ", even with the phone's approval.";
        }
        var when = which === 2 ? "today" : "this week";
        var again = which === 2 ? "at 00:00 UTC, in " + span(nextDay(w.now) - w.now) : "on Thursday at 00:00 UTC, in " + span(nextWeek(w.now) - w.now);
        return (d.tier === 2
          ? "The server has sent " + usd(d.used) + " alone " + when + ". " + usd(d.x) + " more would pass its limit of " + usd(d.cap) + "."
          : usd(d.used) + " has left the vault " + when + ". " + usd(d.x) + " more would pass the limit of " + usd(d.cap) + ".")
          + " The count starts again " + again + ". Nothing can reset it sooner.";
      }
      case "HelperMismatch":
        if (d.resolved) return t.helperName + " resolves to " + nameOf(d.resolved) + "'s address, and the request names another. The vault looked the name up itself, inside the transaction, so a wrong address from the server cannot be paid.";
        return R.resolvesNames ? t.helperName + " does not resolve to an address." : "The request carries no address for the helper.";
      case "PriceAboveLimit":
        return "Buying the missing " + usd(d.shortfall) + " would cost " + nat(d.cost) + " now. The request allows " + nat(d.maxIn) + " at most, set from the price when HELD asked.";
      case "NotEnoughHbar":
        return "The swap needs " + nat(d.cost) + " and the vault holds " + nat(d.held) + ".";
      case "Error":
        return "The vault does not hold enough " + R.native + " to buy the missing " + usd(d.shortfall) + ". The pool's own refusal is passed on as it is.";
      case "TaskExists":
        return "The escrow already has a task with this id. The whole transaction is undone, including what the vault had counted against its limits.";
      case "FeeBelowCommission":
        return "The fee is below the escrow's commission of " + usd(w.escrow.commission) + ".";
      case "NotOwner":
        return "Only the vault's owner can do this. This came from " + nameOf(r.from) + ".";
      case "NotHelper":
        return S.current ? "Only the helper the task names can report it done." : "There is no task yet, so no one is its helper.";
      case "NotSettler":
        return "Only HELD's settler key can propose where the money goes.";
      case "NotArbitrator":
        return "Only the arbitrator can decide a dispute.";
      case "NotParty":
        return S.current ? "Only the two sides can object: the vault that paid, and the helper." : "There is no task yet, so no one is a party to it.";
      case "CoolOffOver":
        return "The wait has ended. An objection counts only while it runs.";
      case "TooEarly":
        return "The wait ends at " + clock(e.args[0]) + ", in " + span(e.args[0] - r.at) + ". Until then either side can object.";
      case "WrongState":
        return wrongState(r);
      case "ERC20InsufficientBalance":
        return "The vault does not hold that much USDC.";
      default:
        return "";
    }
  }

  // ---------------------------------------------------------------- the map

  var WIDE = {
    w: 960, h: 314, nw: 150, nh: 46,
    nodes: { none: [90, 40], funded: [90, 160], reported: [350, 40], release: [610, 40], frozen: [610, 160], refund: [610, 280], paid: [870, 40], back: [870, 280] },
    edges: {
      "none>funded": ["M90,63 L90,135", 80, 104, "end"],
      "funded>reported": ["M130,137 C130,74 200,40 273,40", 196, 92, "start"],
      "reported>release": ["M425,40 L533,40", 479, 28, "middle"],
      "funded>release": ["M165,153 C360,153 420,109 533,56", 396, 150, "start"],
      "funded>refund": ["M165,168 C360,168 420,280 533,280", 400, 216, "start"],
      "release>frozen": ["M590,63 L590,135", 582, 104, "end"],
      "frozen>release": ["M630,137 L630,65", 638, 104, "start"],
      "refund>frozen": ["M590,257 L590,185", 582, 224, "end"],
      "frozen>refund": ["M630,183 L630,255", 638, 224, "start"],
      "release>paid": ["M685,40 L793,40", 739, 28, "middle"],
      "refund>back": ["M685,280 L793,280", 739, 268, "middle"],
      "frozen>paid": ["M685,152 C800,152 870,124 870,65", 816, 122, "end"],
      "frozen>back": ["M685,168 C800,168 870,196 870,255", 816, 206, "end"],
    },
  };

  var NARROW = {
    w: 320, h: 540, nw: 132, nh: 42,
    nodes: { none: [160, 26], funded: [160, 110], reported: [76, 194], release: [76, 286], refund: [244, 286], frozen: [160, 378], paid: [76, 480], back: [244, 480] },
    edges: {
      "none>funded": ["M160,47 L160,87"],
      "funded>reported": ["M128,131 C128,156 76,150 76,171"],
      "reported>release": ["M76,215 L76,263"],
      "funded>release": ["M154,131 C154,226 150,236 124,263"],
      "funded>refund": ["M192,131 C192,206 244,206 244,263"],
      "release>frozen": ["M112,307 L138,355"],
      "frozen>release": ["M116,357 L90,309"],
      "refund>frozen": ["M208,307 L182,355"],
      "frozen>refund": ["M204,357 L230,309"],
      "release>paid": ["M40,307 L40,457"],
      "refund>back": ["M280,307 L280,457"],
      "frozen>paid": ["M136,399 L102,457"],
      "frozen>back": ["M184,399 L218,457"],
    },
  };

  function openEdges() {
    var node = nodeOf(S.current);
    var open = {};
    function mark(edge, ids) {
      if (ids.some(wouldPass)) open[edge] = true;
    }
    if (node === "none") mark("none>funded", ["fund"]);
    if (node === "funded") {
      mark("funded>reported", ["report"]);
      mark("funded>release", ["releaseChecked"]);
      mark("funded>refund", ["refund"]);
    }
    if (node === "reported") mark("reported>release", ["releaseChecked"]);
    if (node === "release") {
      mark("release>frozen", ["ownerObject", "helperObject"]);
      mark("release>paid", ["settle"]);
    }
    if (node === "refund") {
      mark("refund>frozen", ["ownerObject", "helperObject"]);
      mark("refund>back", ["settle"]);
    }
    if (node === "frozen") {
      mark("frozen>release", ["releaseChecked"]);
      mark("frozen>refund", ["refund"]);
      mark("frozen>paid", ["resolveHelper"]);
      mark("frozen>back", ["resolvePerson"]);
    }
    return open;
  }

  function marker(kind) {
    return '<marker id="ah' + (kind ? "-" + kind : "") + '" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto">'
      + '<path d="M0,1.4 L10,5 L0,8.6 z" class="ah ' + kind + '"/></marker>';
  }

  function renderMap(open) {
    var L = S.narrow ? NARROW : WIDE;
    var here = nodeOf(S.current);
    var path = S.current ? S.tasks[S.current].path : [];
    var seenEdge = {};
    var seenNode = {};
    path.forEach(function (id) {
      var ends = id.split(">");
      seenEdge[id] = true;
      seenNode[ends[0]] = true;
      seenNode[ends[1]] = true;
    });

    var svg = '<svg viewBox="0 0 ' + L.w + " " + L.h + '" role="img" aria-label="' + esc("The states of a task. It is now: " + stateWords() + ".") + '">';
    svg += "<defs>" + marker("") + marker("seen") + marker("open") + "</defs>";

    ["", "seen", "open"].forEach(function (layer) {
      Object.keys(L.edges).forEach(function (id) {
        var kind = open[id] ? "open" : seenEdge[id] ? "seen" : "";
        if (kind !== layer) return;
        svg += '<path class="edge ' + kind + '" d="' + L.edges[id][0] + '" marker-end="url(#ah' + (kind ? "-" + kind : "") + ')"/>';
      });
    });
    Object.keys(L.edges).forEach(function (id) {
      var e = L.edges[id];
      if (e.length < 4) return;
      var kind = open[id] ? "open" : seenEdge[id] ? "seen" : "";
      svg += '<text class="elabel ' + kind + '" x="' + e[1] + '" y="' + e[2] + '" text-anchor="' + e[3] + '">' + EDGE_FN[id] + "</text>";
    });
    Object.keys(L.nodes).forEach(function (id) {
      var p = L.nodes[id];
      var cls = "node" + (id === "none" ? " start" : "") + (seenNode[id] ? " seen" : "") + (id === here ? " here" : "");
      var round = id === "paid" || id === "back" ? L.nh / 2 : 12;
      svg += '<g class="' + cls + '" data-node="' + id + '"><title>Set the state: ' + NODE_WORDS[id] + "</title>"
        + '<rect x="' + (p[0] - L.nw / 2) + '" y="' + (p[1] - L.nh / 2) + '" width="' + L.nw + '" height="' + L.nh + '" rx="' + round + '"/>'
        + '<text x="' + p[0] + '" y="' + p[1] + '">' + NODE_WORDS[id] + "</text></g>";
    });
    svg += "</svg>";

    var box = $("diagram");
    box.className = "diagram" + (S.narrow ? " narrow" : "");
    box.innerHTML = svg;
  }

  function stateWords() {
    var node = nodeOf(S.current);
    if (node !== "frozen") return NODE_WORDS[node];
    var n = M.taskOf(S.world, S.current).objections;
    return "Frozen, " + (n === 1 ? "one objection" : "two objections");
  }

  function stateKey() {
    var node = nodeOf(S.current);
    return node === "frozen" ? "frozen" + M.taskOf(S.world, S.current).objections : node;
  }

  // ---------------------------------------------------------------- the strip, the next step

  function helperName(t) {
    return nameOf(S.world.names[t.helperName] || t.helper);
  }

  function renderNow() {
    var w = S.world;
    var node = nodeOf(S.current);
    var t = S.current ? M.taskOf(w, S.current) : null;
    var text = "";
    if (node === "none") {
      text = "The vault holds " + usd(w.usdc.vault) + " and " + nat(w.native.vault) + (w.vault.paused ? ", and it is paused." : ".");
    } else if (node === "funded") {
      text = usd(t.amount + t.fee) + " is in the escrow for " + helperName(t) + ". They pay the bill next.";
    } else if (node === "reported") {
      text = helperName(t) + " says it is paid. HELD checks before it proposes anything.";
    } else if (node === "release" || node === "refund") {
      var left = t.settleableAt - w.now;
      text = (node === "release" ? "HELD proposed to pay the helper. " : "HELD proposed to send the money back. ")
        + (left > 0 ? "Either side can object for another " + span(left) + "." : "The wait is over, so anyone can settle.");
    } else if (node === "frozen") {
      text = t.objections === 1 ? "One objection. HELD's settler key may propose once more." : "Two objections. Only the arbitrator can decide.";
    } else if (node === "paid") {
      text = "The helper was paid " + usd(t.amount + t.fee - w.escrow.commission) + ", and HELD kept " + usd(w.escrow.commission) + ".";
    } else {
      text = usd(t.amount + t.fee) + " went back to the vault.";
    }
    $("now-pill").textContent = stateWords();
    $("now-text").textContent = text;
    $("now-clock").textContent = clock(w.now) + " UTC";

    var last = S.last;
    var el = $("now-last");
    el.className = "now-last";
    if (!last) {
      el.textContent = "";
    } else if (last.kind === "aside") {
      el.textContent = last.text;
    } else {
      var r = last.receipt;
      var call = "<code>" + esc(r.to + "." + r.fn) + "</code> from " + esc(nameOf(r.from));
      if (r.ok) {
        el.innerHTML = "Last: " + call + " went through." + (last.note ? " " + esc(last.note) : "");
      } else {
        el.className = "now-last refused";
        el.innerHTML = "Last: " + call + " was refused, <code>" + esc(errText(r.error)) + "</code>. " + esc(last.text);
      }
    }
  }

  function nextStep() {
    var w = S.world;
    var node = nodeOf(S.current);
    var t = S.current ? M.taskOf(w, S.current) : null;
    if (node === "none" || node === "paid" || node === "back") {
      return { label: "Next: fund the " + BILLS[S.form.bill].label.toLowerCase(), steps: ["fund"] };
    }
    if (node === "funded") return { label: "Next: " + helperName(t) + " says it's paid", steps: ["report"] };
    if (node === "reported") return { label: "Next: propose the release", steps: ["releaseChecked"] };
    if (node === "release" || node === "refund") {
      if (t.settleableAt > w.now) return { label: "Next: wait " + span(t.settleableAt - w.now), steps: ["wait"] };
      return { label: "Next: settle", steps: ["settle"] };
    }
    if (t.objections === 1) return { label: "Next: propose a refund", steps: ["refund"] };
    return { label: "Next: the arbitrator decides", steps: ["resolvePerson"] };
  }

  function renderFromHere(open) {
    var node = nodeOf(S.current);
    var bits = Object.keys(open).map(function (id) {
      return "<code>" + EDGE_FN[id] + "</code> to " + NODE_WORDS[id.split(">")[1]];
    });
    var text;
    if (node === "paid" || node === "back") {
      text = "This task is settled, and nothing more can happen to it. The next one starts from No task yet.";
    } else if (bits.length) {
      text = "From here: " + bits.join(", ") + ".";
      var t = S.current ? M.taskOf(S.world, S.current) : null;
      if (t && t.settleableAt > S.world.now) text += " <code>settle</code> opens at " + clock(t.settleableAt) + " UTC.";
    } else {
      text = "Nothing on the map can be sent from here right now. Press a dashed button and the log gives the reason.";
    }
    $("from-here").innerHTML = text;
  }

  // ---------------------------------------------------------------- funding: the form and the checks

  function formQuote() {
    var copy = structuredClone(S.world);
    var t = M.makeRequest(copy, { amount: BILLS[S.form.bill].amount, helper: S.form.helper });
    var x = t.amount + t.fee;
    return { t: t, x: x, shortfall: copy.usdc.vault >= x ? 0n : x - copy.usdc.vault };
  }

  function renderFund() {
    var q = formQuote();
    var helper = M.HELPERS[S.form.helper];
    var s = usd(q.t.amount) + " for the bill and " + usd(q.t.fee) + " for " + helper.first + ": <b>" + usd(q.x) + "</b>. ";
    s += q.shortfall > 0n
      ? "The vault holds " + usd(S.world.usdc.vault) + ", so it would buy " + usd(q.shortfall) + " for at most " + nat(q.t.maxIn) + "."
      : "The vault holds " + usd(S.world.usdc.vault) + ", so nothing needs buying.";
    $("fund-sum").innerHTML = s;
    $("how").value = S.form.how;
  }

  function gateDetail(check) {
    var d = check.data;
    switch (check.id) {
      case "approval":
        if (!check.ok) return "The approval does not fit.";
        return d.tier === 1 ? "Signed by the phone, so the phone's limits apply." : "No approval, so the server's smaller limits apply.";
      case "fee":
        return check.ok ? "" : usd(d.fee) + " against " + usd(d.max) + ".";
      case "perTask":
        return check.ok ? "" : usd(d.x) + " against " + usd(d.cap) + ".";
      case "serverDay": case "serverWeek": case "day": case "week":
        return check.ok ? "" : usd(d.used) + " used, " + usd(d.x) + " more, against " + usd(d.cap) + ".";
      case "helper":
        if (!check.ok) return d.resolved ? "The name gives " + nameOf(d.resolved) + "'s address. The request names another." : "No address.";
        return d.resolved ? "Resolved to " + nameOf(d.resolved) + "'s address." : "Paid as given: " + nameOf(d.given) + "'s address.";
      case "swap":
        if (!check.ok) return nat(d.cost) + " needed, " + nat(d.maxIn) + " allowed, " + nat(d.held) + " held.";
        return d.shortfall > 0n ? "Bought " + usd(d.shortfall) + " for " + nat(d.spentIn) + "." : "Nothing to buy.";
      default:
        return "";
    }
  }

  function renderGate() {
    var R = M.RAILS[S.rail];
    var last = S.lastFund;
    var by = {};
    var stopped = false;
    var serverTier = false;
    if (last) {
      last.receipt.checks.forEach(function (c) {
        by[c.id] = c;
        if (c.id === "approval" && c.ok && c.data.tier === 2) serverTier = true;
      });
    }
    var html = "";
    GATE.forEach(function (g, i) {
      var text = g.text || (R.resolvesNames
        ? "The helper's name resolves, inside the transaction, to the address in the request."
        : "The request carries an address for the helper. This chain has no ENS for the vault to ask.");
      var c = by[g.id];
      var cls = "skip";
      var mark = "·";
      var detail = "";
      var err = g.err;
      if (c) {
        cls = c.ok ? "pass" : "stop";
        mark = c.ok ? "✓" : "–";
        detail = gateDetail(c);
        if (!c.ok) {
          stopped = true;
          err = errText(last.receipt.error);
        }
      } else if (last && !stopped && g.server && !serverTier) {
        detail = "Does not apply: the phone approved.";
      }
      html += '<li class="' + cls + '"><span class="mark" aria-hidden="true">' + mark + "</span>"
        + '<span class="what">' + (i + 1) + ". " + esc(text) + '</span><span class="err">' + esc(err) + "</span>"
        + (detail ? '<span class="detail">' + esc(detail) + "</span>" : "") + "</li>";
    });
    $("gate").innerHTML = html;

    var note = "Nothing has been sent yet. The names on the right are what the contract answers when a check stops it.";
    if (last) {
      var r = last.receipt;
      var t = r.args.request;
      note = "The last attempt: " + BILLS[last.bill].label.toLowerCase() + ", " + usd(t.amount + t.fee) + " for " + t.helperName + ". "
        + (r.ok ? "Every check passed." : "It stopped at the line marked with a dash, and nothing changed.");
    }
    $("gate-note").textContent = note;
  }

  // ---------------------------------------------------------------- the buttons

  function renderActs() {
    var w = S.world;
    document.querySelectorAll("button.act").forEach(function (b) {
      var id = b.dataset.act;
      b.classList.toggle("would-refuse", Boolean(ACTS[id]) && !wouldPass(id));
    });
    $("pause-label").textContent = w.vault.paused ? "Open the vault again" : "Pause the vault";
    $("pause-code").textContent = "vault.setPaused(" + (w.vault.paused ? "false" : "true") + ")";

    var c = context();
    var helper = M.HELPERS[c.helper];
    $("helper-title").textContent = "The helper, " + helper.first;
    $("helper-who").textContent = helper.name + ", the address the task names. They pay the bill with their own money first.";

    var step = nextStep();
    $("next").textContent = step.label;

    pressed("rails", S.rail);
    pressed("bills", S.form.bill);
    pressed("helpers", S.form.helper);
    pressed("states", stateKey());
  }

  function pressed(groupId, value) {
    $(groupId).querySelectorAll("button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.value === value));
    });
  }

  function tabs(groupId, items, onPick) {
    var box = $(groupId);
    box.innerHTML = items.map(function (it) {
      return '<button type="button" data-value="' + esc(it[0]) + '">' + esc(it[1]) + "</button>";
    }).join("");
    box.onclick = function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      onPick(b.dataset.value);
      render();
    };
  }

  function buildHelpers() {
    tabs("helpers", M.RAILS[S.rail].helpers.map(function (id) {
      return [id, M.HELPERS[id].first + " · " + usd(M.HELPERS[id].fee) + " fee"];
    }), function (v) { S.form.helper = v; });
  }

  // ---------------------------------------------------------------- the ledger

  function facts(rows) {
    return '<dl class="facts">' + rows.map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd" + (r[2] ? ' class="' + r[2] + '"' : "") + ">" + r[1] + "</dd>";
    }).join("") + "</dl>";
  }

  function renderTask() {
    var w = S.world;
    var html = "<h3>The task</h3>";
    if (!S.current) {
      $("task-card").innerHTML = html + '<p class="who">No task yet. The escrow holds one record for each task, from the moment the vault funds it.</p>';
      return;
    }
    if (S.order.length > 1) {
      html += '<div class="tabs" role="group" aria-label="Which task">' + S.order.map(function (id) {
        var node = nodeOf(id);
        return '<button type="button" data-task="' + id + '" data-key="task-' + id + '" aria-pressed="' + (id === S.current) + '">'
          + esc(BILLS[S.tasks[id].bill].label + " · " + NODE_WORDS[node]) + "</button>";
      }).join("") + "</div>";
    }
    var t = M.taskOf(w, S.current);
    var paidTo = w.names[t.helperName];
    html += facts([
      ["For", esc(BILLS[S.tasks[S.current].bill].label)],
      ["Id", '<span class="mono">' + esc(S.current) + "</span>"],
      ["State", "<code>" + esc(t.state) + "</code>"],
      ["Payer", "the vault"],
      ["Helper", '<span class="mono">' + esc(t.helperName) + "</span>" + (paidTo === t.helper ? "" : ", but the address is " + esc(nameOf(t.helper)))],
      ["Amount", usd(t.amount) + " and a fee of " + usd(t.fee)],
      ["Pay the bill by", esc(day(t.deadline) + ", " + clock(t.deadline) + " UTC")],
      ["Can settle", t.settleableAt ? esc(clock(t.settleableAt) + " UTC" + (t.settleableAt > w.now ? ", in " + span(t.settleableAt - w.now) : ", now")) : "no proposal is waiting"],
      ["Objections", String(t.objections)],
      ["Proof", t.proofHash ? '<span class="mono">' + esc(t.proofHash) + "</span>" : "none yet"],
    ]);
    $("task-card").innerHTML = html;
  }

  function renderMoney() {
    var w = S.world;
    var R = M.RAILS[S.rail];
    var rows = [["The vault", usd(w.usdc.vault)], ["The vault, " + R.native, nat(w.native.vault)], ["The escrow", usd(w.usdc.escrow)]];
    R.helpers.forEach(function (id) { rows.push([M.HELPERS[id].first, usd(w.usdc[id])]); });
    rows.push(["HELD's fee account", usd(w.usdc.feeRecipient)]);
    rows.push(["The person's own wallet", usd(w.usdc.owner)]);
    if (w.usdc.stranger > 0n) rows.push(["A stranger's key", usd(w.usdc.stranger)]);
    $("money-card").innerHTML = "<h3>Where the money is</h3>" + '<dl class="rows">' + rows.map(function (r) {
      var zero = /^(\$0\.00|0\.0+ )/.test(r[1]);
      return '<div' + (zero ? ' class="zero"' : "") + "><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>";
    }).join("") + "</dl>"
      + '<p class="note">Test USDC unless it says otherwise. The escrow can pay two places only: the helper, or back to the vault.</p>';
  }

  function meter(label, used, capUnits, add) {
    var pUsed = Math.min(100, Number((used * 1000n) / capUnits) / 10);
    var over = add > 0n && used + add > capUnits;
    var pAdd = add > 0n ? Math.max(1.5, Math.min(100 - pUsed, Number((add * 1000n) / capUnits) / 10)) : 0;
    return '<div class="limit"><div class="line"><span>' + esc(label) + "</span><span>" + usd(used) + " of " + usd(capUnits) + "</span></div>"
      + '<div class="meter" aria-hidden="true"><i class="used" style="width:' + pUsed + '%"></i>'
      + (add > 0n ? '<i class="add' + (over ? " over" : "") + '" style="width:' + pAdd + '%"></i>' : "") + "</div>"
      + (over ? '<div class="over-note">' + usd(add) + " more would pass it.</div>" : "") + "</div>";
  }

  function renderLimits() {
    var w = S.world;
    var v = w.vault;
    var sp = M.spent(w);
    var q = formQuote();
    var alone = S.form.how === "alone";
    var html = "<h3>The limits</h3>";
    html += "<h4>Everything the vault sends</h4>";
    html += meter("Today", sp.day, v.phone.perDay, q.x);
    html += meter("This week", sp.week, v.phone.perWeek, q.x);
    html += "<h4>What the server may send alone</h4>";
    html += meter("Today", sp.serverDay, v.server.perDay, alone ? q.x : 0n);
    html += meter("This week", sp.serverWeek, v.server.perWeek, alone ? q.x : 0n);
    var perTask = alone ? v.server.perTask : v.phone.perTask;
    if (q.x > perTask) {
      html += '<p class="over-note">The task chosen is ' + usd(q.x) + ", more than the " + usd(perTask) + (alone ? " the server may send alone for one task." : " allowed for one task.") + "</p>";
    }
    html += facts([
      ["One task", usd(v.phone.perTask) + " with the phone's approval, " + usd(v.server.perTask) + " without"],
      ["A fee", "up to " + usd(v.maxFee)],
      ["Today ends", "in " + span(nextDay(w.now) - w.now)],
      ["This week ends", "in " + span(nextWeek(w.now) - w.now)],
    ]);
    html += '<p class="note">The lighter part of each bar is the task chosen under Fund a task. The limits are fixed when the vault is deployed, and nobody can change them afterwards.</p>';
    $("limits-card").innerHTML = html;
  }

  function renderVault() {
    var w = S.world;
    var v = w.vault;
    var match = v.key === w.phone.key;
    $("vault-card").innerHTML = "<h3>The vault</h3>" + facts([
      ["Chain", esc(M.RAILS[S.rail].label)],
      ["Now", esc(day(w.now) + ", " + clock(w.now) + " UTC")],
      ["Open or paused", v.paused ? "paused by its owner" : "open", v.paused ? "amber" : ""],
      ["Key it accepts", esc(v.key || "none set")],
      ["The phone's key", esc(w.phone.key) + (match ? "" : ", which the vault does not accept yet"), match ? "" : "amber"],
      ["Approvals used", String(v.nonce)],
      ["Buys USDC on", esc(M.RAILS[S.rail].dex)],
    ]) + '<p class="note">The count of approvals used is part of what the phone signs, so each approval works once.</p>';
  }

  // ---------------------------------------------------------------- the log

  function eventChip(e) {
    var a = e.args;
    var bits = [];
    switch (e.name) {
      case "ApprovalKeySet": bits.push(a.key); break;
      case "PausedSet": bits.push(String(a.paused)); break;
      case "TaskOpened": bits.push(usd(a.amount) + " + " + usd(a.fee), a.helperName); break;
      case "TaskFunded":
        bits.push(a.tier === 1 ? "tier 1, the phone" : "tier 2, the server alone");
        if (a.shortfall > 0n) bits.push("shortfall " + usd(a.shortfall), "spent " + nat(a.spentIn));
        break;
      case "ReleaseProposed": bits.push(a.checkedIndependently ? "checked" : "not checked", "settles from " + clock(a.settleableAt)); break;
      case "RefundProposed": bits.push("settles from " + clock(a.settleableAt)); break;
      case "Objected": bits.push("by " + nameOf(a.by), "objection " + a.objections); break;
      case "Resolved": bits.push(a.toHelper ? "to the helper" : "to the payer"); break;
      case "Settled":
        if (a.toHelper) bits.push("helper " + usd(a.toHelperAmount), "commission " + usd(a.commissionPaid));
        else bits.push("refunded " + usd(a.refunded));
        break;
      case "Withdrawn": bits.push(usd(a.amount)); break;
      default: break;
    }
    return '<span class="chip"><b>' + e.name + "</b>" + (bits.length ? " " + esc(bits.join(" · ")) : "") + "</span>";
  }

  function renderLog() {
    var html = "";
    var from = Math.max(0, S.log.length - 80);
    for (var i = S.log.length - 1; i >= from; i -= 1) {
      var en = S.log[i];
      if (en.kind === "aside") {
        html += '<div class="entry aside"><div><div class="when">' + stamp(en.at) + '</div></div><div><div class="what">' + esc(en.text) + "</div></div></div>";
        continue;
      }
      var r = en.receipt;
      var chips = r.ok ? r.events.map(eventChip).join("") : '<span class="chip amber"><b>' + esc(errText(r.error)) + "</b></span>";
      html += '<div class="entry"><div><div class="seq">#' + en.seq + '</div><div class="when">' + stamp(en.at) + "</div></div><div>"
        + '<div class="what"><span>' + esc(cap(nameOf(r.from))) + "</span><code>" + esc(r.to + "." + r.fn) + "</code>"
        + (r.ok ? '<span class="pill">went through</span>' : '<span class="pill amber">refused</span>') + "</div>"
        + (en.text ? '<p class="reason">' + esc(en.text) + "</p>" : "")
        + '<div class="chips">' + chips + "</div></div></div>";
    }
    $("log-list").innerHTML = html;
  }

  // ---------------------------------------------------------------- drawing it all

  function render() {
    var active = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    var open = openEdges();
    renderNow();
    renderMap(open);
    renderFromHere(open);
    renderFund();
    renderGate();
    renderActs();
    renderTask();
    renderMoney();
    renderLimits();
    renderVault();
    renderLog();
    if (active) {
      var again = document.querySelector('[data-key="' + active + '"]');
      if (again) again.focus();
    }
  }

  function jump(key) {
    if (!ROUTES[key]) return;
    start(S.rail);
    var label = SET_STATES.filter(function (s) { return s[0] === key; })[0][1];
    if (ROUTES[key].length) aside("Set the state: " + label + ". The transactions that lead there follow.");
    ROUTES[key].forEach(press);
  }

  function run(token) {
    var parts = token.split(":");
    if (parts[0] === "rail" && M.RAILS[parts[1]]) start(parts[1]);
    else if (parts[0] === "state") jump(parts[1]);
    else if (parts[0] === "bill" && BILLS[parts[1]]) S.form.bill = parts[1];
    else if (parts[0] === "helper" && M.RAILS[S.rail].helpers.indexOf(parts[1]) >= 0) S.form.helper = parts[1];
    else if (parts[0] === "how") S.form.how = parts[1];
    else if (parts[0] === "next") nextStep().steps.forEach(press);
    else if (ACTS[parts[0]] || CLOCK[parts[0]] || parts[0] === "newPhone") press(parts[0]);
  }

  function init() {
    tabs("rails", Object.keys(M.RAILS).map(function (id) { return [id, M.RAILS[id].label]; }), function (v) { start(v); });
    tabs("states", SET_STATES, function (v) { jump(v); });
    tabs("bills", Object.keys(BILLS).map(function (id) { return [id, BILLS[id].label + " · " + usd(BILLS[id].amount)]; }), function (v) { S.form.bill = v; });

    // A link can open the page on a chain, in a state, or after a list of presses:
    // ?rail=hedera&state=frozen1 or ?do=fund,report,releaseChecked,wait,settle
    var q = new URLSearchParams(location.search);
    start(M.RAILS[q.get("rail")] ? q.get("rail") : "sepolia");
    if (q.get("state")) jump(q.get("state"));
    (q.get("do") || "").split(",").filter(Boolean).forEach(run);

    document.addEventListener("click", function (e) {
      var act = e.target.closest("button.act");
      if (act) {
        press(act.dataset.act);
        render();
        return;
      }
      var task = e.target.closest("[data-task]");
      if (task) {
        S.current = task.dataset.task;
        render();
        return;
      }
      var node = e.target.closest("[data-node]");
      if (node) {
        jump(node.dataset.node === "frozen" ? "frozen1" : node.dataset.node);
        render();
      }
    });
    $("how").addEventListener("change", function (e) {
      S.form.how = e.target.value;
      render();
    });
    $("reset").addEventListener("click", function () {
      start(S.rail);
      render();
    });
    $("next").addEventListener("click", function () {
      nextStep().steps.forEach(press);
      render();
    });

    var figure = $("diagram").parentNode;
    function measure() {
      var narrow = figure.clientWidth < 860;
      if (narrow !== S.narrow) {
        S.narrow = narrow;
        renderMap(openEdges());
      }
    }
    S.narrow = figure.clientWidth < 860;
    if (window.ResizeObserver) new ResizeObserver(measure).observe(figure);
    else window.addEventListener("resize", measure);

    render();
  }

  init();
})();

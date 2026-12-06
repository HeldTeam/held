/* A model of HELD's two contracts, for the lifecycle page.
 *
 * It is a port of contracts/src/HeldVaultBase.sol (with the two hooks from HeldVaultSepolia.sol and
 * HeldVaultHedera.sol) and contracts/src/HeldEscrow.sol: the same checks in the same order, the same
 * error names, the same events. A transaction that reverts leaves the world exactly as it was.
 *
 * What is modelled, not computed: the phone's P-256 signature (a signature is "this key, over these
 * exact values"), ENS resolution (a table), and the swap (a price you can move). See the page's notes.
 *
 * Money is BigInt: USDC in units of 0.000001, WETH in wei, HBAR in tinybar. Time is in seconds.
 */
(function (root) {
  "use strict";

  var UNIT = 1000000n;
  var DAY = 86400;
  var WEEK = 7 * DAY;
  var START = Date.UTC(2026, 11, 6, 9, 0, 0) / 1000; // Sunday 6 December 2026, 09:00 UTC

  var STATES = ["None", "Funded", "Reported", "ReleaseProposed", "RefundProposed", "Frozen", "Settled"];

  var RAILS = {
    sepolia: {
      label: "Ethereum Sepolia",
      chainId: 11155111,
      native: "WETH",
      nativeDecimals: 18,
      dex: "Uniswap v3",
      // 46,700 test USDC per WETH, so one USDC unit costs 1e18 / 46,700e6 wei.
      priceNum: 10n ** 18n,
      priceDen: 46700n * UNIT,
      fundUsdc: 40n * UNIT,
      fundNative: 5n * 10n ** 15n,
      helpers: ["mira", "sam"],
      resolvesNames: true,
    },
    hedera: {
      label: "Hedera testnet",
      chainId: 296,
      native: "HBAR",
      nativeDecimals: 8,
      dex: "SaucerSwap",
      // 0.4148 HBAR per test USDC, so one USDC unit costs 41.48 tinybar.
      priceNum: 4148n,
      priceDen: 100n,
      fundUsdc: 10n * UNIT,
      fundNative: 48n * 10n ** 8n,
      helpers: ["jo"],
      resolvesNames: false,
    },
  };

  var HELPERS = {
    mira: { name: "mira.heldapp.eth", first: "Mira", fee: 6n * UNIT },
    sam: { name: "sam.heldapp.eth", first: "Sam", fee: 8n * UNIT },
    jo: { name: "jo.heldapp.eth", first: "Jo", fee: 4n * UNIT },
  };

  function Revert(name, args) {
    this.revert = true;
    this.errorName = name;
    this.args = args || [];
  }

  function createWorld(rail) {
    var R = RAILS[rail];
    if (!R) throw new Error("no such rail: " + rail);
    return {
      rail: rail,
      now: START,
      taskCounter: 0,
      priceBps: 10000, // the pool's price against the starting price, in hundredths of a percent
      usdc: { vault: R.fundUsdc, escrow: 0n, owner: 0n, feeRecipient: 0n, mira: 0n, sam: 0n, jo: 0n, stranger: 0n },
      native: { vault: R.fundNative },
      names: { "mira.heldapp.eth": "mira", "sam.heldapp.eth": "sam", "jo.heldapp.eth": "jo" },
      phone: { key: null }, // off-chain: the key the phone signs with
      vault: {
        owner: "owner",
        controller: "controller",
        escrow: "escrow",
        phone: { perTask: 150n * UNIT, perDay: 250n * UNIT, perWeek: 250n * UNIT },
        server: { perTask: 50n * UNIT, perDay: 100n * UNIT, perWeek: 100n * UNIT },
        maxFee: 10n * UNIT,
        key: null,
        nonce: 0,
        paused: false,
        dayIndex: 0,
        weekIndex: 0,
        day: 0n,
        week: 0n,
        serverDay: 0n,
        serverWeek: 0n,
      },
      escrow: {
        settler: "settler",
        arbitrator: "arbitrator",
        feeRecipient: "feeRecipient",
        commission: 1n * UNIT,
        coolOffChecked: 120,
        coolOffUnchecked: 300,
        tasks: {},
      },
    };
  }

  // ---------------------------------------------------------------- transactions

  function restore(world, saved) {
    Object.keys(world).forEach(function (k) { delete world[k]; });
    Object.assign(world, saved);
  }

  /** Runs `body` as one transaction: all of it happens, or none of it does. */
  function tx(world, call, body) {
    var before = structuredClone(world);
    var cx = { events: [], checks: [] };
    var receipt = { from: call.from, to: call.to, fn: call.fn, args: call.args || {}, at: world.now };
    try {
      body(cx);
      receipt.ok = true;
      receipt.events = cx.events;
      receipt.checks = cx.checks;
    } catch (e) {
      if (!e || !e.revert) throw e;
      restore(world, before);
      receipt.ok = false;
      receipt.events = [];
      receipt.checks = cx.checks;
      receipt.error = { name: e.errorName, args: e.args };
    }
    return receipt;
  }

  function pass(cx, id, data) { cx.checks.push({ id: id, ok: true, data: data || {} }); }
  function fail(cx, id, name, args, data) {
    cx.checks.push({ id: id, ok: false, data: data || {} });
    throw new Revert(name, args);
  }
  function emit(cx, contract, name, args) { cx.events.push({ contract: contract, name: name, args: args }); }

  function move(world, from, to, amount) {
    if (world.usdc[from] === undefined) world.usdc[from] = 0n;
    if (world.usdc[to] === undefined) world.usdc[to] = 0n;
    if (world.usdc[from] < amount) throw new Revert("ERC20InsufficientBalance", [from, world.usdc[from], amount]);
    world.usdc[from] -= amount;
    world.usdc[to] += amount;
  }

  // ---------------------------------------------------------------- the vault

  /** What the phone signs: the vault, the chain, the vault's counter, and every field of the request. */
  function approvalDigest(world, t) {
    return [
      "vault@" + world.rail, RAILS[world.rail].chainId, world.vault.nonce, 1, t.taskId,
      t.helperName, t.helper, t.amount, t.fee, t.deadline, t.maxIn,
    ].join("|");
  }

  /** HeldVaultBase.fundTask. `approval` is null (the server acts alone) or { key, digest }. */
  function fundTask(world, from, t, approval) {
    return tx(world, { from: from, to: "vault", fn: "fundTask", args: { request: t, approved: Boolean(approval) } }, function (cx) {
      var v = world.vault;
      if (from !== v.controller) fail(cx, "controller", "NotController");
      pass(cx, "controller");
      if (v.paused) fail(cx, "paused", "IsPaused");
      pass(cx, "paused");

      var tier = checkApproval(world, cx, t, approval);
      var x = t.amount + t.fee;
      checkAndCountCaps(world, cx, x, t.fee, tier);

      var helper = helperAddress(world, cx, t);
      var bought = coverShortfall(world, cx, x, t.maxIn);
      openInEscrow(world, cx, t, helper, x);

      emit(cx, "vault", "TaskFunded", {
        taskId: t.taskId, helper: helper, amount: t.amount, fee: t.fee, tier: tier,
        shortfall: bought.shortfall, spentIn: bought.spentIn,
      });
    });
  }

  function checkApproval(world, cx, t, approval) {
    var v = world.vault;
    if (!approval) {
      pass(cx, "approval", { tier: 2 });
      return 2;
    }
    var good = v.key !== null && approval.key === v.key && approval.digest === approvalDigest(world, t);
    if (!good) fail(cx, "approval", "BadApproval", [], { tier: 1, nonce: v.nonce });
    v.nonce += 1;
    pass(cx, "approval", { tier: 1 });
    return 1;
  }

  function checkAndCountCaps(world, cx, x, fee, tier) {
    var v = world.vault;
    if (fee > v.maxFee) fail(cx, "fee", "FeeTooHigh", [], { fee: fee, max: v.maxFee });
    pass(cx, "fee");

    var dayIdx = Math.floor(world.now / DAY);
    var weekIdx = Math.floor(world.now / WEEK);
    if (v.dayIndex !== dayIdx) { v.dayIndex = dayIdx; v.day = 0n; v.serverDay = 0n; }
    if (v.weekIndex !== weekIdx) { v.weekIndex = weekIdx; v.week = 0n; v.serverWeek = 0n; }

    if (tier === 2) {
      if (x > v.server.perTask) fail(cx, "perTask", "OverCap", [1], { tier: 2, x: x, cap: v.server.perTask });
      pass(cx, "perTask");
      if (v.serverDay + x > v.server.perDay) fail(cx, "serverDay", "OverCap", [2], { tier: 2, x: x, used: v.serverDay, cap: v.server.perDay });
      pass(cx, "serverDay");
      if (v.serverWeek + x > v.server.perWeek) fail(cx, "serverWeek", "OverCap", [3], { tier: 2, x: x, used: v.serverWeek, cap: v.server.perWeek });
      pass(cx, "serverWeek");
      v.serverDay += x;
      v.serverWeek += x;
    } else {
      if (x > v.phone.perTask) fail(cx, "perTask", "OverCap", [1], { tier: 1, x: x, cap: v.phone.perTask });
      pass(cx, "perTask");
    }
    if (v.day + x > v.phone.perDay) fail(cx, "day", "OverCap", [2], { tier: 1, x: x, used: v.day, cap: v.phone.perDay });
    pass(cx, "day");
    if (v.week + x > v.phone.perWeek) fail(cx, "week", "OverCap", [3], { tier: 1, x: x, used: v.week, cap: v.phone.perWeek });
    pass(cx, "week");
    v.day += x;
    v.week += x;
  }

  /** The hook. On Sepolia the vault resolves the name itself; on Hedera it takes the address given. */
  function helperAddress(world, cx, t) {
    if (RAILS[world.rail].resolvesNames) {
      var resolved = world.names[t.helperName] || null;
      if (resolved === null || resolved !== t.helper) fail(cx, "helper", "HelperMismatch", [], { resolved: resolved, given: t.helper });
      pass(cx, "helper", { resolved: resolved });
      return resolved;
    }
    if (!t.helper) fail(cx, "helper", "HelperMismatch", [], { given: t.helper });
    pass(cx, "helper", { given: t.helper });
    return t.helper;
  }

  /** What exactly `units` of USDC cost at the pool's price right now, rounded up. */
  function quote(world, units) {
    var R = RAILS[world.rail];
    var num = units * R.priceNum * BigInt(world.priceBps);
    var den = R.priceDen * 10000n;
    return (num + den - 1n) / den;
  }

  function coverShortfall(world, cx, x, maxIn) {
    var have = world.usdc.vault;
    if (have >= x) {
      pass(cx, "swap", { shortfall: 0n, spentIn: 0n });
      return { shortfall: 0n, spentIn: 0n };
    }
    var shortfall = x - have;
    var cost = quote(world, shortfall);
    var held = world.native.vault;
    var data = { shortfall: shortfall, cost: cost, maxIn: maxIn, held: held };
    if (world.rail === "sepolia") {
      // exactOutputSingle reverts if it needs more than amountInMaximum, or cannot pull the WETH.
      // The vault turns that into PriceAboveLimit only when it holds at least the ceiling.
      if (cost > maxIn) {
        if (held >= maxIn) fail(cx, "swap", "PriceAboveLimit", [], data);
        fail(cx, "swap", "Error", ["Too much requested"], data);
      }
      if (held < cost) fail(cx, "swap", "Error", ["STF"], data);
    } else {
      if (cost > maxIn) fail(cx, "swap", "PriceAboveLimit", [], data);
      var value = maxIn < held ? maxIn : held;
      if (value < cost) fail(cx, "swap", "NotEnoughHbar", [held, cost], data);
    }
    world.native.vault -= cost;
    world.usdc.vault += shortfall;
    pass(cx, "swap", { shortfall: shortfall, spentIn: cost });
    return { shortfall: shortfall, spentIn: cost };
  }

  function blankTask() {
    return { payer: null, helper: null, helperName: null, amount: 0n, fee: 0n, deadline: 0, settleableAt: 0, state: "None", objections: 0, proofHash: null };
  }

  /** HeldEscrow.open, called by the vault. */
  function openInEscrow(world, cx, t, helper, x) {
    var e = world.escrow;
    if (e.tasks[t.taskId]) fail(cx, "open", "TaskExists");
    if (!helper) fail(cx, "open", "ZeroHelper");
    if (t.fee < e.commission) fail(cx, "open", "FeeBelowCommission");
    var task = blankTask();
    task.payer = "vault";
    task.helper = helper;
    task.helperName = t.helperName;
    task.amount = t.amount;
    task.fee = t.fee;
    task.deadline = t.deadline;
    task.state = "Funded";
    e.tasks[t.taskId] = task;
    move(world, "vault", "escrow", x);
    pass(cx, "open");
    emit(cx, "escrow", "TaskOpened", { taskId: t.taskId, payer: "vault", helper: helper, helperName: t.helperName, amount: t.amount, fee: t.fee, deadline: t.deadline });
  }

  function onlyOwner(world, from) {
    if (from !== world.vault.owner) throw new Revert("NotOwner");
  }

  function setApprovalKey(world, from, key) {
    return tx(world, { from: from, to: "vault", fn: "setApprovalKey", args: { key: key } }, function (cx) {
      onlyOwner(world, from);
      world.vault.key = key;
      emit(cx, "vault", "ApprovalKeySet", { key: key });
    });
  }

  function setPaused(world, from, paused) {
    return tx(world, { from: from, to: "vault", fn: "setPaused", args: { paused: paused } }, function (cx) {
      onlyOwner(world, from);
      world.vault.paused = paused;
      emit(cx, "vault", "PausedSet", { paused: paused });
    });
  }

  /** The owner objects through the vault, which is the task's payer. */
  function objectTo(world, from, taskId) {
    return tx(world, { from: from, to: "vault", fn: "objectTo", args: { taskId: taskId } }, function (cx) {
      onlyOwner(world, from);
      objectAs(world, cx, "vault", taskId);
    });
  }

  function withdraw(world, from, to, amount) {
    return tx(world, { from: from, to: "vault", fn: "withdraw", args: { token: "USDC", to: to, amount: amount } }, function (cx) {
      onlyOwner(world, from);
      move(world, "vault", to, amount);
      emit(cx, "vault", "Withdrawn", { token: "USDC", to: to, amount: amount });
    });
  }

  /** IHeldVault.spent: the counters, or zero once their day or week has passed. */
  function spent(world) {
    var v = world.vault;
    var sameDay = v.dayIndex === Math.floor(world.now / DAY);
    var sameWeek = v.weekIndex === Math.floor(world.now / WEEK);
    return {
      day: sameDay ? v.day : 0n,
      week: sameWeek ? v.week : 0n,
      serverDay: sameDay ? v.serverDay : 0n,
      serverWeek: sameWeek ? v.serverWeek : 0n,
    };
  }

  // ---------------------------------------------------------------- the escrow

  function taskOf(world, taskId) {
    return world.escrow.tasks[taskId] || blankTask();
  }

  function firstFreeze(t) {
    return t.state === "Frozen" && t.objections === 1;
  }

  function reportDone(world, from, taskId, proofHash) {
    return tx(world, { from: from, to: "escrow", fn: "reportDone", args: { taskId: taskId } }, function (cx) {
      var t = taskOf(world, taskId);
      if (from !== t.helper) throw new Revert("NotHelper");
      if (t.state !== "Funded") throw new Revert("WrongState", [t.state]);
      t.state = "Reported";
      t.proofHash = proofHash || "0xproof";
      emit(cx, "escrow", "DoneReported", { taskId: taskId, proofHash: t.proofHash });
    });
  }

  function proposeRelease(world, from, taskId, checkedIndependently) {
    return tx(world, { from: from, to: "escrow", fn: "proposeRelease", args: { taskId: taskId, checkedIndependently: checkedIndependently } }, function (cx) {
      var e = world.escrow;
      if (from !== e.settler) throw new Revert("NotSettler");
      var t = taskOf(world, taskId);
      if (!(t.state === "Funded" || t.state === "Reported" || firstFreeze(t))) throw new Revert("WrongState", [t.state]);
      var at = world.now + (checkedIndependently ? e.coolOffChecked : e.coolOffUnchecked);
      t.state = "ReleaseProposed";
      t.settleableAt = at;
      emit(cx, "escrow", "ReleaseProposed", { taskId: taskId, checkedIndependently: checkedIndependently, settleableAt: at });
    });
  }

  function proposeRefund(world, from, taskId) {
    return tx(world, { from: from, to: "escrow", fn: "proposeRefund", args: { taskId: taskId } }, function (cx) {
      var e = world.escrow;
      if (from !== e.settler) throw new Revert("NotSettler");
      var t = taskOf(world, taskId);
      if (!(t.state === "Funded" || firstFreeze(t))) throw new Revert("WrongState", [t.state]);
      var at = world.now + e.coolOffChecked;
      t.state = "RefundProposed";
      t.settleableAt = at;
      emit(cx, "escrow", "RefundProposed", { taskId: taskId, settleableAt: at });
    });
  }

  function objectAs(world, cx, sender, taskId) {
    var t = taskOf(world, taskId);
    if (sender !== t.payer && sender !== t.helper) throw new Revert("NotParty");
    if (t.state !== "ReleaseProposed" && t.state !== "RefundProposed") throw new Revert("WrongState", [t.state]);
    if (world.now >= t.settleableAt) throw new Revert("CoolOffOver");
    t.state = "Frozen";
    t.settleableAt = 0;
    t.objections += 1;
    emit(cx, "escrow", "Objected", { taskId: taskId, by: sender, objections: t.objections });
  }

  /** HeldEscrow.object, sent directly. The helper objects this way; the user goes through objectTo. */
  function object(world, from, taskId) {
    return tx(world, { from: from, to: "escrow", fn: "object", args: { taskId: taskId } }, function (cx) {
      objectAs(world, cx, from, taskId);
    });
  }

  function resolve(world, from, taskId, toHelper) {
    return tx(world, { from: from, to: "escrow", fn: "resolve", args: { taskId: taskId, toHelper: toHelper } }, function (cx) {
      if (from !== world.escrow.arbitrator) throw new Revert("NotArbitrator");
      var t = taskOf(world, taskId);
      if (t.state !== "Frozen" || t.objections < 2) throw new Revert("WrongState", [t.state]);
      emit(cx, "escrow", "Resolved", { taskId: taskId, toHelper: toHelper });
      pay(world, cx, taskId, t, toHelper);
    });
  }

  function settle(world, from, taskId) {
    return tx(world, { from: from, to: "escrow", fn: "settle", args: { taskId: taskId } }, function (cx) {
      var t = taskOf(world, taskId);
      if (t.state !== "ReleaseProposed" && t.state !== "RefundProposed") throw new Revert("WrongState", [t.state]);
      if (world.now < t.settleableAt) throw new Revert("TooEarly", [t.settleableAt]);
      pay(world, cx, taskId, t, t.state === "ReleaseProposed");
    });
  }

  function pay(world, cx, taskId, t, toHelper) {
    t.state = "Settled";
    t.settleableAt = 0;
    var total = t.amount + t.fee;
    if (toHelper) {
      var c = world.escrow.commission;
      move(world, "escrow", t.helper, total - c);
      if (c > 0n) move(world, "escrow", world.escrow.feeRecipient, c);
      emit(cx, "escrow", "Settled", { taskId: taskId, toHelper: true, toHelperAmount: total - c, commissionPaid: c, refunded: 0n });
    } else {
      move(world, "escrow", t.payer, total);
      emit(cx, "escrow", "Settled", { taskId: taskId, toHelper: false, toHelperAmount: 0n, commissionPaid: 0n, refunded: total });
    }
  }

  // ---------------------------------------------------------------- off-chain: the server and the phone

  function newTaskId(world) {
    world.taskCounter += 1;
    var n = Math.imul(world.taskCounter, 2654435761) >>> 0;
    return "0x" + n.toString(16).padStart(8, "0");
  }

  /** The request HELD's server builds: it resolves the name, and sets the ceiling 2% above a fresh quote. */
  function makeRequest(world, bill) {
    var helper = HELPERS[bill.helper];
    var fee = bill.fee === undefined ? helper.fee : bill.fee;
    var x = bill.amount + fee;
    var shortfall = world.usdc.vault >= x ? 0n : x - world.usdc.vault;
    return {
      taskId: bill.taskId || newTaskId(world),
      helperName: helper.name,
      helper: world.names[helper.name] || null,
      amount: bill.amount,
      fee: fee,
      deadline: world.now + (bill.deadlineIn || 20 * 3600),
      maxIn: shortfall > 0n ? (quote(world, shortfall) * 102n) / 100n + 1n : 0n,
    };
  }

  /** The phone signs with its own key over the vault's digest of this request. */
  function sign(world, t) {
    return { key: world.phone.key, digest: approvalDigest(world, t) };
  }

  function advance(world, seconds) {
    world.now += seconds;
  }

  root.HeldModel = {
    UNIT: UNIT, DAY: DAY, WEEK: WEEK, START: START, STATES: STATES, RAILS: RAILS, HELPERS: HELPERS,
    createWorld: createWorld,
    fundTask: fundTask, setApprovalKey: setApprovalKey, setPaused: setPaused, objectTo: objectTo, withdraw: withdraw,
    spent: spent, approvalDigest: approvalDigest, quote: quote,
    reportDone: reportDone, proposeRelease: proposeRelease, proposeRefund: proposeRefund, object: object,
    resolve: resolve, settle: settle, taskOf: taskOf,
    makeRequest: makeRequest, sign: sign, advance: advance, newTaskId: newTaskId,
  };
  if (typeof module === "object" && module && module.exports) module.exports = root.HeldModel;
})(typeof globalThis !== "undefined" ? globalThis : this);

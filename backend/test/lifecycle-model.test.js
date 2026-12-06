// Tests for the browser model behind /lifecycle/. They mirror contracts/test/HeldEscrow.t.sol and the
// vault tests, so the page refuses what the contracts refuse, in the same order, with the same names.

import { describe, it, expect } from "vitest";
import "../public/lifecycle/model.js";

const M = globalThis.HeldModel;
const U = M.UNIT;
const usd = (n) => BigInt(Math.round(n * 100)) * (U / 100n);

function setup(rail = "sepolia") {
  const w = M.createWorld(rail);
  w.phone.key = "phone-1";
  expect(M.setApprovalKey(w, "owner", "phone-1").ok).toBe(true);
  return w;
}

function fund(w, { amount = 64.2, helper = w.rail === "hedera" ? "jo" : "mira", signed = true, from = "controller", fee } = {}) {
  const t = M.makeRequest(w, { amount: usd(amount), helper, fee });
  const r = M.fundTask(w, from, t, signed ? M.sign(w, t) : null);
  return { t, r, id: t.taskId };
}

function funded(rail) {
  const w = setup(rail);
  const { id, r } = fund(w);
  expect(r.ok).toBe(true);
  return { w, id, helper: rail === "hedera" ? "jo" : "mira" };
}

function total(w) {
  return Object.values(w.usdc).reduce((a, b) => a + b, 0n);
}

const refused = (r, name, args) => {
  expect(r.ok).toBe(false);
  expect(r.error.name).toBe(name);
  if (args) expect(r.error.args).toEqual(args);
};

describe("the vault: fundTask", () => {
  it("funds with the phone's approval, buys exactly the shortfall and opens the escrow", () => {
    const w = setup();
    const weth = w.native.vault;
    const { r, id } = fund(w);
    expect(r.ok).toBe(true);
    expect(r.checks.map((c) => c.id)).toEqual(["controller", "paused", "approval", "fee", "perTask", "day", "week", "helper", "swap", "open"]);
    expect(w.usdc.vault).toBe(0n);
    expect(w.usdc.escrow).toBe(usd(70.2));
    expect(w.vault.nonce).toBe(1);
    const fundedEvent = r.events.find((e) => e.name === "TaskFunded");
    expect(fundedEvent.args.tier).toBe(1);
    expect(fundedEvent.args.shortfall).toBe(usd(30.2));
    expect(weth - w.native.vault).toBe(fundedEvent.args.spentIn);
    // 30.20 USDC at 46,700 a WETH is a little under 0.000647 WETH, as on Sepolia.
    expect(fundedEvent.args.spentIn).toBe(646680942184155n);
    expect(M.taskOf(w, id).state).toBe("Funded");
    expect(M.taskOf(w, id).payer).toBe("vault");
    expect(M.spent(w)).toEqual({ day: usd(70.2), week: usd(70.2), serverDay: 0n, serverWeek: 0n });
  });

  it("lets the server act alone inside the smaller limits, without touching the counter", () => {
    const w = setup("hedera");
    const { r } = fund(w, { amount: 30, signed: false });
    expect(r.ok).toBe(true);
    expect(r.checks.map((c) => c.id)).toEqual(["controller", "paused", "approval", "fee", "perTask", "serverDay", "serverWeek", "day", "week", "helper", "swap", "open"]);
    expect(r.events.find((e) => e.name === "TaskFunded").args.tier).toBe(2);
    expect(w.vault.nonce).toBe(0);
    expect(M.spent(w)).toEqual({ day: usd(34), week: usd(34), serverDay: usd(34), serverWeek: usd(34) });
  });

  it("refuses any sender but the controller, and a paused vault", () => {
    const w = setup();
    refused(fund(w, { from: "stranger" }).r, "NotController");
    refused(fund(w, { from: "owner" }).r, "NotController");
    expect(M.setPaused(w, "owner", true).ok).toBe(true);
    refused(fund(w).r, "IsPaused");
    expect(M.setPaused(w, "owner", false).ok).toBe(true);
    expect(fund(w).r.ok).toBe(true);
  });

  it("refuses an approval over different values, from another key, used twice, or with no key set", () => {
    const w = setup();
    const t = M.makeRequest(w, { amount: usd(30), helper: "mira" });
    const approval = M.sign(w, t);

    refused(M.fundTask(w, "controller", { ...t, amount: usd(50) }, approval), "BadApproval");
    refused(M.fundTask(w, "controller", { ...t, fee: usd(7) }, approval), "BadApproval");
    refused(M.fundTask(w, "controller", { ...t, helper: "stranger" }, approval), "BadApproval");
    refused(M.fundTask(w, "controller", { ...t, maxIn: t.maxIn + 1n }, approval), "BadApproval");
    refused(M.fundTask(w, "controller", t, { key: "another-phone", digest: approval.digest }), "BadApproval");

    expect(M.fundTask(w, "controller", t, approval).ok).toBe(true);
    // The same approval again, for a new task: the counter has moved on.
    const t2 = M.makeRequest(w, { amount: usd(30), helper: "mira" });
    refused(M.fundTask(w, "controller", t2, approval), "BadApproval");
    refused(M.fundTask(w, "controller", t2, { key: "phone-1", digest: approval.digest }), "BadApproval");

    const fresh = M.createWorld("sepolia");
    fresh.phone.key = "phone-1";
    const t3 = M.makeRequest(fresh, { amount: usd(30), helper: "mira" });
    refused(M.fundTask(fresh, "controller", t3, M.sign(fresh, t3)), "BadApproval");
  });

  it("leaves everything as it was when a transaction is refused", () => {
    const w = setup();
    fund(w, { amount: 30 });
    const before = structuredClone(w);
    const t = M.makeRequest(w, { amount: usd(30), helper: "mira" });
    const counter = w.taskCounter;
    refused(M.fundTask(w, "controller", { ...t, helper: "stranger" }, M.sign(w, { ...t, helper: "stranger" })), "HelperMismatch");
    before.taskCounter = counter; // the id was made off-chain
    expect(w).toEqual(before);
    expect(w.vault.nonce).toBe(1); // the approval was good, and its counter went back with the rest
  });

  it("refuses a fee above the fee limit before it looks at the amount", () => {
    const w = setup();
    const { r } = fund(w, { amount: 500, fee: usd(12) });
    refused(r, "FeeTooHigh");
    expect(r.checks.at(-1)).toMatchObject({ id: "fee", ok: false });
  });

  it("holds the server alone to its own limit per task, per day and per week", () => {
    const w = setup("hedera");
    refused(fund(w, { amount: 58, signed: false }).r, "OverCap", [1]);
    expect(fund(w, { amount: 30, signed: false }).r.ok).toBe(true);
    expect(fund(w, { amount: 30, signed: false }).r.ok).toBe(true);
    refused(fund(w, { amount: 30, signed: false }).r, "OverCap", [2]);
    // The next day the day's count is new. The week's is not.
    M.advance(w, M.DAY);
    refused(fund(w, { amount: 30, signed: false }).r, "OverCap", [3]);
    // The phone can still approve it.
    expect(fund(w, { amount: 30 }).r.ok).toBe(true);
  });

  it("counts what the server sent alone against the limits for everything", () => {
    const w = setup("hedera");
    w.native.vault = 1000n * 10n ** 8n;
    expect(fund(w, { amount: 30, signed: false }).r.ok).toBe(true); // 34
    expect(fund(w, { amount: 140 }).r.ok).toBe(true); // 144, total 178
    refused(fund(w, { amount: 147 }).r, "OverCap", [1]); // 151, and 150 is the limit for one task
    refused(fund(w, { amount: 70 }).r, "OverCap", [2]); // 74 would make 252
    expect(fund(w, { amount: 68 }).r.ok).toBe(true); // 72, total 250 exactly
    refused(fund(w, { amount: 1 }).r, "OverCap", [2]);
  });

  it("starts the day's count again at 00:00 UTC and the week's on Thursday", () => {
    const w = setup();
    expect(new Date(w.now * 1000).toISOString()).toBe("2026-12-06T09:00:00.000Z");
    fund(w);
    M.advance(w, 15 * 3600 - 1);
    expect(M.spent(w).day).toBe(usd(70.2));
    M.advance(w, 1);
    expect(M.spent(w).day).toBe(0n);
    expect(M.spent(w).week).toBe(usd(70.2));
    M.advance(w, 3 * M.DAY - 1); // Wednesday 23:59:59
    expect(M.spent(w).week).toBe(usd(70.2));
    M.advance(w, 1);
    expect(new Date(w.now * 1000).getUTCDay()).toBe(4);
    expect(M.spent(w).week).toBe(0n);
  });

  it("on Sepolia resolves the name itself, and refuses an address the name does not give", () => {
    const w = setup();
    const t = { ...M.makeRequest(w, { amount: usd(30), helper: "mira" }), helper: "stranger" };
    refused(M.fundTask(w, "controller", t, M.sign(w, t)), "HelperMismatch");
    refused(M.fundTask(w, "controller", t, null), "HelperMismatch");
    const unknown = { ...M.makeRequest(w, { amount: usd(30), helper: "mira" }), helperName: "nobody.heldapp.eth" };
    refused(M.fundTask(w, "controller", unknown, null), "HelperMismatch");
  });

  it("on Hedera takes the address it is given, and refuses only an empty one", () => {
    const w = setup("hedera");
    const t = { ...M.makeRequest(w, { amount: usd(30), helper: "jo" }), helper: "stranger" };
    const r = M.fundTask(w, "controller", t, null);
    expect(r.ok).toBe(true);
    expect(M.taskOf(w, t.taskId).helper).toBe("stranger");
    const none = { ...M.makeRequest(w, { amount: usd(10), helper: "jo" }), helper: null };
    refused(M.fundTask(w, "controller", none, null), "HelperMismatch");
  });

  it("refuses to buy the shortfall above the ceiling the request carries", () => {
    for (const rail of ["sepolia", "hedera"]) {
      const w = setup(rail);
      const t = M.makeRequest(w, { amount: usd(30), helper: M.RAILS[rail].helpers[0] });
      if (rail === "sepolia") w.usdc.vault = 0n;
      const t2 = rail === "sepolia" ? M.makeRequest(w, { amount: usd(30), helper: "mira" }) : t;
      w.priceBps = 10500;
      const r = M.fundTask(w, "controller", t2, M.sign(w, t2));
      refused(r, "PriceAboveLimit");
      expect(r.checks.at(-1)).toMatchObject({ id: "swap", ok: false });
      // Two percent of room is enough for a one percent move.
      w.priceBps = 10100;
      expect(M.fundTask(w, "controller", t2, M.sign(w, t2)).ok).toBe(true);
    }
  });

  it("passes the pool's own refusal on when the vault cannot pay for the swap", () => {
    const s = setup();
    s.native.vault = 1000n;
    const a = fund(s);
    refused(a.r, "Error", ["STF"]);

    const h = setup("hedera");
    h.native.vault = 5n * 10n ** 8n;
    const b = fund(h, { amount: 58 });
    refused(b.r, "NotEnoughHbar");
    expect(b.r.error.args[0]).toBe(5n * 10n ** 8n);
  });

  it("does not swap when the vault already holds enough", () => {
    const w = setup();
    const weth = w.native.vault;
    const { r, t } = fund(w, { amount: 30 });
    expect(r.ok).toBe(true);
    expect(t.maxIn).toBe(0n);
    expect(w.native.vault).toBe(weth);
    expect(w.usdc.vault).toBe(usd(4));
  });

  it("is undone as a whole when the escrow refuses the task", () => {
    const w = setup();
    const first = fund(w, { amount: 10 });
    const again = M.makeRequest(w, { amount: usd(10), helper: "mira", taskId: first.id });
    const r = M.fundTask(w, "controller", again, null);
    refused(r, "TaskExists");
    expect(M.spent(w).day).toBe(usd(16));
    expect(M.spent(w).serverDay).toBe(0n);

    const low = fund(w, { amount: 10, fee: usd(0.5), signed: false });
    refused(low.r, "FeeBelowCommission");
  });

  it("keeps the owner's functions for the owner", () => {
    const w = setup();
    refused(M.setApprovalKey(w, "controller", "x"), "NotOwner");
    refused(M.setPaused(w, "controller", true), "NotOwner");
    refused(M.withdraw(w, "controller", "controller", usd(10)), "NotOwner");
    refused(M.objectTo(w, "stranger", "0x1"), "NotOwner");
    expect(M.withdraw(w, "owner", "owner", usd(10)).ok).toBe(true);
    expect(w.usdc.owner).toBe(usd(10));
    expect(w.usdc.vault).toBe(usd(30));
  });
});

describe("the escrow", () => {
  it("test_reportDone", () => {
    const { w, id, helper } = funded("sepolia");
    refused(M.reportDone(w, "stranger", id), "NotHelper");
    refused(M.reportDone(w, "sam", id), "NotHelper");
    const r = M.reportDone(w, helper, id, "0xabc");
    expect(r.ok).toBe(true);
    expect(M.taskOf(w, id)).toMatchObject({ state: "Reported", proofHash: "0xabc" });
    refused(M.reportDone(w, helper, id), "WrongState", ["Reported"]);
  });

  it("test_release_fromReported_checked", () => {
    const { w, id, helper } = funded("sepolia");
    M.reportDone(w, helper, id);
    const r = M.proposeRelease(w, "settler", id, true);
    expect(r.ok).toBe(true);
    expect(M.taskOf(w, id).settleableAt).toBe(w.now + 120);
    refused(M.settle(w, "stranger", id), "TooEarly", [w.now + 120]);
    M.advance(w, 119);
    refused(M.settle(w, "stranger", id), "TooEarly");
    M.advance(w, 1);
    const before = total(w);
    const s = M.settle(w, "stranger", id);
    expect(s.ok).toBe(true);
    expect(s.events[0].args).toMatchObject({ toHelper: true, toHelperAmount: usd(69.2), commissionPaid: usd(1), refunded: 0n });
    expect(w.usdc.mira).toBe(usd(69.2));
    expect(w.usdc.feeRecipient).toBe(usd(1));
    expect(w.usdc.escrow).toBe(0n);
    expect(total(w)).toBe(before);
    expect(M.taskOf(w, id).state).toBe("Settled");
    refused(M.settle(w, "stranger", id), "WrongState", ["Settled"]);
  });

  it("test_release_fromFunded_unchecked_usesLongCoolOff", () => {
    const { w, id } = funded("hedera");
    expect(M.proposeRelease(w, "settler", id, false).ok).toBe(true);
    expect(M.taskOf(w, id).settleableAt).toBe(w.now + 300);
    M.advance(w, 299);
    refused(M.settle(w, "controller", id), "TooEarly");
    M.advance(w, 1);
    expect(M.settle(w, "controller", id).ok).toBe(true);
    expect(w.usdc.jo).toBe(usd(67.2));
  });

  it("test_refund", () => {
    const { w, id } = funded("sepolia");
    expect(M.proposeRefund(w, "settler", id).ok).toBe(true);
    expect(M.taskOf(w, id)).toMatchObject({ state: "RefundProposed", settleableAt: w.now + 120 });
    M.advance(w, 120);
    const s = M.settle(w, "mira", id);
    expect(s.events[0].args).toMatchObject({ toHelper: false, toHelperAmount: 0n, commissionPaid: 0n, refunded: usd(70.2) });
    expect(w.usdc.vault).toBe(usd(70.2));
    expect(w.usdc.feeRecipient).toBe(0n);
    expect(w.usdc.mira).toBe(0n);
  });

  it("test_refund_notFromReported", () => {
    const { w, id, helper } = funded("sepolia");
    M.reportDone(w, helper, id);
    refused(M.proposeRefund(w, "settler", id), "WrongState", ["Reported"]);
  });

  it("test_firstObjection_settlerProposesAgainWithFreshCoolOff", () => {
    const { w, id } = funded("sepolia");
    M.proposeRelease(w, "settler", id, true);
    M.advance(w, 60);
    const o = M.objectTo(w, "owner", id);
    expect(o.ok).toBe(true);
    expect(o.events[0]).toMatchObject({ name: "Objected", args: { by: "vault", objections: 1 } });
    expect(M.taskOf(w, id)).toMatchObject({ state: "Frozen", settleableAt: 0, objections: 1 });
    refused(M.settle(w, "stranger", id), "WrongState", ["Frozen"]);
    refused(M.resolve(w, "arbitrator", id, true), "WrongState", ["Frozen"]);

    expect(M.proposeRefund(w, "settler", id).ok).toBe(true);
    expect(M.taskOf(w, id).settleableAt).toBe(w.now + 120);
    M.advance(w, 120);
    expect(M.settle(w, "stranger", id).ok).toBe(true);
    expect(w.usdc.vault).toBe(usd(70.2));
  });

  it("test_firstObjection_thenReleaseAgain", () => {
    const { w, id, helper } = funded("sepolia");
    M.proposeRefund(w, "settler", id);
    expect(M.object(w, helper, id).ok).toBe(true);
    expect(M.proposeRelease(w, "settler", id, false).ok).toBe(true);
    expect(M.taskOf(w, id).settleableAt).toBe(w.now + 300);
    M.advance(w, 300);
    expect(M.settle(w, "stranger", id).ok).toBe(true);
    expect(w.usdc.mira).toBe(usd(69.2));
  });

  function twiceFrozen() {
    const { w, id, helper } = funded("sepolia");
    M.proposeRelease(w, "settler", id, true);
    M.objectTo(w, "owner", id);
    M.proposeRefund(w, "settler", id);
    expect(M.object(w, helper, id).ok).toBe(true);
    expect(M.taskOf(w, id)).toMatchObject({ state: "Frozen", objections: 2 });
    return { w, id };
  }

  it("test_secondObjection_onlyArbitrator_toHelper", () => {
    const { w, id } = twiceFrozen();
    refused(M.proposeRelease(w, "settler", id, true), "WrongState", ["Frozen"]);
    refused(M.proposeRefund(w, "settler", id), "WrongState", ["Frozen"]);
    refused(M.resolve(w, "settler", id, true), "NotArbitrator");
    refused(M.resolve(w, "owner", id, false), "NotArbitrator");
    const r = M.resolve(w, "arbitrator", id, true);
    expect(r.ok).toBe(true);
    expect(r.events.map((e) => e.name)).toEqual(["Resolved", "Settled"]);
    expect(w.usdc.mira).toBe(usd(69.2));
    expect(w.usdc.feeRecipient).toBe(usd(1));
  });

  it("test_secondObjection_arbitratorRefunds", () => {
    const { w, id } = twiceFrozen();
    expect(M.resolve(w, "arbitrator", id, false).ok).toBe(true);
    expect(w.usdc.vault).toBe(usd(70.2));
    expect(w.usdc.mira).toBe(0n);
    refused(M.resolve(w, "arbitrator", id, false), "WrongState", ["Settled"]);
  });

  it("test_resolve_onlyAfterTwoObjections", () => {
    const { w, id } = funded("sepolia");
    refused(M.resolve(w, "arbitrator", id, true), "WrongState", ["Funded"]);
    M.proposeRelease(w, "settler", id, true);
    refused(M.resolve(w, "arbitrator", id, true), "WrongState", ["ReleaseProposed"]);
  });

  it("test_object_rules", () => {
    const { w, id, helper } = funded("sepolia");
    refused(M.object(w, helper, id), "WrongState", ["Funded"]);
    M.proposeRelease(w, "settler", id, true);
    refused(M.object(w, "stranger", id), "NotParty");
    refused(M.object(w, "owner", id), "NotParty"); // the owner objects through the vault
    refused(M.object(w, "settler", id), "NotParty");
    M.advance(w, 120);
    refused(M.object(w, helper, id), "CoolOffOver");
    refused(M.objectTo(w, "owner", id), "CoolOffOver");
  });

  it("test_wrongCallers", () => {
    const { w, id } = funded("sepolia");
    refused(M.proposeRelease(w, "controller", id, true), "NotSettler");
    refused(M.proposeRefund(w, "mira", id), "NotSettler");
    refused(M.resolve(w, "stranger", id, true), "NotArbitrator");
  });

  it("test_proposeWhileProposed_reverts", () => {
    const { w, id } = funded("sepolia");
    M.proposeRelease(w, "settler", id, true);
    refused(M.proposeRelease(w, "settler", id, true), "WrongState", ["ReleaseProposed"]);
    refused(M.proposeRefund(w, "settler", id), "WrongState", ["ReleaseProposed"]);
  });

  it("test_unknownTask", () => {
    const w = setup();
    refused(M.reportDone(w, "mira", "0xnope"), "NotHelper");
    refused(M.proposeRelease(w, "settler", "0xnope", true), "WrongState", ["None"]);
    refused(M.proposeRefund(w, "settler", "0xnope"), "WrongState", ["None"]);
    refused(M.object(w, "mira", "0xnope"), "NotParty");
    refused(M.settle(w, "mira", "0xnope"), "WrongState", ["None"]);
    refused(M.resolve(w, "arbitrator", "0xnope", true), "WrongState", ["None"]);
  });
});

describe("the whole story", () => {
  it("never makes or loses USDC except through the swap", () => {
    const w = setup("hedera");
    const start = total(w);
    const a = fund(w, { amount: 30, signed: false });
    const bought = a.r.events.find((e) => e.name === "TaskFunded").args.shortfall;
    expect(total(w)).toBe(start + bought);
    M.reportDone(w, "jo", a.id);
    M.proposeRelease(w, "settler", a.id, false);
    M.advance(w, 300);
    M.settle(w, "stranger", a.id);
    expect(total(w)).toBe(start + bought);
    expect(w.usdc.escrow).toBe(0n);
  });

  it("allows two full runs of the story on the Hedera vault, as on the test network", () => {
    const w = setup("hedera");
    w.native.vault = 200n * 10n ** 8n;
    for (let run = 0; run < 2; run += 1) {
      expect(fund(w, { amount: 30, signed: false }).r.ok).toBe(true);
      refused(fund(w, { amount: 58, signed: false }).r, "OverCap", [1]);
      expect(fund(w, { amount: 58 }).r.ok).toBe(true);
    }
    refused(fund(w, { amount: 30, signed: false }).r, "OverCap", [2]);
    refused(fund(w, { amount: 58 }).r, "OverCap", [2]);
  });
});

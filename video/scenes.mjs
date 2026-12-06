// The scenes. This is the file to edit.
//
// Each scene has:
//   n, slug     its number and a short name (the part is out/parts/NN-slug.webm, the voice file vo/NN-slug.*)
//   source      "live" (the deployed Worker and public explorers), "replay" (the same Worker run locally in
//               simulation, with fixed bills and timings), "model" (the contracts page) or "card"
//   screen      what is on screen, for the voice-over table
//   say         what the narrator says. A sentence in [brackets] is optional.
//   sponsors    which partners the narration names
//   reach       replay scenes only: the story step this scene starts at. Earlier steps are played off camera.
//   open(d)     off camera: load the page and set up the first frame
//   run(d)      on camera
//
// After editing a scene:   node record.mjs --scene N && node join.mjs
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { HERE, BILLS } from "./lib.mjs";

const helper = (label) => `.helper:has(h3 a[href$="${label}.heldapp.eth"])`;
const task = (bill) => `.task[data-title="${BILLS[bill].title}"]`;
const part = (bill, name) => `${task(bill)} [data-part="${name}"]`;
const BLANK = "data:text/html,<!doctype html><title>HELD</title><body style='margin:0;background:%23f4f1ea'>";

// The run of 6 December 2026 on the live system (README, "One full run of the story").
const REAL = {
  sepoliaFund: "0x5ff1be68a92e3c149c97816ad0dc21a5b2be5ce2639188e5be66a85d01fe2632",
  hederaFund: "0x1b12ed7effc064ce50103a7a4fe2be6c39f9eb4808fedfe810969eba2b2fa3ff",
  hederaRevert: "0xdf4bd0da3480a0e53c15136e55302fab9e308d82b901d6d44354473dc194599e",
};
const short = (h) => `${h.slice(0, 10)}…${h.slice(-4)}`;

/** HashScan asks about cookies once per browser. Answer it off camera. */
async function hashscanCookies(d) {
  await d.page.goto("https://hashscan.io/testnet/dashboard", { waitUntil: "domcontentloaded", timeout: 45_000 });
  const reject = d.page.getByRole("button", { name: /reject/i });
  await reject.waitFor({ timeout: 15_000 }).then(() => reject.click()).catch(() => undefined);
  await d.hold(0.5);
}

export const SCENES = [
  {
    n: 1, slug: "title", source: "card",
    screen: "Title card",
    say: "For people with complex PTSD, bills still come due on hard days. HELD hires helpers to pay them within limits you set.",
    sponsors: [],
    async open(d) {
      await d.goto(BLANK);
      await d.card({ instant: true, kicker: "ETHGlobal Agentic Markets", title: "When someone goes quiet, the bills still come due.",
        lines: ["An AI agent for people with complex PTSD.", "On a hard day it hires a helper to pay a bill, **inside limits its user set on a good day**."] });
    },
    async run(d) { await d.hold(4); },
  },

  {
    n: 2, slug: "helpers-from-ens", source: "live",
    screen: "The live board. The three helper cards, read from ENS. Spotlight on Jo's \"Paid on Hedera\".",
    say: "These are live reads from Sepolia and Hedera testnet. Each helper is an ENS name. HELD reads what jobs they take, where to request bids, and which chain and token they want for payment.",
    sponsors: ["ENS", "Hedera"],
    async open(d, { LIVE }) {
      await d.goto(LIVE);
      await d.see(helper("jo"));
      await d.caption("The live board", "Deployed on Cloudflare. Reading Ethereum Sepolia and Hedera testnet as you watch.");
    },
    async run(d) {
      await d.hold(1.2);
      await d.spot("#mode", { label: "Live, not simulated" });
      await d.hold(2.6);
      await d.unspot();
      await d.caption("Helpers are ENS names", "No helper database. Each card is read from the name when the page asks.");
      await d.scrollTo("#helper-list", "start");
      await d.hold(3);
      await d.caption("The name says how to be paid", "jo.heldapp.eth asks for USDC on Hedera. Mira and Sam are paid on Ethereum.");
      await d.zoom("#helper-list", 1.22);
      await d.spot(`${helper("jo")} .pill`, { label: "The name chooses the chain", dim: true, stay: true });
      await d.hold(4);
      await d.unspot();
      await d.unzoom();
    },
  },

  {
    n: 3, slug: "check-any-name", source: "live",
    screen: "\"Check any name\": jo.heldapp.eth typed in, checked record by record. Zoom on the payment preference.",
    say: "Jo's ENS v2 record encodes the payment preference as an ERC-7930 address: USDC on Hedera.",
    sponsors: ["ENS", "Hedera"],
    async open(d, { LIVE }) {
      await d.goto(LIVE);
      await d.see(helper("jo"));
      await d.caption("Check any name", "Typed here, read from ENSv2 on Sepolia now. Nothing is hard-coded.");
      await d.scrollTo("#helper-list", "start");
    },
    async run(d) {
      await d.hold(0.8);
      await d.type("#check-name", "jo.heldapp.eth");
      await d.click("#check-form button[type=submit]");
      await d.see("#check-result .checks li");
      await d.scrollTo("#check-result", "start");
      await d.hold(1.5);
      const css = await d.mark(d.page.locator("#check-result .checks li", { hasText: "payment-preference" }));
      await d.caption("The record decides the rail", "payment-preference, an ERC-7930 address: chain 296 is Hedera.");
      await d.zoom(css, 1.3);
      await d.spot(css, { label: "USDC on Hedera", dim: true, stay: true });
      await d.hold(3.5);
      await d.unspot();
      await d.unzoom();
      await d.hold(0.3);
    },
  },

  {
    n: 4, slug: "the-question", source: "card",
    screen: "Card: the one question the app asks, and the plan's limits.",
    say: "HELD asks once. You tap yes, and the agent works within the limits you set.",
    sponsors: [],
    async open(d) {
      await d.goto(BLANK);
      await d.card({ instant: true, kicker: "On the phone", title: "“You've been quiet for a bit. Want me to take a few things off your plate?”",
        lines: ["They tap **Yes, take over**.", "The plan, set on a good day: **$150** a task, **$400** a week, a helper's fee of at most **$10**."],
        foot: "In this replay a script plays the phone's part, through the same API the app uses." });
    },
    async run(d) { await d.hold(4); },
  },

  {
    n: 5, slug: "bids-and-choice", source: "replay", reach: "goQuiet",
    screen: "The phone bill appears as a task. Two helpers bid. Claude chooses Mira, with its reason.",
    say: "Two helpers bid on the phone bill. HELD checks each bid signature against the address from ENS. Claude picks Mira, explains its choice, and HELD checks the decision against your plan.",
    sponsors: ["ENS"],
    async open(d, { SIM, story }) {
      await d.goto(SIM);
      await d.see(helper("jo"));
      await d.caption("The phone bill goes out as a task", "A helper sees the bill, the fee and the due date. Nothing about the person.");
      await d.scrollTo("#tasks", "start");
      await story.act("goQuiet");                       // the phone: "Yes, take over"
      await d.see(`${task("phone")} .bid`);             // the scene opens on the task with its first bid in
      await d.scrollTo(task("phone"));
      await d.zoom(task("phone"), 1.25);                // opens close on the task, so the empty helper console is not in frame
    },
    async run(d, { story }) {
      await d.hold(0.6);
      await d.see(`${task("phone")} .bid >> nth=1`);
      await d.spot(part("phone", "bids"), { label: "Each bid is signed by the name's address", stay: true });
      await d.hold(3.5);
      await d.see(part("phone", "choice"));
      await d.caption("Claude chooses. Code checks.", "The reason is the agent's own. Every field of the answer is checked against the plan.");
      await d.spot(part("phone", "choice"), { label: "The agent's choice, and why", dim: true, stay: true });
      await d.hold(5);
      await d.unspot();
      await story.settle("goQuiet");
    },
  },

  {
    n: 6, slug: "one-transaction", source: "replay", reach: "approvePhoneBill",
    screen: "The funding step: approved by the phone's key, short by $30.20, exactly that bought with WETH.",
    say: "Your phone signs the approval. The vault checks the caps and resolves Mira's ENS name. An exact-output swap on Uniswap buys the missing USDC, and the vault funds escrow. All in one transaction.",
    sponsors: ["ENS", "Uniswap"],
    async open(d, { SIM }) {
      await d.goto(SIM);
      await d.see(task("phone"));
      await d.caption("The phone signs", "It checks the request against its own copy of the plan first.");
      await d.scrollTo(task("phone"));
    },
    async run(d, { story }) {
      await d.hold(1.2);
      await story.run("approvePhoneBill");              // the phone: its key signs the request
      await d.see(part("phone", "tx"));
      await d.scrollTo(task("phone"));
      await d.caption("One transaction", "Signature, limits, the ENS name, an exact-output swap on Uniswap, the escrow.");
      await d.zoom(part("phone", "funding"), 1.25);
      await d.spot(part("phone", "funding"), { label: "Short by $30.20, so it buys exactly $30.20", dim: true, stay: true });
      await d.hold(6);
      await d.caption("The user approved a name", "The vault resolves mira.heldapp.eth itself, inside the transaction, and pays only that address.");
      await d.hold(3.5);
      await d.unspot();
      await d.unzoom();
    },
  },

  {
    n: 7, slug: "paid-and-settled", source: "replay", reach: "miraPays",
    screen: "The helper console: Mira presses \"I've paid it\". The waiting time, the payout, her record going from 12 to 13.",
    say: "Mira pays the bill up front. Once the biller confirms it, either side has time to dispute the release. Escrow then pays Mira, and HELD updates her completion count on ENS.",
    sponsors: ["ENS"],
    async open(d, { SIM }) {
      await d.goto(SIM);
      await d.see(`.job[data-state="funded"]`);
      await d.caption("The helper pays first", "Mira pays the biller with her own money, then reports it.");
      await d.scrollTo("#console", "start");
    },
    async run(d, { story }) {
      await d.hold(1);
      await d.click(`.job button[data-action="done"]`);
      await story.settle("miraPays");
      await story.act("billerConfirms");                // the biller's "payment received" message arrives
      await d.scrollTo(task("phone"));
      await d.caption("A waiting time, then the escrow pays", "The biller's confirmation is weighed. Either side can object before the release.");
      await d.see(part("phone", "escrow"));
      await d.spot(part("phone", "escrow"), { label: "Either side can object", dim: true });
      await story.settle("billerConfirms");
      await d.see(`${task("phone")}[data-state="settled"]`);
      await d.spot(part("phone", "escrow"), { label: "Released to Mira", dim: true });
      await d.hold(1.5);
      await d.unspot();
      await d.goto(d.page.url().split("#")[0]);         // refresh, as a visitor would, to read the names again
      await d.see(`${helper("mira")} [data-part="record"]`, { text: "13 done" });
      await d.caption("The track record lives on the name", "After the payout HELD raises held.record, with a key that can write that one record only.");
      await d.scrollTo("#helper-list", "start");
      await d.zoom("#helper-list", 1.22);
      await d.spot(`${helper("mira")} [data-part="record"]`, { label: "12 done, now 13", dim: true, stay: true });
      await d.hold(3);
      await d.unspot();
      await d.unzoom();
    },
  },

  {
    n: 8, slug: "phone-off-hedera", source: "replay", reach: "dayPasses",
    screen: "Card: the phone goes off. \"A day passes\" is pressed. The power bill goes to Jo and is funded on Hedera by the server alone.",
    say: "A day after the phone goes offline, HELD can act under a lower spending cap. Jo's ENS record routes the power bill to Hedera. The vault swaps HBAR for the missing USDC on SaucerSwap and funds escrow without a phone signature.",
    sponsors: ["ENS", "Hedera"],
    async open(d, { SIM }) {
      await d.goto(SIM);
      await d.see(task("phone"));
      await d.scrollTo("#tasks", "start");
      await d.card({ instant: true, kicker: "Later", title: "The phone goes off.",
        lines: ["No heartbeat reaches the server.", "The limits for acting alone are lower: **$50** a task, **$100** a week."] });
    },
    async run(d, { story }) {
      await d.hold(3);
      await d.card(null);
      await d.caption("The server carries on alone", "After a day of silence the runtime wakes itself, inside the lower limits.");
      await d.click("#advance");
      const settled = story.settle("dayPasses");
      settled.catch(() => undefined);
      await d.see(task("power"));
      await d.scrollTo(task("power"));
      await d.see(part("power", "choice"), { timeout: 90_000 });
      await d.caption("The name chose the chain", "jo.heldapp.eth asks for USDC on Hedera, so the user's Hedera vault pays.");
      await d.spot(part("power", "choice"), { label: "Jo, paid on Hedera", dim: true });
      await d.hold(3.5);
      await d.see(part("power", "tx"), { timeout: 90_000 });
      await d.caption("It decides, then acts, on Hedera", "Server alone. One transaction: HBAR sold on SaucerSwap for exactly the shortfall, and the escrow.");
      await d.spot(part("power", "funding"), { label: "Exactly the shortfall, bought with HBAR", dim: true });
      await d.hold(4.5);
      await settled;
      await d.unspot();
    },
  },

  {
    n: 9, slug: "held-then-refused", source: "replay", reach: "force",
    screen: "The car insurance is held, with the reason. \"Send it anyway\" is pressed and the vault refuses it.",
    say: "Car insurance exceeds the cap for acting without phone approval, so HELD waits. We send the transaction anyway. The Hedera vault enforces the cap on-chain and reverts.",
    sponsors: ["Hedera"],
    async open(d, { SIM }) {
      await d.goto(SIM);
      await d.see(`${task("car")} button[data-action="force"]`);
      await d.caption("A decision not to act", "Over the limit for acting alone, so the agent holds it for the user.");
      await d.scrollTo(task("car"));
    },
    async run(d, { story }) {
      await d.hold(1);
      await d.zoom(part("car", "funding"), 1.2);
      await d.spot(part("car", "funding"), { label: "Held, with the reason", dim: true, stay: true });
      await d.hold(4.5);
      await d.unspot();
      await d.click(`${task("car")} button[data-action="force"]`);
      await d.see(`${task("car")} .force`, { text: "The vault refused it" });
      await story.settle("force");
      await d.caption("Forced through, the vault refuses", "The same limit is written into the contract. The call reverts with OverCap.");
      await d.spot(`${task("car")} .force`, { label: "Reverted by the vault", dim: true, stay: true });
      await d.hold(5);
      await d.unspot();
      await d.unzoom();
    },
  },

  {
    n: 10, slug: "the-vaults-checks", source: "model",
    screen: "The contracts page, on Hedera: funding the car insurance alone stops at check 5, OverCap(1).",
    say: "This contract model shows which check fails. With the helper fee, it's sixty-two dollars against a fifty-dollar cap. The error is OverCap.",
    sponsors: [],
    async open(d) {
      await d.goto(`${pathToFileURL(join(HERE, "..", "backend", "public", "lifecycle", "index.html")).href}?rail=hedera`);
      await d.see("#gate");
      await d.caption("What stops the agent?", "A model of the vault and the escrow: the Solidity's checks, in the Solidity's order.");
      await d.scrollTo("#fund", "start");
    },
    async run(d) {
      await d.hold(1);
      await d.click(d.page.locator("#bills button", { hasText: "Car insurance" }));
      await d.page.selectOption("#how", "alone");
      await d.hold(0.6);
      await d.click(`button[data-act="fund"]`);
      await d.scrollTo("#fund", "start");
      const row = await d.mark(d.page.locator("#gate li", { hasText: "OverCap(1)" }));
      await d.zoom(row, 1.3);
      await d.spot(row, { label: "Stops at check 5: $62 against $50", dim: true, stay: true });
      await d.hold(4);
      await d.unspot();
      await d.unzoom();
    },
  },

  {
    n: 11, slug: "welcome-back", source: "replay", reach: "approveCar",
    screen: "Card: \"Welcome back. Nothing is on fire.\" Then the car insurance, funded on Hedera with the phone's approval.",
    say: "When you're back, you approve the insurance bill on your phone. The Hedera vault verifies the phone's P-256 signature on-chain before funding escrow.",
    sponsors: ["Hedera"],
    async open(d, { SIM }) {
      await d.goto(SIM);
      await d.see(task("car"));
      await d.scrollTo(task("car"));
      await d.card({ instant: true, kicker: "On the phone", title: "“Welcome back. Nothing is on fire.”",
        lines: ["What was done, what is settling, and the one thing HELD kept for them.", "They tap **Approve**."] });
    },
    async run(d, { story }) {
      await d.hold(3);
      await d.card(null);
      await d.caption("A person approves the large one", "The phone signs. The Hedera vault verifies that P-256 signature in Solidity before it pays.");
      await story.run("approveCar");                    // the phone: Approve
      await d.see(part("car", "tx"));
      await d.scrollTo(task("car"));
      await d.zoom(part("car", "funding"), 1.2);
      await d.spot(part("car", "funding"), { label: "Approved by the phone's key, checked by the vault", dim: true, stay: true });
      await d.hold(4);
      await d.unspot();
      await d.unzoom();
    },
  },

  {
    n: 12, slug: "decision-log", source: "live",
    screen: "The live board's \"The agent's decisions\", then the same topic on HashScan.",
    say: "HELD writes every decision to Hedera Consensus Service. The log records what the agent knew, what it chose, and why. You can verify those entries on HashScan. [One topic covers both chains.]",
    sponsors: ["Hedera"],
    async open(d, { LIVE }) {
      await hashscanCookies(d);
      await d.goto(LIVE);
      await d.see("#log-list .entry");
      await d.caption("Every decision, one public log", "A Hedera Consensus Service topic: the facts the agent had, its choice, its reason.");
      await d.scrollTo("#log", "start");
    },
    async run(d) {
      await d.hold(1.2);
      // The newest funding decision the server made alone: the facts, the choice and the reason in one entry.
      const index = await d.page.evaluate(() => [...document.querySelectorAll("#log-list .entry")].findIndex((e) =>
        /Funding decided/.test(e.querySelector(".what")?.textContent ?? "") && /server tier/.test(e.textContent) && e.querySelector(".chips") && e.querySelector(".reason")));
      const entry = `#log-list .entry:nth-child(${(index < 0 ? 0 : index) + 1})`;
      await d.scrollTo(entry);
      await d.zoom(entry, 1.2);
      await d.spot(entry, { label: "What it knew, what it chose, and why", dim: true, stay: true });
      await d.hold(4);
      await d.unspot();
      await d.unzoom();
      await d.scrollTo("#log", "start");
      await d.click("#log-source a");
      await d.page.waitForURL(/hashscan\.io/, { timeout: 30_000 });
      await d.see("text=HELD decisions");
      await d.caption("The same log on HashScan", "Topic 0.0.11757955. The network sets the order and the time.");
      await d.click(d.page.getByText("Messages", { exact: true }).first());
      await d.see("text=funding.held");
      await d.hold(3.5);
    },
  },

  {
    n: 13, slug: "the-real-run", source: "live",
    screen: "Explorers: the 6 December run. The Sepolia funding with its Uniswap swap, the Hedera funding with its SaucerSwap swap, and the reverted over-limit call.",
    say: "Here are three transactions from our testnet run. On Sepolia, the Uniswap swap and escrow deposit share one transaction. On Hedera, the vault swaps on SaucerSwap and funds escrow with the phone offline. The insurance transaction reverts with OverCap.",
    sponsors: ["Uniswap", "Hedera"],
    async open(d) {
      await hashscanCookies(d);
      await d.goto(`https://eth-sepolia.blockscout.com/tx/${REAL.sepoliaFund}`);
      await d.see("text=Tokens transferred");
      await d.see("text=UniswapV3Pool");
      // Blockscout puts a third-party advert in its "Sponsored" row. It is not ours to show.
      await d.page.evaluate(() => {
        const leaf = [...document.querySelectorAll("div, span")].find((e) => e.children.length === 0 && e.textContent.trim() === "Sponsored");
        let cell = leaf;
        while (cell && cell.parentElement && cell.parentElement.children.length < 10) cell = cell.parentElement;
        if (cell) { cell.style.display = "none"; if (cell.nextElementSibling) cell.nextElementSibling.style.display = "none"; }
      });
      await d.page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 8000 }).catch(() => undefined);
      await d.hold(2.5);
      await d.caption("The real run, 6 December", "Sepolia: one fundTask resolved mira.heldapp.eth, swapped on Uniswap and opened the escrow.");
    },
    async run(d) {
      await d.hold(0.5);
      await d.stamp(await d.mark(d.page.getByText(REAL.sepoliaFund, { exact: true })), "On chain", "Ethereum Sepolia");
      await d.hold(1.8);
      // the row that lists the three token movements of this one transaction
      const transfers = await d.mark(d.page.locator("div", { hasText: /^UniswapV3Pool/ }).filter({ hasText: "HeldEscrow" }).last());
      await d.spot(transfers, { label: "Exactly 30.2 USDC bought on Uniswap, then 70.2 into escrow", dim: true });
      await d.hold(4.5);
      await d.unspot();
      await d.unstamp();
      await d.goto(`https://hashscan.io/testnet/transaction/${REAL.hederaFund}`);
      await d.see("text=SUCCESS");
      await d.see("text=CHILD TRANSACTIONS").catch(() => undefined);
      await d.caption("Hedera, with the phone off", "The server alone: 9.96 HBAR sold on SaucerSwap for the missing $24, and the escrow.");
      await d.stamp(await d.mark(d.page.locator(".h-has-pill")), "On chain", "Hedera testnet");
      await d.hold(4.5);
      await d.unstamp();
      await d.goto(`https://hashscan.io/testnet/transaction/${REAL.hederaRevert}`);
      await d.see("text=CONTRACT_REVERT_EXECUTED");
      await d.caption("Forced through: reverted", "The car insurance, sent anyway while the phone was off. The vault answered OverCap(1).");
      await d.spot(await d.mark(d.page.locator(".notification-text")), { label: "The vault refused it", pad: 14 });
      await d.stamp(await d.mark(d.page.locator(".h-has-pill")), "Reverted on chain", "Hedera testnet");
      await d.hold(4.5);
      await d.unspot();
      await d.unstamp();
    },
  },
];

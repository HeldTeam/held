// The motion-graphics layer. Injected into every page by record.mjs (context.addInitScript).
// One fixed layer above the page, pointer-events: none, in a shadow root so no site's CSS reaches it.
// Everything is driven from Node through window.__hv:
//   caption(title, line, badge)   the bar at the bottom
//   spot(css, { label, dim })     a ring on one element, with a short label, optionally dimming the rest
//   stamp(css, text)              a stamp beside an element (used only next to real transaction hashes)
//   zoom(css, scale)              a smooth zoom on an element; zoom(null) goes back
//   card({ kicker, title, lines, foot })   a full-frame title card; card(null) removes it
//   hide([css, ...])              hides elements (cookie banners, anything test-only)
// Targets are CSS selectors and are looked up again whenever the element is replaced, because the
// board re-renders its lists every few seconds.
(() => {
  if (window.top !== window || window.__hv) return;

  const CAPTION_H = 104; // px kept clear at the bottom of the frame
  const hv = (window.__hv = { captionHeight: CAPTION_H });
  let root, shadow, el = {};
  let spotSel = null, spotEl = null, stampSel = null, stampEl = null;
  let spotFollow = false, following = false;

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .layer { position: fixed; inset: 0; pointer-events: none; overflow: hidden;
      font-family: ui-sans-serif, system-ui, -apple-system, "Helvetica Neue", sans-serif; color: #f4f1ea; }

    .ring { position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; border-radius: 14px;
      border: 3px solid #e9b949; box-shadow: 0 0 0 0 rgba(17,24,21,0);
      transition: opacity .35s ease, box-shadow .5s ease; will-change: transform, width, height; }
    .ring.on { opacity: 1; box-shadow: 0 0 0 5px rgba(233,185,73,.22); }
    .ring.on.dim { box-shadow: 0 0 0 5px rgba(233,185,73,.22), 0 0 0 4000px rgba(17,24,21,.58); }
    .tip { position: absolute; left: 0; top: 0; opacity: 0; transform: translateY(6px);
      background: #e9b949; color: #1e2925; font: 600 17px/1.2 ui-sans-serif, system-ui, sans-serif;
      padding: 8px 14px; border-radius: 9px; white-space: nowrap; box-shadow: 0 6px 18px rgba(0,0,0,.28);
      transition: opacity .35s ease, transform .35s ease; }
    .tip.on { opacity: 1; transform: none; }

    .stamp { position: absolute; left: 0; top: 0; opacity: 0; transform: rotate(-7deg) scale(1.9);
      border: 3px solid #3c6657; color: #3c6657; background: rgba(255,253,248,.94);
      font: 800 17px/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .16em; text-transform: uppercase;
      padding: 9px 14px 8px; border-radius: 8px; white-space: nowrap; box-shadow: 0 6px 18px rgba(0,0,0,.22);
      transition: opacity .25s ease, transform .4s cubic-bezier(.2,1.6,.4,1); }
    .stamp.on { opacity: 1; transform: rotate(-7deg) scale(1); }
    .stamp small { display: block; margin-top: 5px; font: 600 11px/1 ui-monospace, Menlo, monospace; letter-spacing: .04em; text-transform: none; color: #5f6b65; }

    .cap { position: absolute; left: 0; right: 0; bottom: 0; height: ${CAPTION_H}px; padding: 0 44px;
      display: flex; align-items: center; gap: 28px;
      background: linear-gradient(180deg, rgba(23,32,28,.93), rgba(17,24,21,.97)); border-top: 1px solid rgba(255,255,255,.08);
      transform: translateY(100%); transition: transform .5s cubic-bezier(.2,.8,.2,1); }
    .cap.on { transform: none; }
    .cap .text { flex: 1; min-width: 0; transition: opacity .25s ease; }
    .cap .text.swap { opacity: 0; }
    .cap .title { font: 600 27px/1.2 ui-serif, "New York", Georgia, serif; color: #fffdf8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cap .line { margin-top: 6px; font: 400 18.5px/1.3 ui-sans-serif, system-ui, sans-serif; color: #c9d3cd; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cap .badge { flex: none; font: 700 12.5px/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .14em; text-transform: uppercase;
      padding: 9px 13px; border-radius: 999px; border: 1.5px solid #8fc3ae; color: #8fc3ae; }
    .cap .badge.replay { border-color: #ddb770; color: #ddb770; }
    .cap .badge:empty { display: none; }

    .card { position: absolute; inset: 0; background: #f4f1ea; color: #1e2925; opacity: 0; transition: opacity .6s ease;
      display: flex; flex-direction: column; justify-content: center; padding: 0 150px 40px; }
    .card.on { opacity: 1; }
    .card .mark { font: 600 17px/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .24em; color: #3c6657; margin-bottom: 34px; }
    .card .kicker { font: 600 17px/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .14em; text-transform: uppercase; color: #8a5f17; margin-bottom: 18px; }
    .card .kicker:empty { display: none; }
    .card h1 { margin: 0; font: 500 62px/1.12 ui-serif, "New York", Georgia, serif; letter-spacing: -.01em; max-width: 1050px; }
    .card .lines { margin-top: 30px; font: 400 25px/1.5 ui-sans-serif, system-ui, sans-serif; color: #5f6b65; max-width: 980px; }
    .card .lines div { opacity: 0; transform: translateY(8px); transition: opacity .5s ease, transform .5s ease; }
    .card.on .lines div { opacity: 1; transform: none; }
    .card .lines b { color: #1e2925; font-weight: 600; }
    .card .foot { margin-top: 40px; font: 500 17px/1.4 ui-sans-serif, system-ui, sans-serif; color: #3c6657; }
    .card .foot:empty { display: none; }

    .cursor { position: absolute; left: 0; top: 0; width: 26px; height: 26px; margin: -13px 0 0 -13px; border-radius: 50%;
      background: rgba(233,185,73,.5); border: 2px solid #fffdf8; box-shadow: 0 2px 8px rgba(0,0,0,.35); opacity: 0;
      transition: transform .55s cubic-bezier(.3,.7,.2,1), opacity .3s ease; }
    .cursor.on { opacity: 1; }
    .cursor.down { background: rgba(233,185,73,.95); }
    .cursor i { position: absolute; inset: -2px; border-radius: 50%; border: 2px solid #e9b949; opacity: 0; }
    .cursor.down i { animation: ripple .5s ease-out; }
    @keyframes ripple { from { opacity: .9; transform: scale(1); } to { opacity: 0; transform: scale(2.6); } }
  `;

  function mount() {
    if (root && root.isConnected) return;
    root = document.createElement("div");
    root.id = "hv-root";
    root.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
    shadow = root.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${CSS}</style>
      <div class="layer">
        <div class="ring"></div><div class="tip"></div><div class="stamp"></div>
        <div class="cursor"><i></i></div>
        <div class="cap"><div class="text"><div class="title"></div><div class="line"></div></div><div class="badge"></div></div>
        <div class="card"><div class="mark">HELD</div><div class="kicker"></div><h1></h1><div class="lines"></div><div class="foot"></div></div>
      </div>`;
    for (const k of ["ring", "tip", "stamp", "cursor", "cap", "card"]) el[k] = shadow.querySelector("." + k);
    // Beside <body>, not inside it, so zooming the body leaves this layer alone.
    document.documentElement.appendChild(root);
    const page = document.createElement("style");
    page.id = "hv-page";
    page.textContent = `html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; }
      html { scrollbar-width: none !important; scroll-padding-bottom: ${CAPTION_H + 30}px; }
      body { transition: transform .9s cubic-bezier(.45,.05,.2,1); }`;
    (document.head || document.documentElement).appendChild(page);
    requestAnimationFrame(frame);
  }

  function find(sel) {
    if (!sel) return null;
    try { return document.querySelector(sel); } catch { return null; }
  }

  function place(node, x, y) { node.style.transform = node === el.stamp ? node.style.transform : `translate(${x}px, ${y}px)`; }

  // Runs every frame: the ring, its label and the stamp follow their elements through scrolls, zooms and re-renders.
  function frame() {
    if (spotSel) {
      if (!spotEl || !spotEl.isConnected) spotEl = find(spotSel);
      if (spotEl) {
        const r = spotEl.getBoundingClientRect();
        const pad = Number(el.ring.dataset.pad || 8);
        el.ring.style.transform = `translate(${r.left - pad}px, ${r.top - pad}px)`;
        el.ring.style.width = `${r.width + pad * 2}px`;
        el.ring.style.height = `${r.height + pad * 2}px`;
        const tipH = el.tip.offsetHeight || 34, tipW = el.tip.offsetWidth || 100;
        const above = r.top - pad - tipH - 10;
        const y = above > 8 ? above : Math.min(r.bottom + pad + 10, innerHeight - CAPTION_H - tipH - 8);
        const x = Math.max(12, Math.min(r.left - pad, innerWidth - tipW - 12));
        el.tip.style.left = `${x}px`;
        el.tip.style.top = `${y}px`;
        // If the page reflows under a spotlight (a card above it grows), bring the target back above the caption bar.
        const t = document.body.style.transform;
        if (spotFollow && !following && (!t || t === "none") && r.height < innerHeight - CAPTION_H - 110
          && (r.bottom > innerHeight - CAPTION_H - 16 || r.top < 40)) {
          following = true;
          hv.scrollTo(spotSel).finally(() => { following = false; });
        }
      }
    }
    if (stampSel) {
      if (!stampEl || !stampEl.isConnected) stampEl = find(stampSel);
      if (stampEl) {
        const r = stampEl.getBoundingClientRect();
        const w = el.stamp.offsetWidth || 150;
        const x = Math.min(r.right + 22, innerWidth - w - 20);
        el.stamp.style.left = `${x}px`;
        el.stamp.style.top = `${Math.max(12, r.top + r.height / 2 - 26)}px`;
      }
    }
    requestAnimationFrame(frame);
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  hv.caption = async (title, line, badge) => {
    mount();
    const text = el.cap.querySelector(".text");
    const b = el.cap.querySelector(".badge");
    if (title == null) { el.cap.classList.remove("on"); return wait(500); }
    const same = el.cap.querySelector(".title").textContent === title && el.cap.querySelector(".line").textContent === (line || "");
    if (badge !== undefined) {
      b.textContent = badge || "";
      b.className = "badge" + (/replay|model/i.test(badge || "") ? " replay" : "");
    }
    if (same) return;
    if (el.cap.classList.contains("on")) { text.classList.add("swap"); await wait(260); }
    el.cap.querySelector(".title").textContent = title;
    el.cap.querySelector(".line").textContent = line || "";
    text.classList.remove("swap");
    el.cap.classList.add("on");
    return wait(500);
  };

  hv.spot = async (sel, opts = {}) => {
    mount();
    if (!sel) {
      el.ring.classList.remove("on", "dim"); el.tip.classList.remove("on");
      await wait(380); spotSel = spotEl = null; return true;
    }
    const target = find(sel);
    if (!target) return false;
    spotSel = sel; spotEl = target; spotFollow = !opts.stay;
    el.ring.dataset.pad = String(opts.pad ?? 8);
    el.tip.textContent = opts.label || "";
    await wait(40);
    el.ring.classList.add("on");
    el.ring.classList.toggle("dim", Boolean(opts.dim));
    el.tip.classList.toggle("on", Boolean(opts.label));
    await wait(450);
    return true;
  };

  hv.stamp = async (sel, text, small) => {
    mount();
    if (!sel) { el.stamp.classList.remove("on"); await wait(300); stampSel = stampEl = null; return true; }
    const target = find(sel);
    if (!target) return false;
    stampSel = sel; stampEl = target;
    el.stamp.innerHTML = "";
    el.stamp.append(text || "On chain");
    if (small) { const s = document.createElement("small"); s.textContent = small; el.stamp.append(s); }
    await wait(60);
    el.stamp.classList.add("on");
    await wait(450);
    return true;
  };

  // Zoom the page (not this layer) so the element sits in the middle of the area above the caption bar.
  hv.zoom = async (sel, scale = 1.35) => {
    mount();
    const body = document.body;
    if (!sel) { body.style.transform = "none"; await wait(950); body.style.transformOrigin = ""; return true; }
    body.style.transform = "none";
    const target = find(sel);
    if (!target) return false;
    const r = target.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    body.style.transformOrigin = `${cx - b.left}px ${cy - b.top}px`;
    const tx = innerWidth / 2 - cx, ty = (innerHeight - CAPTION_H) / 2 - cy;
    void body.offsetWidth;
    body.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    await wait(950);
    return true;
  };

  hv.card = async (c) => {
    mount();
    if (!c) { el.card.classList.remove("on"); return wait(650); }
    el.card.querySelector(".kicker").textContent = c.kicker || "";
    el.card.querySelector("h1").textContent = c.title || "";
    const lines = el.card.querySelector(".lines");
    lines.innerHTML = "";
    (c.lines || []).forEach((t, i) => {
      const d = document.createElement("div");
      d.style.transitionDelay = `${0.5 + i * 0.35}s`;
      // **bold** is the only markup a card line takes
      String(t).split(/(\*\*[^*]+\*\*)/).forEach((part) => {
        if (/^\*\*.*\*\*$/.test(part)) { const b = document.createElement("b"); b.textContent = part.slice(2, -2); d.append(b); }
        else d.append(part);
      });
      lines.append(d);
    });
    el.card.querySelector(".foot").textContent = c.foot || "";
    el.card.style.transition = c.instant ? "none" : "";
    void el.card.offsetWidth;
    el.card.classList.add("on");
    return wait(c.instant ? 50 : 650);
  };

  hv.hide = (sels) => {
    mount();
    const s = document.createElement("style");
    s.textContent = sels.map((x) => `${x} { display: none !important; }`).join("\n");
    (document.head || document.documentElement).appendChild(s);
  };

  // Bring an element into the clear area above the caption bar, only if it is not already there.
  hv.reveal = async (sel) => {
    const target = find(sel);
    if (!target) return false;
    const r = target.getBoundingClientRect();
    if (r.top >= 64 && r.bottom <= innerHeight - CAPTION_H - 24) return true;
    return hv.scrollTo(sel);
  };

  // Where an element should be scrolled to: the middle of the area above the caption bar.
  hv.scrollTo = async (sel, block = "center") => {
    const target = find(sel);
    if (!target) return false;
    const r = target.getBoundingClientRect();
    const area = innerHeight - CAPTION_H;
    const want = block === "start" ? 70 : Math.max(70, (area - r.height) / 2);
    const top = Math.max(0, scrollY + r.top - want);
    scrollTo({ top, behavior: "smooth" });
    let last = -1, still = 0;
    for (let i = 0; i < 80 && still < 4; i++) { await wait(50); still = scrollY === last ? still + 1 : 0; last = scrollY; }
    return true;
  };

  document.addEventListener("mousemove", (e) => {
    if (!el.cursor) return;
    // The pointer appears the first time it moves, never parked in a corner.
    if (!el.cursor.classList.contains("on")) {
      el.cursor.style.transition = "none";
      el.cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      void el.cursor.offsetWidth;
      el.cursor.style.transition = "";
      el.cursor.classList.add("on");
      return;
    }
    el.cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  }, true);
  document.addEventListener("mousedown", () => { if (el.cursor) { el.cursor.classList.remove("down"); void el.cursor.offsetWidth; el.cursor.classList.add("down"); } }, true);
  document.addEventListener("mouseup", () => setTimeout(() => el.cursor && el.cursor.classList.remove("down"), 450), true);

  // A link that would open a new tab stays in this one: each tab would be a separate recording.
  document.addEventListener("click", (e) => {
    const a = e.target && e.target.closest ? e.target.closest("a[target]") : null;
    if (a) a.removeAttribute("target");
  }, true);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();

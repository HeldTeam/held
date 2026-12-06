// Records scenes, one video file per scene, into out/parts.
//   node record.mjs --all            every scene, in order
//   node record.mjs --scene 6        one scene (the story before it is replayed off camera first)
//   node record.mjs --scene 5,6,7    several
//   node record.mjs --from 8         scene 8 to the end
// Options: --rules (simulation decides by rule, no Claude calls), --headed (watch it; frames are not 16:9 then)
import { chromium } from "playwright";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { HERE, PARTS, OUT, SIM, LIVE, Story, director, narrationSeconds, partName, sleep, startSim } from "./lib.mjs";
import { SCENES } from "./scenes.mjs";

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const value = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };

let chosen = SCENES;
if (value("scene")) { const want = value("scene").split(",").map(Number); chosen = SCENES.filter((s) => want.includes(s.n)); }
else if (value("from")) chosen = SCENES.filter((s) => s.n >= Number(value("from")));
else if (!flag("all")) { console.log("Say which: --all, --scene N[,N], or --from N"); process.exit(1); }
if (!chosen.length) { console.log("No such scene."); process.exit(1); }

const needSim = chosen.some((s) => s.source === "replay");
const sim = needSim ? await startSim({ rules: flag("rules") }) : null;
const story = needSim ? new Story(SIM) : null;

// True 1080p: a 1440x810 layout drawn at 4/3 scale. Playwright's video ignores deviceScaleFactor,
// so the scale is set on Chromium itself and the viewport is left to the window.
const browser = await chromium.launch({
  headless: !flag("headed"),
  slowMo: 120,
  args: ["--force-device-scale-factor=1.3333333", "--window-size=1440,810", "--hide-scrollbars"],
});

const meta = (scene) => join(PARTS, `${partName(scene)}.json`);
const startOf = (scene) => {
  // where this scene begins in the finished video, from the parts recorded so far
  let t = 0;
  for (const s of SCENES) {
    if (s.n === scene.n) return t;
    if (existsSync(meta(s))) t += JSON.parse(readFileSync(meta(s), "utf8")).duration;
  }
  return t;
};

let failed = false;
for (const scene of chosen) {
  const tmp = join(OUT, ".rec", partName(scene));
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const context = await browser.newContext({
    viewport: null,
    recordVideo: { dir: tmp, size: { width: 1920, height: 1080 } },
    colorScheme: "light",
    locale: "en-GB",
    timezoneId: "UTC",
    bypassCSP: true,
  });
  await context.addInitScript({ path: join(HERE, "overlay.js") });
  // Anything test-only or in the way is hidden before the page draws.
  await context.addInitScript(() => {
    const css = "[data-test-only], #onetrust-banner-sdk, .cookie-banner { display: none !important; }";
    const add = () => { const s = document.createElement("style"); s.textContent = css; (document.head || document.documentElement).appendChild(s); };
    if (document.documentElement) add(); else document.addEventListener("DOMContentLoaded", add);
  });
  const ctx = { story, SIM, LIVE };
  try {
    if (scene.reach) await story.reach(scene.reach);
    const born = Date.now();
    const page = await context.newPage();
    const t = { start: 0 };
    const d = director(page, scene, t);
    await scene.open(d, ctx);               // off camera: load the page and settle on the first frame
    await sleep(500);
    const t0 = (Date.now() - born) / 1000;
    t.start = Date.now();
    console.log(`[scene ${scene.n}] ${startOf(scene).toFixed(1)}s  ${scene.slug}`);
    await scene.run(d, ctx);
    // Hold the last state until the narration for this scene has room.
    const need = Math.max(scene.min ?? 0, narrationSeconds(scene) + 0.6);
    if (d.now() < need) await sleep((need - d.now()) * 1000);
    const duration = d.now();
    const video = page.video();
    await context.close();
    const file = join(PARTS, `${partName(scene)}.webm`);
    renameSync(await video.path(), file);
    writeFileSync(meta(scene), JSON.stringify({ n: scene.n, slug: scene.slug, t0: Number(t0.toFixed(3)), duration: Number(duration.toFixed(3)), narration: Number(narrationSeconds(scene).toFixed(2)), recordedAt: new Date().toISOString() }, null, 2));
    console.log(`           ${duration.toFixed(1)}s recorded (narration needs ${narrationSeconds(scene).toFixed(1)}s)`);
  } catch (err) {
    failed = true;
    console.log(`[scene ${scene.n}] FAILED: ${err instanceof Error ? err.message.split("\n")[0] : err}`);
    await context.close().catch(() => undefined);
    if (scene.source === "replay") break; // the story cannot go on past a failed step
  }
}

story?.close();
await browser.close();
sim?.stop();
process.exit(failed ? 1 : 0);

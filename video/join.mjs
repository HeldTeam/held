// Joins the recorded parts into one MP4: H.264, 1920x1080, 30 fps, yuv420p, +faststart, with an AAC track.
// The audio is silence unless there are voice files in vo/ (see README.md), which are laid at each scene's start.
//   node join.mjs                 -> out/held-demo.mp4, out/timeline.json, out/sheet.png, VOICEOVER.md
//   node join.mjs --no-voice      ignore vo/ and write a silent track
//   node join.mjs --out name.mp4  another file name under out/
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HERE, OUT, PARTS, VO, WORDS_PER_SECOND, clock, mediaSeconds, partName, spoken, voiceFile, wordCount } from "./lib.mjs";
import { SCENES } from "./scenes.mjs";

const argv = process.argv.slice(2);
const noVoice = argv.includes("--no-voice");
const outName = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : "held-demo.mp4";
const out = join(OUT, outName);

// ---- the timeline, from the parts
const missing = SCENES.filter((s) => !existsSync(join(PARTS, `${partName(s)}.webm`)) || !existsSync(join(PARTS, `${partName(s)}.json`)));
if (missing.length) {
  console.log(`Not recorded yet: ${missing.map((s) => s.n).join(", ")}. Run: node record.mjs --scene ${missing.map((s) => s.n).join(",")}`);
  process.exit(1);
}
let at = 0;
const timeline = SCENES.map((s) => {
  const m = JSON.parse(readFileSync(join(PARTS, `${partName(s)}.json`), "utf8"));
  m.duration = Math.round(m.duration * 30) / 30; // whole frames, so the printed times are the real ones
  const row = { n: s.n, slug: s.slug, source: s.source, start: at, end: at + m.duration, duration: m.duration, t0: m.t0, file: join(PARTS, `${partName(s)}.webm`), voice: noVoice ? null : voiceFile(s) };
  at += m.duration;
  return row;
});
const total = at;

// ---- ffmpeg
const args = ["-v", "error", "-y"];
for (const r of timeline) args.push("-i", r.file);
args.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000");
const silence = timeline.length;
const voices = [];
if (!noVoice) {
  // one continuous take, if there is one: vo/full.(wav|m4a|mp3)
  const full = (existsSync(VO) ? readdirSync(VO) : []).find((f) => /^full\.(wav|m4a|mp3|aiff|aac|flac)$/i.test(f));
  if (full) voices.push({ file: join(VO, full), at: 0, label: "full take" });
  for (const r of timeline) if (r.voice) voices.push({ file: r.voice, at: r.start, label: `scene ${r.n}`, room: r.duration });
}
for (const v of voices) args.push("-i", v.file);

const filters = timeline.map((r, i) =>
  `[${i}:v]trim=start=${r.t0.toFixed(3)}:end=${(r.t0 + r.duration).toFixed(3)},setpts=PTS-STARTPTS,fps=30,tpad=stop_mode=clone:stop_duration=2,trim=end_frame=${Math.round(r.duration * 30)},setpts=PTS-STARTPTS,scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p[v${i}]`);
filters.push(`${timeline.map((_, i) => `[v${i}]`).join("")}concat=n=${timeline.length}:v=1:a=0[v]`);
if (voices.length) {
  voices.forEach((v, i) => filters.push(`[${silence + 1 + i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${Math.round(v.at * 1000)}:all=1[a${i}]`));
  filters.push(`[${silence}:a]${voices.map((_, i) => `[a${i}]`).join("")}amix=inputs=${voices.length + 1}:duration=first:normalize=0[a]`);
}
args.push("-filter_complex", filters.join(";"), "-map", "[v]", "-map", voices.length ? "[a]" : `${silence}:a`,
  "-t", total.toFixed(3),
  "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "30", "-profile:v", "high",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", out);
execFileSync("ffmpeg", args, { stdio: "inherit" });

// ---- check what came out
const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", out]).toString());
const v = probe.streams.find((s) => s.codec_type === "video");
const a = probe.streams.find((s) => s.codec_type === "audio");
const length = Number(probe.format.duration);
const problems = [];
if (v.codec_name !== "h264" || v.width !== 1920 || v.height !== 1080 || v.pix_fmt !== "yuv420p" || v.r_frame_rate !== "30/1") problems.push(`video is ${v.codec_name} ${v.width}x${v.height} ${v.pix_fmt} ${v.r_frame_rate}`);
if (!a || a.codec_name !== "aac") problems.push("no AAC audio track");
if (length < 120 || length > 240) problems.push(`length ${clock(length)} is outside ETHGlobal's 2:00 to 4:00`);
for (const vo of voices) {
  if (vo.room === undefined) continue;
  const len = mediaSeconds(vo.file);
  if (len > vo.room + 0.15) problems.push(`${vo.label}: the voice file is ${len.toFixed(1)}s but the scene is ${vo.room.toFixed(1)}s. Re-record the scene (it stretches to fit) or shorten the take.`);
}

writeFileSync(join(OUT, "timeline.json"), JSON.stringify({ total, scenes: timeline.map(({ file, t0, ...r }) => r) }, null, 2));
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", out, "-vf", "fps=1/15,scale=640:-1,tile=4x3", "-frames:v", "1", join(OUT, "sheet.png")]);

// ---- the voice-over script, with the real times
const sponsors = {};
for (const s of SCENES) for (const p of s.sponsors) (sponsors[p] ??= []).push(s.n);
const cell = (t) => String(t).replace(/\|/g, "\\|");
const words = SCENES.reduce((n, s) => n + wordCount(spoken(s.say)), 0);
const md = `# Voice-over script

Written by \`node join.mjs\` from [scenes.mjs](scenes.mjs) and the parts in \`out/parts\`. Edit the words in \`scenes.mjs\`, not here.

The video is ${clock(total)} long. The script is ${words} words without the optional sentences, about ${clock(words / WORDS_PER_SECOND)} of speech at ${WORDS_PER_SECOND} words a second. A sentence in [brackets] is optional: say it if you are ahead.

| Scene | Start | End | On screen | Say |
|---|---|---|---|---|
${SCENES.map((s, i) => `| ${s.n}. ${s.slug} | ${clock(timeline[i].start)} (${timeline[i].start.toFixed(1)}s) | ${clock(timeline[i].end)} | ${cell(s.screen)} | ${cell(s.say)} |`).join("\n")}

## Which scenes name each sponsor

${Object.entries(sponsors).map(([p, ns]) => `- **${p}:** scenes ${ns.join(", ")}`).join("\n")}

## Sources

${SCENES.map((s) => `- Scene ${s.n}: ${{ live: "the deployed Worker and public explorers", replay: "the Worker run locally in simulation (the board says \"Simulated chains\", the caption bar says \"Replay\")", model: "the contracts page, a model that runs in the browser", card: "a title card" }[s.source]}`).join("\n")}
`;
writeFileSync(join(HERE, "VOICEOVER.md"), md);

console.log("");
for (const r of timeline) console.log(`  [scene ${String(r.n).padStart(2)}] ${r.start.toFixed(1).padStart(6)}s  ${clock(r.start)}  ${r.slug}${r.voice ? "  (voice)" : ""}`);
console.log(`\n  ${out}\n  ${clock(length)} (${length.toFixed(1)}s), ${v.codec_name} ${v.width}x${v.height} ${v.r_frame_rate} fps ${v.pix_fmt}, audio ${a?.codec_name ?? "none"}${voices.length ? ` with ${voices.length} voice file(s)` : " (silent)"}`);
if (problems.length) { console.log(`\n  PROBLEMS:\n  - ${problems.join("\n  - ")}`); process.exit(1); }

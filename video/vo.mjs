// The narration: print it, check recordings against the scenes, or generate a draft with ElevenLabs.
//   node vo.mjs script                    the words for each scene, with the time each has
//   node vo.mjs check                     which scenes have a voice file in vo/, and whether each fits
//   node vo.mjs elevenlabs [--scene 3,4] [--with-optional]
//                                         writes vo/NN-slug.mp3 for each scene (needs ELEVENLABS_API_KEY;
//                                         ELEVENLABS_VOICE_ID and ELEVENLABS_MODEL are optional)
//
// ETHGlobal's rule, as the team recorded it in .devdocs/plans/05-partner-prizes.md: "A person narrates: no
// synthetic voice". So a generated voice is for a timing draft. For the submission, record your own voice
// into the same file names (see README.md) and join again.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PARTS, VO, WORDS_PER_SECOND, clock, mediaSeconds, partName, spoken, voiceFile, wordCount } from "./lib.mjs";
import { SCENES } from "./scenes.mjs";

const argv = process.argv.slice(2);
const cmd = argv[0] ?? "script";
const withOptional = argv.includes("--with-optional");
const only = argv.includes("--scene") ? argv[argv.indexOf("--scene") + 1].split(",").map(Number) : null;
const scenes = SCENES.filter((s) => !only || only.includes(s.n));
const recorded = (s) => { const f = join(PARTS, `${partName(s)}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")).duration : null; };

if (cmd === "script") {
  for (const s of scenes) {
    const text = spoken(s.say, withOptional);
    const room = recorded(s);
    console.log(`\n[scene ${s.n}] ${s.slug}  ·  ${wordCount(text)} words, about ${(wordCount(text) / WORDS_PER_SECOND).toFixed(1)}s${room ? `, the scene is ${room.toFixed(1)}s` : ""}\n${text}`);
  }
} else if (cmd === "check") {
  let bad = 0;
  for (const s of scenes) {
    const f = voiceFile(s);
    const room = recorded(s);
    if (!f) { console.log(`  scene ${String(s.n).padStart(2)}  no voice file   (vo/${partName(s)}.m4a, .wav or .mp3)`); continue; }
    const len = mediaSeconds(f);
    const fits = room === null || len <= room + 0.15;
    if (!fits) bad++;
    console.log(`  scene ${String(s.n).padStart(2)}  ${len.toFixed(1)}s of voice, scene ${room?.toFixed(1) ?? "?"}s  ${fits ? "fits" : `TOO LONG: node record.mjs --scene ${s.n} stretches the scene to fit`}`);
  }
  process.exit(bad ? 1 : 0);
} else if (cmd === "elevenlabs") {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) { console.log("Set ELEVENLABS_API_KEY first."); process.exit(1); }
  const voice = process.env.ELEVENLABS_VOICE_ID ?? "JBFqnCBsd6RMkjVDRZzb";
  const model = process.env.ELEVENLABS_MODEL ?? "eleven_multilingual_v2";
  console.log("Note: ETHGlobal asks for a person's voice. Use these files to check timing, then record your own over them.\n");
  for (const s of scenes) {
    const text = spoken(s.say, withOptional);
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: model, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
    });
    if (!res.ok) { console.log(`  scene ${s.n} failed: ${res.status} ${(await res.text()).slice(0, 200)}`); process.exit(1); }
    const file = join(VO, `${partName(s)}.mp3`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    const len = mediaSeconds(file);
    const room = recorded(s);
    console.log(`  scene ${String(s.n).padStart(2)}  ${len.toFixed(1)}s  ${room !== null && len > room + 0.15 ? `longer than the scene (${room.toFixed(1)}s): node record.mjs --scene ${s.n}` : "fits"}`);
  }
  console.log(`\nNow: node join.mjs   (${clock(SCENES.reduce((n, s) => n + (recorded(s) ?? 0), 0))} of video)`);
} else {
  console.log("Commands: script, check, elevenlabs");
  process.exit(1);
}

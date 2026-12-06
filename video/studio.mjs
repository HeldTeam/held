// The voice-over studio: play each scene on its own, read its lines beside it, record a take, and save it
// where join.mjs looks for it (vo/NN-slug.wav).
//   node studio.mjs            -> http://localhost:4600   (STUDIO_PORT changes the port)
// It listens on this machine only. A take that is replaced or deleted is moved to vo/takes, never removed.
import { execFile } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { HERE, OUT, PARTS, VO, WORDS_PER_SECOND, mediaSeconds, partName, spoken, voiceFile, wordCount } from "./lib.mjs";
import { SCENES } from "./scenes.mjs";

const PORT = Number(process.env.STUDIO_PORT ?? 4600);
const VIDEO = join(OUT, "held-demo.mp4");
const TIMELINE = join(OUT, "timeline.json");
const TMP = join(OUT, ".studio");
const TAKES = join(VO, "takes");
const AUDIO = /\.(wav|m4a|mp3|aiff|aac|flac)$/i;
const TYPES = { ".wav": "audio/wav", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".aiff": "audio/aiff", ".aac": "audio/aac", ".flac": "audio/flac" };

const run = (cmd, args, opts = {}) => new Promise((resolve) => {
  execFile(cmd, args, { maxBuffer: 16e6, ...opts }, (err, stdout, stderr) => resolve({ ok: !err, out: `${stdout}${stderr}`.trim() }));
});

function state() {
  if (!existsSync(VIDEO) || !existsSync(TIMELINE)) return { error: "There is no video yet. Run: node record.mjs --all && node join.mjs" };
  const builtAt = statSync(VIDEO).mtimeMs;
  const timeline = JSON.parse(readFileSync(TIMELINE, "utf8"));
  const timed = new Map(timeline.scenes.map((s) => [s.n, s]));
  const scenes = SCENES.map((s) => {
    const t = timed.get(s.n);
    const file = voiceFile(s);
    const words = wordCount(spoken(s.say));
    return {
      n: s.n, slug: s.slug, name: partName(s), source: s.source, screen: s.screen, say: s.say, sponsors: s.sponsors,
      start: t?.start ?? null, end: t?.end ?? null, duration: t?.duration ?? null,
      words, speakSeconds: words / WORDS_PER_SECOND,
      take: file ? { file: file.slice(HERE.length + 1), seconds: mediaSeconds(file), savedAt: statSync(file).mtimeMs, inVideo: Boolean(t?.voice) && statSync(file).mtimeMs <= builtAt } : null,
      removedSinceBuild: !file && Boolean(t?.voice),
    };
  });
  const partsChanged = existsSync(PARTS) && readdirSync(PARTS).some((f) => f.endsWith(".json") && statSync(join(PARTS, f)).mtimeMs > builtAt);
  const full = existsSync(VO) ? readdirSync(VO).find((f) => /^full\./i.test(f) && AUDIO.test(f)) : undefined;
  return {
    total: timeline.total, builtAt, wordsPerSecond: WORDS_PER_SECOND, scenes,
    notInVideo: scenes.filter((s) => (s.take && !s.take.inVideo) || s.removedSinceBuild).map((s) => s.n),
    partsChanged, fullTake: full ? `vo/${full}` : null,
    notTimed: scenes.filter((s) => s.start === null).map((s) => s.n),
  };
}

/** Moves every voice file of a scene out of the way, so there is only ever one that join.mjs can pick. */
function archive(scene) {
  const base = partName(scene);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const moved = [];
  for (const f of existsSync(VO) ? readdirSync(VO) : []) {
    if (!AUDIO.test(f) || f.replace(AUDIO, "") !== base) continue;
    mkdirSync(TAKES, { recursive: true });
    const to = `${base}.${stamp}${extname(f).toLowerCase()}`;
    renameSync(join(VO, f), join(TAKES, to));
    moved.push(`vo/takes/${to}`);
  }
  return moved;
}

async function body(req, limit = 200e6) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error("That recording is too large."), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

async function saveTake(scene, req) {
  const data = await body(req);
  if (data.length < 1500) throw Object.assign(new Error("The recording came through empty. Check the microphone and record again."), { status: 400 });
  const type = String(req.headers["content-type"] ?? "");
  const ext = /mp4|m4a|aac/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : /wav/.test(type) ? "wav" : "webm";
  mkdirSync(TMP, { recursive: true });
  mkdirSync(VO, { recursive: true });
  const base = partName(scene);
  const raw = join(TMP, `${base}.upload.${ext}`);
  const wav = join(TMP, `${base}.wav`);
  writeFileSync(raw, data);
  // What the browser records (Opus in WebM, or AAC in MP4) becomes a 48 kHz mono WAV: nothing else is done to the sound.
  const made = await run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-vn", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", wav]);
  unlinkSync(raw);
  if (!made.ok || !existsSync(wav)) throw Object.assign(new Error(`ffmpeg could not read the recording. ${made.out.slice(0, 300)}`), { status: 500 });
  const seconds = mediaSeconds(wav);
  if (!(seconds > 0.2)) { unlinkSync(wav); throw Object.assign(new Error("The recording is shorter than a quarter of a second."), { status: 400 }); }
  const kept = archive(scene);
  renameSync(wav, join(VO, `${base}.wav`));
  return { file: `vo/${base}.wav`, seconds, kept };
}

function sendFile(req, res, file, type) {
  const size = statSync(file).size;
  const head = { "content-type": type, "accept-ranges": "bytes", "cache-control": "no-store" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) { res.writeHead(416, { "content-range": `bytes */${size}` }); res.end(); return; }
    res.writeHead(206, { ...head, "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 });
    if (req.method === "HEAD") { res.end(); return; }
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...head, "content-length": size });
  if (req.method === "HEAD") { res.end(); return; }
  createReadStream(file).pipe(res);
}

const json = (res, status, value) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(value));
};

let building = null;

const server = createServer(async (req, res) => {
  try {
    // This machine only: a page on another site must not be able to reach it, by name or by a rebound address.
    const hosts = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
    if (!hosts.includes(req.headers.host ?? "")) return json(res, 403, { error: "Open the studio at its localhost address." });
    const origin = req.headers.origin;
    if (origin && !hosts.some((h) => origin === `http://${h}`)) return json(res, 403, { error: "Requests from other sites are refused." });

    const url = new URL(req.url, `http://localhost:${PORT}`);
    const path = url.pathname;
    const read = req.method === "GET" || req.method === "HEAD";

    if (read && path === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      return res.end(readFileSync(join(HERE, "studio.html")));
    }
    if (read && path === "/api/state") return json(res, 200, state());
    if (read && path === "/video") {
      if (!existsSync(VIDEO)) return json(res, 404, { error: "There is no video yet." });
      return sendFile(req, res, VIDEO, "video/mp4");
    }

    const take = /^\/(?:api\/)?take\/(\d+)$/.exec(path);
    if (take) {
      const scene = SCENES.find((s) => s.n === Number(take[1]));
      if (!scene) return json(res, 404, { error: `There is no scene ${take[1]}.` });
      if (read) {
        const file = voiceFile(scene);
        if (!file) return json(res, 404, { error: "No take for this scene yet." });
        return sendFile(req, res, file, TYPES[extname(file).toLowerCase()] ?? "application/octet-stream");
      }
      if (req.method === "PUT") return json(res, 200, { ...(await saveTake(scene, req)), state: state() });
      if (req.method === "DELETE") return json(res, 200, { kept: archive(scene), state: state() });
    }

    if (req.method === "POST" && path === "/api/build") {
      // One build at a time: a second press waits for the first.
      building ??= run(process.execPath, ["join.mjs"], { cwd: HERE }).finally(() => { building = null; });
      const done = await building;
      return json(res, 200, { ok: done.ok, output: done.out, state: state() });
    }

    json(res, 404, { error: "Not found." });
  } catch (err) {
    if (!res.headersSent) json(res, err.status ?? 500, { error: String(err.message ?? err) });
    else res.end();
  }
});

server.on("error", (err) => {
  console.log(err.code === "EADDRINUSE" ? `Port ${PORT} is in use. Is the studio already open? Or: STUDIO_PORT=4601 node studio.mjs` : String(err));
  process.exit(1);
});
server.listen(PORT, "127.0.0.1", () => {
  const s = state();
  console.log(`\n  Voice-over studio: http://localhost:${PORT}\n`);
  if (s.error) console.log(`  ${s.error}\n`);
  else console.log(`  ${s.scenes.filter((x) => x.take).length} of ${s.scenes.length} scenes have a take. Takes are saved to ${VO}\n`);
});

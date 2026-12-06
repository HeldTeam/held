# The demo video, recorded by code

Playwright drives the real pages, a small overlay adds the captions and highlights, and ffmpeg joins the parts. Nothing is recorded by hand except the narrator's voice.

```sh
cd video
bun install && npx playwright install chromium   # once
node record.mjs --all                            # about 6 minutes: every scene, into out/parts
node join.mjs                                    # out/held-demo.mp4, out/sheet.png, VOICEOVER.md
```

It needs `ffmpeg`, and `backend/.dev.vars` with an Anthropic key if the replay scenes are to show Claude's own reasons (without one, pass `--rules` and the simulation decides by rule and says so).

## To change a scene and rebuild

Everything about a scene is in [scenes.mjs](scenes.mjs): its caption text, what is highlighted, how long each state holds, and the narration (`say`).

```sh
node record.mjs --scene 6        # re-record scene 6 only. The story before it is replayed off camera first.
node join.mjs                    # join all parts again
```

- `node record.mjs --scene 5,6,7` records several, `--from 8` records scene 8 to the end.
- Each scene prints where it starts in the finished video while it records, for example `[scene 4] 44.0s`.
- A scene lasts at least as long as its narration: the word count at 2.3 words a second, or the length of its voice file if there is one. So after changing `say`, record that scene again.
- `HELD_SHOTS=1 node record.mjs --scene 6` also saves a still at every hold into `out/shots`, which is the quick way to check a scene.
- To drop a scene, delete it from `SCENES`. To add one, copy a neighbour and give it the next number.

## What is live and what is a replay

The caption bar says which, in every frame.

| Source | Scenes | What it is |
|---|---|---|
| Live | 2, 3, 12, 13 | The deployed Worker at `held.olivemike.workers.dev`, reading ENS on Sepolia and the Hedera topic, and the public explorers showing the run of 6 December 2026 |
| Replay | 5 to 9, 11 | The same Worker run locally with `SIMULATE=1`: simulated chains, the same three bills the app is seeded with, short timings. The board's own "Simulated chains" tag is left visible. Claude makes the decisions for real. |
| Model | 10 | The contracts page, which runs in the browser |
| Card | 1, 4 | Title cards. The phone app cannot be driven by Playwright, so its moments are cards that quote its lines |

In the replay scenes the phone's part (set up, go quiet, approve, come back) is played by [lib.mjs](lib.mjs) through the same API the app uses, signing with a real P-256 key. The buttons on the board are pressed for real.

Task ids and transaction hashes in the replay are random on each take. The bills, amounts, helpers, bids and the order of events are the same every time.

## The voice

ETHGlobal's rule, as the team recorded it in the plan: a person narrates, no synthetic voice. So record your own. ElevenLabs is wired in for a timing draft.

**The studio (the quickest way to record your own voice, scene by scene).**

```sh
node studio.mjs       # then open http://localhost:4600 in Chrome or Safari
```

Pick a scene on the left. The picture plays in the middle, always silent, and the lines to say are on the right. Press **Record** (or `R`): after a count of three the scene plays and the microphone records, so a word said five seconds in lands five seconds into the scene. Press `R` again to stop and save. The take is written to `vo/NN-slug.wav` (48 kHz mono), which is where `join.mjs` looks. **Play with my take** plays it back against the picture, and **Build the video** runs `node join.mjs`.

- The words dim at 2.3 words a second while the scene plays. Keep up with them and the take fits.
- The dot beside a scene is green when its take fits and amber when it runs past the scene. For an amber one, record it again, or stretch the scene with `node record.mjs --scene N` and build.
- A take you replace or remove is moved to `vo/takes/`, never deleted.
- The studio listens on this machine only.

**Your own voice, from files you recorded elsewhere.** Read each scene's line from [VOICEOVER.md](VOICEOVER.md) into its own file and put it in `vo/`, named after the scene: `vo/01-title.m4a`, `vo/02-helpers-from-ens.m4a`, and so on (`.wav` and `.mp3` work too). Then:

```sh
node vo.mjs check     # says which takes are longer than their scene
node join.mjs         # lays each take at its scene's start
```

If a take is longer than its scene, `node record.mjs --scene N` records the scene again, stretched to fit the take.

**Your own voice in one take.** Play `out/held-demo.mp4` and narrate over it into one file, `vo/full.m4a`. `node join.mjs` lays it from 0:00.

**A draft with ElevenLabs.**

```sh
ELEVENLABS_API_KEY=... node vo.mjs elevenlabs     # writes vo/NN-slug.mp3 for every scene
node join.mjs
```

`ELEVENLABS_VOICE_ID` chooses the voice. `--scene 3,4` does only those. `--with-optional` includes the sentences in [brackets]. Replace the files with your own recordings before submitting.

`node join.mjs --no-voice` writes the silent version again.

## Files

| File | What |
|---|---|
| [scenes.mjs](scenes.mjs) | The scenes. The file to edit |
| [overlay.js](overlay.js) | The overlay injected into every page: caption bar, spotlight ring and label, dimming, zoom, the stamp, title cards |
| [lib.mjs](lib.mjs) | Starting the Worker in simulation, the phone's part of the story, and the helpers a scene calls |
| [record.mjs](record.mjs) | Records scenes at 1920×1080 (a 1440×810 layout drawn at 4/3 scale) |
| [join.mjs](join.mjs) | Joins the parts: H.264, 30 fps, yuv420p, faststart, AAC. Writes the timeline, the contact sheet and the voice-over script |
| [vo.mjs](vo.mjs) | Prints the narration, checks voice files, generates a draft |
| [studio.mjs](studio.mjs), [studio.html](studio.html) | The voice-over studio: play a scene, read its lines, record a take, save it into `vo/`, build |
| [VOICEOVER.md](VOICEOVER.md) | The voice-over table with the real times. Written by `join.mjs` |

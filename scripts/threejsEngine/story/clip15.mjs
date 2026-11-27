// THE FIRST TEST CLIP (15 s): script -> Director-style storyboard -> voice (ElevenLabs "roblox-story", sample B, via
// the live engine's own elevenVoice: word timings from ElevenLabs' alignment, long pauses trimmed, pace 1.2) -> the
// bible's deliberate silence -> a shot list -> a Three.js job -> render -> music (bed A, 14 LU under) -> checks.
//   node scripts/threejsEngine/story/clip15.mjs [--yes]   (--yes = buy the voice take, ~$0.05; without it a free
//   placeholder timing at the bible's 3.26 words/s is used so the whole pipeline can be tested for $0)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const V2 = path.join(ROOT, "scripts", "blockyWorlds", "v2");
const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const OUT = path.resolve(arg("out", path.join(ROOT, "reference", "blocky-worlds", "threejs", "clip15")));
fs.mkdirSync(OUT, { recursive: true });
const { STAGE_A } = await import(pathToFileURL(path.join(V2, "stageA.mjs")).href);
const SOLVED = JSON.parse(fs.readFileSync(path.join(V2, "stageA.solved.json"), "utf8"));
const BIBLE = JSON.parse(fs.readFileSync(path.join(ROOT, "reference", "blocky-worlds", "threejs", "bible", "measure.json"), "utf8"));

// ---------------------------------------------------------------- the script (the length budget: 15 s -> 47 words, 38-66)
const LINES = [
  "In this town, every house leaves its porch light on at dusk.",
  "You see, the light tells the street you're home.",
  "Mine flickered tonight.",
  "Then it went out.",
  "I stood on the sidewalk and stared at our dark door.",
  "And down the street, every other light went out too.",
];
const SILENCE_BEFORE_WORD = 24, SILENCE_S = 0.56;   // the bible's deliberate silence (0.50-0.72 s): before "Then"

// ---------------------------------------------------------------- the shots (word index ranges [a, b)); Blender units
const ME = STAGE_A.spots.pave_mid.at, LAMP = [1.9, 17.62, 5.2];   // stage_v2 ZV_LAMP_AT
const faceTo = (at, p) => (Math.atan2(p[0] - at[0], -(p[1] - at[1])) * 180) / Math.PI;
const cam = (n) => ({ loc: SOLVED[n].loc, tgt: SOLVED[n].tgt, lens: SOLVED[n].lens });
// a close-up that pushes in aims at the head's centre (pave_mid z 0.25 + 0.86 x 3.04 = 2.86), or the push carries the
// head out of the top (the frame-edge check found it)
const closeCam = (n) => ({ ...cam(n), tgt: [SOLVED[n].tgt[0], SOLVED[n].tgt[1], 2.8] });
const me = (camLoc, extra = {}) => ({ id: "me", at: ME, rot: faceTo(ME, camLoc), clips: [[0, "idle"]], faces: [[0, "neutral"]], blinkPhase: 0.9, ...extra });
const SHOTS = [
  { a: 0, b: 5, size: "wide", visual: "The street at dusk, every porch light on", cam: { ...STAGE_A.street_cam, move: "push_in" } },
  { a: 5, b: 12, size: "insert", visual: "Our porch light glowing by the door", cam: { loc: [4.2, 13.2, 4.6], tgt: LAMP, lens: 35, move: "push_in" } },
  { a: 12, b: 21, size: "medium", visual: "Me on the pavement, lit windows down the street", cam: { ...cam("street_dark"), tgt: [-5, 6.2, 3.2], move: "push_in", rate: 5 }, actor: (c) => me(c.loc) },
  { a: 21, b: 24, size: "insert", visual: "Our porch light flickers", cam: { loc: [3.4, 14.6, 4.9], tgt: LAMP, lens: 45, move: "handheld", shake: 0.03 } },
  { a: 24, b: 28, size: "close", visual: "Me close; behind me our porch light goes out; I'm shocked", cam: { ...closeCam("pave_close"), move: "push_in", rate: 5 }, actor: (c, w) => me(c.loc, { faces: [[0, "neutral"]], clips: [[0, "idle"], [w(27) - w(24), "shocked"]] }) },
  { a: 28, b: 34, size: "medium", visual: "Me from behind, facing our dark house", cam: { ...cam("back_to_house"), loc: [0.25, 2.6, 2.7], lens: 22, move: "tilt_up", rate: 0.35 }, actor: () => me([0, 20, 2]) },
  { a: 34, b: 39, size: "insert", visual: "Our dark front door", cam: { loc: [3.6, 7.4, 3.8], tgt: [0.4, 17.5, 3.9], lens: 26, move: "push_in" } },
  { a: 39, b: 46, size: "wide", visual: "Down the street, the lights go out one by one", cam: { loc: [-2, 3.5, 4.2], tgt: [-60, 9, 6], lens: 24, move: "push_in", rate: 6 } },
  { a: 46, b: 49, size: "close", visual: "Me close, scared, in the dark street", cam: { ...closeCam("pave_close"), move: "push_in" }, actor: (c) => me(c.loc, { clips: [[0, "scared"]] }) },
];

// ---------------------------------------------------------------- the voice + its timing
async function voice() {
  const vdir = path.join(OUT, "voice");
  if (has("yes") || fs.existsSync(path.join(vdir, "take.json"))) {
    const { elevenVoice, paceStats } = await import(pathToFileURL(path.join(ROOT, "scripts", "blockyWorlds", "engine", "voice", "eleven.mjs")).href);
    const { ROBLOX_STORY } = await import(pathToFileURL(path.join(ROOT, "supabase", "functions", "_shared", "blockyWorlds", "config.js")).href);
    const r = await elevenVoice({ lines: LINES, outDir: vdir, narrator: ROBLOX_STORY });
    return { wav: r.wav, words: r.words, paid: true, costUsd: r.costUsd, chars: r.chars, pace: paceStats(r.words) };
  }
  // free placeholder: the bible's pace, a 0.15 s gap after each sentence, a silent track
  const words = [], wps = BIBLE.narration.wordsPerSecondTalking.median;
  let t = 0;
  for (const w of LINES.join(" ").split(/\s+/)) { const d = 1 / wps; words.push({ word: w, start: +t.toFixed(3), end: +(t + d * 0.9).toFixed(3) }); t += d + (/[.!?]$/.test(w) ? 0.15 : 0); }
  const wav = path.join(OUT, "placeholder.wav");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", String(t + 1), wav]);
  return { wav, words, paid: false };
}
/** the bible's deliberate silence: SILENCE_S of quiet inserted before word k; later words move by it */
function addSilence(V, k, s) {
  const cutAt = +((V.words[k - 1].end + V.words[k].start) / 2).toFixed(3);
  const wav = path.join(OUT, "voice_paced.wav");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", V.wav, "-filter_complex",
    `[0:a]atrim=0:${cutAt},asetpts=PTS-STARTPTS[a];anullsrc=r=44100:cl=mono,atrim=0:${s}[q];[0:a]atrim=${cutAt},asetpts=PTS-STARTPTS[b];[a][q][b]concat=n=3:v=0:a=1[o]`,
    "-map", "[o]", "-ac", "1", "-ar", "44100", wav]);
  return { ...V, wav, words: V.words.map((w, i) => (i >= k ? { ...w, start: +(w.start + s).toFixed(3), end: +(w.end + s).toFixed(3) } : w)), silence: { beforeWord: k, at: cutAt, s } };
}

// ---------------------------------------------------------------- the music: bed A, 14 LU under the voice, -14 LUFS
async function mix(voiceWav, seconds, outWav) {
  const { makeBed, measure, OURS } = await import(pathToFileURL(path.join(ROOT, "scripts", "blockyWorlds", "blenderKit", "music.mjs")).href);
  const bed = path.join(OUT, "music_bedA.wav");
  await makeBed({ seconds, out: bed });
  const v = measure(voiceWav), b = measure(bed), gain = +(v.lufs - OURS.underVoiceDb - b.lufs).toFixed(2);
  const fc = [`[1:a]aformat=channel_layouts=stereo,volume=${gain}dB,afade=t=out:st=${(seconds - 0.3).toFixed(2)}:d=0.3,apad,atrim=0:${seconds.toFixed(2)}[bed]`,
    `[0:a]aformat=channel_layouts=stereo,apad,atrim=0:${seconds.toFixed(2)},asplit=2[v][sc]`,
    `[bed][sc]sidechaincompress=threshold=0.05:ratio=1.6:attack=30:release=400:makeup=1[duck]`,
    `[v][duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]`].join(";");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", voiceWav, "-i", bed, "-filter_complex", fc, "-map", "[a]", "-c:a", "pcm_s16le", outWav]);
  return { gainDb: gain, voiceLufs: v.lufs, bedLufs: b.lufs, underVoiceLu: OURS.underVoiceDb };
}

// ---------------------------------------------------------------- build
const t0 = Date.now();
let V = await voice();
V = addSilence(V, SILENCE_BEFORE_WORD, SILENCE_S);
const W = V.words, w = (i) => W[i].start;
const CUT = 0.03;   // the bible: cuts land 0.03 s after the word starts (median)
const END = +(W.at(-1).end + 0.6).toFixed(3);
const shots = SHOTS.map((s, k) => {
  const st = k === 0 ? 0 : +(w(s.a) + CUT).toFixed(3), en = k + 1 < SHOTS.length ? +(w(SHOTS[k + 1].a) + CUT).toFixed(3) : END;
  return { name: `s${k + 1}`, t0: st, t1: en, size: s.size, words: W.slice(s.a, s.b).map((x) => x.word).join(" "), visual: s.visual, cam: s.cam, actors: s.actor ? [s.actor(s.cam, w)] : [] };
});
// the light events, on the words: "flickered" -> flicker until "Then"; "out" (27) -> our house dark; "every" (43) -> the wave
const events = [{ t: w(22), kind: "flicker", house: 8, dur: w(24) - w(22) }, { t: w(27) + 0.05, kind: "off", house: 8 }, { t: w(43), kind: "wave_off", every: 0.09, skip: [8] }];
// the storyboard (the Director's scene shape: narration / visual / camera / seconds), so the Create studio can feed it
const storyboard = { title: "The porch light", scenes: shots.map((s, k) => ({ id: k + 1, narration: s.words, visual: s.visual, camera: `${s.size}, ${s.cam.move}${s.cam.rate ? ` ${s.cam.rate}` : ""}`, seconds: +(s.t1 - s.t0).toFixed(2) })) };
fs.writeFileSync(path.join(OUT, "storyboard.json"), JSON.stringify(storyboard, null, 1));
const C = "/reference/blocky-worlds/threejs/cast";
const job = { width: 1080, height: 1920, fps: 30, duration: END, assets: { me: { glb: `${C}/me.glb`, meta: `${C}/me.json` } }, set: { kind: "suburb", time: "dusk", events }, shots, words: W, captions: true };
fs.writeFileSync(path.join(OUT, "job.json"), JSON.stringify(job, null, 1));
const audio = path.join(OUT, "audio_mix.wav");
const M = await mix(V.wav, END, audio);
fs.writeFileSync(path.join(OUT, "voice.json"), JSON.stringify({ ...V, mix: M, buildS: (Date.now() - t0) / 1000 }, null, 1));
console.log(JSON.stringify({ paid: V.paid, costUsd: V.costUsd ?? 0, words: W.length, seconds: END, shots: shots.map((s) => `${s.name} ${(s.t1 - s.t0).toFixed(2)}s ${s.size}`), mix: M }, null, 1));

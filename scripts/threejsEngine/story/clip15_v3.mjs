// THE TEST CLIP, v3 (owner 2026-11-26): v2 + the engine upgrades (haze, selective bloom, auto motion blur, grade), smooth trees, the streetlight fix, a smaller over-the-shoulder head. v2 notes (2026-11-25): the same story and voice take as clip15, rebuilt on the engine's new
// rules: the visuals show what the words say (the lights really go out, one by one, on the words, ending dark), light
// states per shot (dusk -> night -> dark), the character acts (idle, blinks, gestures and faces from the words), shot
// variety (no setup twice in a row, <= 2 inserts per prop, varied angles), glossy eyes.
//   node scripts/threejsEngine/story/clip15_v2.mjs     (reuses clip15's paid voice take: $0)
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, voice, addSilence, mix, buildShots, storyboardOf, checkVariety } from "./pipeline.mjs";

const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "clip15_v3");
fs.mkdirSync(OUT, { recursive: true });
const V2 = path.join(ROOT, "scripts", "blockyWorlds", "v2");
const { STAGE_A } = await import(pathToFileURL(path.join(V2, "stageA.mjs")).href);
const SOLVED = JSON.parse(fs.readFileSync(path.join(V2, "stageA.solved.json"), "utf8"));
const LINES = [
  "In this town, every house leaves its porch light on at dusk.",
  "You see, the light tells the street you're home.",
  "Mine flickered tonight.",
  "Then it went out.",
  "I stood on the sidewalk and stared at our dark door.",
  "And down the street, every other light went out too.",
];
// the paid take of these exact lines lives in clip15/voice: copy it (never a second paid take)
const vdir = path.join(OUT, "voice");
if (!fs.existsSync(path.join(vdir, "take.json"))) { fs.mkdirSync(vdir, { recursive: true }); for (const f of ["take.json", "voice.mp3"]) fs.copyFileSync(path.join(ROOT, "reference", "blocky-worlds", "threejs", "clip15", "voice", f), path.join(vdir, f)); }
let V = await voice({ lines: LINES, dir: vdir });
V = addSilence(V, 24, 0.56, OUT);
const W = V.words, w = (i) => W[i].start;

const ME = STAGE_A.spots.pave_mid.at, LAMP = [1.9, 17.62, 5.2];
const faceTo = (at, p) => (Math.atan2(p[0] - at[0], -(p[1] - at[1])) * 180) / Math.PI;
const me = (look, more = {}) => ({ id: "me", at: ME, rot: faceTo(ME, look), clips: [[0, "idle"]], ...more });
const SHOTS = [
  { a: 0, b: 5, size: "wide", angle: "high", light: "lit", visual: "High over the street at dusk: every house with its porch light on",
    cam: { loc: [-22, -7, 13], tgt: [4, 16, 4], lens: 22, move: "push_in" } },
  { a: 5, b: 12, size: "insert", angle: "low", prop: "porch_lamp", light: "lit", visual: "Low angle up at our porch light, glowing beside the door",
    cam: { loc: [3.6, 13.6, 2.6], tgt: LAMP, lens: 32, move: "push_in" } },
  { a: 12, b: 21, size: "medium", angle: "eye", light: "lit", visual: "Me on the pavement in front of our lit house; I look back over my shoulder at the porch light, then smile at 'home'",
    cam: { loc: [3.4, 1.6, 2.7], tgt: [-0.6, 9.5, 3.0], lens: 26, move: "push_in", rate: 5 }, actor: ({ cam, w }) => me(cam.loc, { lookAt: LAMP, faces: [[0, "neutral"], [w(20), "happy"]], gestures: [[w(15) - 0.05, "look_over_shoulder", 0.9]] }), acting: false },   // "the light": a look back at our house; "home": a smile
  { a: 21, b: 24, size: "insert", angle: "high", prop: "porch_lamp", light: "lit", visual: "Our porch light flickers on and off",
    cam: { loc: [3.8, 15.0, 7.6], tgt: LAMP, lens: 42, move: "handheld", shake: 0.03 } },
  { a: 24, b: 28, size: "close", angle: "eye", light: "dimming", dimTo: 1, visual: "Me close; behind me our house goes dark on 'out'; I'm shocked, hands up",
    cam: { loc: SOLVED.pave_close.loc, tgt: [SOLVED.pave_close.tgt[0], SOLVED.pave_close.tgt[1], 2.8], lens: SOLVED.pave_close.lens, move: "push_in", rate: 5 }, actor: ({ cam }) => me(cam.loc) },
  { a: 28, b: 34, size: "medium", angle: "high", light: "night", visual: "From high and to the side: me standing alone on the night sidewalk, worried",
    cam: { loc: [-6.0, 3.0, 7.0], tgt: [0, 8, 1.7], lens: 30, move: "tilt_down", rate: 0.25 }, actor: () => me([-6, 3, 2], { baseFace: "worried" }) },
  { a: 34, b: 39, size: "medium", angle: "ots", light: "night", visual: "Over my shoulder: our front door, dark, no porch light",
    cam: { loc: [1.7, 1.6, 4.0], tgt: [-0.5, 17.6, 2.7], lens: 40, move: "push_in" }, actor: () => me([0, 20, 2], { baseFace: "worried" }), acting: false },
  { a: 39, b: 46, size: "wide", angle: "eye", light: "night", visual: "Down the street at night: the far street lights and windows go out one by one",
    cam: { loc: [-2, 3.5, 4.2], tgt: [-60, 9, 6], lens: 24, move: "push_in", rate: 6 } },
  { a: 46, b: 49, size: "medium", angle: "low", light: "dark", visual: "Low angle on me, scared; the street lights and windows behind me go out one by one and the street is dark",
    cam: { loc: [-4.5, 2.5, 0.9], tgt: [4, 10.5, 4], lens: 20, move: "push_in", rate: 5 }, actor: ({ cam, w }) => me(cam.loc, { faces: [[0, "scared"]], gestures: [[Math.max(0, w(48) - 0.1), "shiver", 0.9]] }), acting: false },
];
const shots = buildShots(SHOTS, W);
// the light events on the words: "flickered" (22) -> flicker until "Then"; "out" (27) -> our house dark; "every" (43)
// -> the lights go out one by one from us down the street, the last one on "out" (47); then all dark
const events = [
  { t: w(22), kind: "flicker", house: 8, dur: w(24) - w(22) },
  { t: w(27) + 0.05, kind: "off", house: 8 },
  { t: w(42), kind: "wave_off", until: w(46), dir: -1, skip: [8] },
  { t: w(46) + 0.4, kind: "wave_off", until: w(48) + 0.05, dir: 1, skip: [8], all: true },   // then the other way, behind me (shot 9), ending all dark   // nearest first: they go out one after another away from us, down the street
];
const variety = checkVariety(shots);
const END = shots.at(-1).t1;
fs.writeFileSync(path.join(OUT, "storyboard.json"), JSON.stringify(storyboardOf("The porch light", shots), null, 1));
const C = "/reference/blocky-worlds/threejs/cast";
const job = { width: 1080, height: 1920, fps: 30, duration: END, assets: { me: { glb: `${C}/me.glb`, meta: `${C}/me.json` } }, set: { kind: "suburb", time: "dusk", events }, shots, words: W, captions: true };
fs.writeFileSync(path.join(OUT, "job.json"), JSON.stringify(job, null, 1));
const M = await mix(V.wav, END, path.join(OUT, "audio_mix.wav"), OUT);
fs.writeFileSync(path.join(OUT, "voice.json"), JSON.stringify({ ...V, mix: M }, null, 1));
console.log(JSON.stringify({ seconds: END, variety, shots: shots.map((s) => `${s.name} ${(s.t1 - s.t0).toFixed(2)}s ${s.size}/${s.angle} ${s.light} | ${s.actors[0] ? `faces ${JSON.stringify(s.actors[0].faces)} gestures ${JSON.stringify(s.actors[0].gestures)}` : "-"}`) }, null, 1));

// THE STORY PIPELINE (shared by every clip): voice (the live engine's elevenVoice, "roblox-story" sample B) -> the
// bible's deliberate silence -> shots on word times (cut 0.03 s after a word starts) -> acting from the words ->
// variety check -> a Three.js job -> music (bed A, 14 LU under the voice, -14 LUFS).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { actingFor } from "../page/acting.js";
import { varietyCheck } from "./variety.mjs";
import { assertCastable } from "../page/blocked.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "..", "..", "..");
export const BIBLE = JSON.parse(fs.readFileSync(path.join(ROOT, "reference", "blocky-worlds", "threejs", "bible", "measure.json"), "utf8"));
const CUT = 0.03;

/** THE VOICE STEP (swappable, owner 2026-11-26). provider "local" (tests: Kokoro + whisper timing, $0) or "eleven"
 * (production: our ElevenLabs "roblox-story" voice). Either way an ElevenLabs take of the SAME text already in the
 * folder is reused for free; "eleven" buys a new take only with buy = true. ZYVO_VOICE overrides the provider. */
export async function voice({ lines, dir, buy = false, provider = process.env.ZYVO_VOICE ?? "local" }) {
  fs.mkdirSync(dir, { recursive: true });
  const take = path.join(dir, "take.json"), text = lines.map((l) => String(l).trim()).join("\n");
  const reuse = fs.existsSync(take) && JSON.parse(fs.readFileSync(take, "utf8")).text === text;
  if (!reuse && provider === "local") return localVoice({ lines, dir });
  if (!reuse && !buy) throw new Error(`no ElevenLabs take of this script in ${dir} (provider "eleven" needs buy = true)`);
  const { elevenVoice, paceStats } = await import(pathToFileURL(path.join(ROOT, "scripts", "blockyWorlds", "engine", "voice", "eleven.mjs")).href);
  const { ROBLOX_STORY } = await import(pathToFileURL(path.join(ROOT, "supabase", "functions", "_shared", "blockyWorlds", "config.js")).href);
  const r = await elevenVoice({ lines, outDir: dir, narrator: ROBLOX_STORY });
  return { wav: r.wav, words: r.words, costUsd: r.costUsd, pace: paceStats(r.words) };
}
/** the free local voice (story/voiceLocal.py): same shape as elevenVoice's result */
export function localVoice({ lines, dir, voiceName = "am_liam", speed = 1.15 }) {
  const lj = path.join(dir, "lines.json");
  fs.writeFileSync(lj, JSON.stringify(lines));
  const words = path.join(dir, "words.json"), local = path.join(dir, "take_local.json");
  const same = fs.existsSync(local) && JSON.parse(fs.readFileSync(local, "utf8")).text === lines.join("\n") && fs.existsSync(words);
  if (!same) execFileSync("python", [path.join(HERE, "voiceLocal.py"), lj, dir, "--voice", voiceName, "--speed", String(speed)], { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
  return { wav: path.join(dir, "voice.wav"), words: JSON.parse(fs.readFileSync(words, "utf8")), costUsd: 0, provider: `local:${voiceName}`, take: JSON.parse(fs.readFileSync(local, "utf8")) };
}
/** a deliberate silence of s seconds before word k (the bible: 0.50-0.72 s); later words move */
export function addSilence(V, k, s, out) {
  const cutAt = +((V.words[k - 1].end + V.words[k].start) / 2).toFixed(3), wav = path.join(out, "voice_paced.wav");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", V.wav, "-filter_complex",
    `[0:a]atrim=0:${cutAt},asetpts=PTS-STARTPTS[a];anullsrc=r=44100:cl=mono,atrim=0:${s}[q];[0:a]atrim=${cutAt},asetpts=PTS-STARTPTS[b];[a][q][b]concat=n=3:v=0:a=1[o]`,
    "-map", "[o]", "-ac", "1", "-ar", "44100", wav]);
  return { ...V, wav, words: V.words.map((w, i) => (i >= k ? { ...w, start: +(w.start + s).toFixed(3), end: +(w.end + s).toFixed(3) } : w)), silence: { beforeWord: k, at: cutAt, s } };
}
export async function mix(voiceWav, seconds, outWav, out) {
  const { makeBed, measure, OURS } = await import(pathToFileURL(path.join(ROOT, "scripts", "blockyWorlds", "blenderKit", "music.mjs")).href);
  const bed = path.join(out, "music_bedA.wav");
  await makeBed({ seconds, out: bed });
  const v = measure(voiceWav), b = measure(bed), gain = +(v.lufs - OURS.underVoiceDb - b.lufs).toFixed(2);
  const fc = [`[1:a]aformat=channel_layouts=stereo,volume=${gain}dB,afade=t=out:st=${(seconds - 0.3).toFixed(2)}:d=0.3,apad,atrim=0:${seconds.toFixed(2)}[bed]`,
    `[0:a]aformat=channel_layouts=stereo,apad,atrim=0:${seconds.toFixed(2)},asplit=2[v][sc]`,
    `[bed][sc]sidechaincompress=threshold=0.05:ratio=1.6:attack=30:release=400:makeup=1[duck]`,
    `[v][duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]`].join(";");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", voiceWav, "-i", bed, "-filter_complex", fc, "-map", "[a]", "-c:a", "pcm_s16le", outWav]);
  return { gainDb: gain, voiceLufs: v.lufs, bedLufs: b.lufs, underVoiceLu: OURS.underVoiceDb };
}

/** shots on the words: SHOTS = [{a, b, size, visual, cam, light, prop, angle, actor: (ctx) => spec | null, acting}] */
export function buildShots(SHOTS, W, { tail = 0.6 } = {}) {
  const w = (i) => W[i].start, END = +(W.at(-1).end + tail).toFixed(3);
  return SHOTS.map((s, k) => {
    const t0 = k === 0 ? 0 : +(w(s.a) + CUT).toFixed(3), t1 = k + 1 < SHOTS.length ? +(w(SHOTS[k + 1].a) + CUT).toFixed(3) : END;
    const sw = W.slice(s.a, s.b).map((x) => ({ word: x.word, t: +(x.start - t0).toFixed(3) }));
    const actors = [];
    if (s.actor) {
      const base = s.actor({ w: (i) => w(i) - t0, cam: s.cam });
      assertCastable(base.asset ?? base.id);   // a blocked character (the critter) never reaches a story
      const auto = s.acting === false ? { faces: base.faces ?? [[0, base.baseFace ?? "neutral"]], gestures: [] } : actingFor(sw, { size: s.size, base: base.baseFace ?? "neutral" });
      actors.push({ ...base, faces: base.faces ?? auto.faces, gestures: [...(base.gestures ?? []), ...auto.gestures] });
    }
    return { name: `s${k + 1}`, t0, t1, size: s.size, angle: s.angle, prop: s.prop, light: s.light ?? "lit", dimTo: s.dimTo, words: sw.map((x) => x.word).join(" "), visual: s.visual, cam: s.cam, actors };
  });
}
export function storyboardOf(title, shots) {
  return { title, scenes: shots.map((s, k) => ({ id: k + 1, narration: s.words, visual: s.visual, camera: `${s.size}, ${s.angle ?? ""} ${s.cam.move}`.replace(/\s+/g, " "), seconds: +(s.t1 - s.t0).toFixed(2), light: s.light })) };
}
export const checkVariety = (shots) => varietyCheck(shots, BIBLE);

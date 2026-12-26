// IN THIS TOWN ON GEMINI (owner 2026-12-16): the narration made by Gemini TTS (voiceConfig.js "in-this-town": Flash,
// the owner's Voice Design voice, one style), written as the SAME take files the ElevenLabs path writes (outDir/voice.mp3
// + outDir/take.json { text, spoken:[{ w, s, e }], costUsd ... }), so pace.mjs, tighten.mjs and the mix run unchanged.
//   * one call when the script is <= 3,500 characters (a 60-120 s story is ~1,000-2,900: no seam at all); longer ->
//     pieces of whole lines, each levelled to the same loudness, joined exactly like the ElevenLabs chunks (trimmed to
//     the words, a 0.25 s gap the pace step trims, 6 ms fades: joinChunks)
//   * loudness: each piece levelled to the raw ElevenLabs roblox-story level (matchLufs, -16 LUFS) before the mix
//   * pitch: raised pitchSemitones (owner 2026-12-16: +3), formants kept, length unchanged (ffmpeg rubberband; without it
//     asetrate + atempo, same length); then the usual pace step (pause cuts + 1.25x) runs on it
//   * word timings: ElevenLabs forced alignment ($0.20 per audio hour), else OpenAI Whisper ($0.36), on our own words
//   * a short hiccup is tried again (3 s, 12 s) before anything falls back
//   * cost: check(worstUsd) before every paid call, book(key, usd) after it ("voice_gemini" / "voice_align")
//   * ANY problem (refused, no key, a cut ending, alignment failed) throws: the caller falls back to ElevenLabs
//   geminiTake({ lines, outDir, geminiKey, elevenKey, voice, check, book, log }) -> chunkedVoice's shape + { gemini }
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { geminiSpeak, timeWords, withRetry, levelWav, geminiCost, spokenTextProblems, WHISPER_USD_PER_SECOND } from "../../../supabase/functions/_shared/voice/provider.js";
import { VOICE_CONFIG } from "../../../supabase/functions/_shared/voice/voiceConfig.js";
import { CHUNK, chunkLines, chunkEndProblem, joinChunks } from "./voiceChunks.mjs";

export const GEMINI_TAKE = Object.freeze({ maxChars: 3500, matchLufs: -16, slowestCharsPerSec: 8 });
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString()) || 0;
const textOf = (l) => String(l?.text ?? l ?? "").trim();

/** In This Town's Gemini voice from the config, or null when the template is not on Gemini */
export function townGeminiVoice(config = VOICE_CONFIG) {
  const t = config["in-this-town"];
  if (t?.active !== "gemini" || !t.gemini?.voice || /PASTE/.test(t.gemini.voice)) return null;
  return { provider: "gemini", model: t.gemini.model, voice: t.gemini.voice, style: t.gemini.style ?? "", matchLufs: t.gemini.matchLufs ?? GEMINI_TAKE.matchLufs, pitchSemitones: Number(t.gemini.pitchSemitones) || 0 };
}

/** raise (or lower) a WAV file's pitch in place by `semitones`, keeping its length: rubberband (formants kept), else asetrate */
export function pitchFile(file, semitones, { ff = FF, log = () => {} } = {}) {
  if (!semitones) return "none";
  const k = Math.pow(2, semitones / 12), tmp = `${file}.pitch.wav`;
  const run = (af) => execFileSync(ff, ["-v", "error", "-y", "-i", file, "-af", af, "-ac", "1", "-c:a", "pcm_s16le", tmp], { stdio: ["ignore", "ignore", "pipe"] });
  let how = "rubberband";
  try { run(`rubberband=pitch=${k.toFixed(5)}:formant=preserved`); }
  catch (e) {
    how = "asetrate";
    log(`voice pitch: rubberband unavailable (${String(e?.message ?? e).slice(0, 80)}): asetrate instead`);
    const rate = wavRate(file);
    run(`asetrate=${Math.round(rate * k)},aresample=${rate},atempo=${(1 / k).toFixed(5)}`);
  }
  fs.renameSync(tmp, file);
  return how;
}
const FF = process.env.FFMPEG ?? "ffmpeg";
function wavRate(file) { const b = fs.readFileSync(file); return b.readUInt32LE(24) || 24000;
}

/** the worst a piece can cost (slow speech, the 2027 price): checked against the caps before the call */
export function worstPieceUsd(chars, model, G = GEMINI_TAKE) {
  const seconds = Math.max(5, chars / G.slowestCharsPerSec);
  return +(geminiCost({ model, seconds }).usdFrom2027 + seconds * WHISPER_USD_PER_SECOND).toFixed(5);
}

export async function geminiTake({ lines, outDir, geminiKey, elevenKey, openaiKey = null, voice, G = GEMINI_TAKE, check = () => {}, book = () => {}, log = () => {},
  speak = geminiSpeak, align = timeWords, sleep = undefined, pitch = pitchFile, endProblem = chunkEndProblem, join = joinChunks, duration = probe }) {
  if (!geminiKey) throw new Error("GEMINI_KEY missing");
  if (!elevenKey && !openaiKey) throw new Error("ELEVENLABS_KEY and OPENAI_API_KEY missing (word timings)");
  if (!voice?.voice) throw new Error("no Gemini voice");
  const groups = chunkLines(lines, { ...CHUNK, maxChars: G.maxChars, partBreakMin: Infinity });
  if (!groups.length) throw new Error("the script has no lines to read");
  const all = lines.map(textOf).filter(Boolean).join("\n");
  const bad = spokenTextProblems(all);
  if (bad.length) throw new Error(`the script cannot go to Gemini as is: ${bad.join("; ")}`);
  const cdir = path.join(outDir, "chunks");
  fs.mkdirSync(cdir, { recursive: true });
  const target = Number.isFinite(voice.matchLufs) ? voice.matchLufs : G.matchLufs;
  const chunks = [], stats = { seconds: 0, tokens: 0, usd: 0, usdFrom2027: 0, alignUsd: 0, levels: [] };
  for (let k = 0; k < groups.length; k++) {
    const text = groups[k].map((i) => textOf(lines[i])).join("\n");
    check(worstPieceUsd(text.length, voice.model, G));
    const r = await withRetry(() => speak({ apiKey: geminiKey, text, voice: voice.voice, style: voice.style, model: voice.model }), { sleep, log });
    stats.seconds += r.seconds; stats.tokens += r.tokens; stats.usd += r.usd; stats.usdFrom2027 += r.usdFrom2027;
    book("voice_gemini", r.usd);
    const lv = levelWav(r.wav, target);
    stats.levels.push({ before: lv.before, gainDb: lv.gainDb });
    stats.pitch = voice.pitchSemitones || 0;
    const file = path.join(cdir, `g${String(k).padStart(2, "0")}.wav`);
    fs.writeFileSync(file, lv.wav);
    const pitched = voice.pitchSemitones ? pitch(file, voice.pitchSemitones, { log }) : "none";
    const a = await align({ elevenKey, openaiKey, log, audio: fs.readFileSync(file), text, seconds: r.seconds, mime: "audio/wav" });
    stats.alignUsd += a.usd;
    book("voice_align", a.usd);
    const dur = duration(file) || r.seconds;
    const problem = endProblem({ file, words: a.words, duration: dur });
    if (problem) throw new Error(`Gemini piece ${k + 1}/${groups.length} came out cut (${problem})`);
    chunks.push({ lines: groups[k], chars: text.length, file, spoken: a.words, duration: dur, model: voice.model, cut: 0, problem: null, tries: [{ model: voice.model }] });
    log(`voice piece ${k + 1}/${groups.length} (Gemini ${voice.model}, ${voice.voice}): ${r.seconds.toFixed(1)} s, ${r.tokens} tokens, $${r.usd.toFixed(5)} + timing $${a.usd.toFixed(5)}${a.by ? ` (${a.by})` : ""}, level ${lv.before} LUFS ${lv.gainDb >= 0 ? "+" : ""}${lv.gainDb} dB, pitch ${pitched}${voice.pitchSemitones ? ` +${voice.pitchSemitones} st` : ""}`);
  }
  const joined = join({ chunks, outDir, C: CHUNK });
  const costUsd = +(stats.usd + stats.alignUsd).toFixed(5);
  const take = { text: all, spoken: joined.spoken, costUsd, billedChars: 0, chars: all.length, provider: "gemini", voice: voice.voice, voiceId: voice.voice, model: voice.model, style: voice.style,
    audioSeconds: +stats.seconds.toFixed(2), tokens: stats.tokens, geminiUsd: +stats.usd.toFixed(5), geminiUsdFrom2027: +stats.usdFrom2027.toFixed(5), alignUsd: +stats.alignUsd.toFixed(5),
    matchLufs: target, pitchSemitones: voice.pitchSemitones || 0, levels: stats.levels, chunked: chunks.map((c) => ({ lines: c.lines, chars: c.chars, model: c.model, cut: 0, tries: 1 })), at: new Date().toISOString() };
  fs.writeFileSync(path.join(outDir, "take.json"), JSON.stringify(take, null, 1));
  return {
    chunks: chunks.map((c) => ({ lines: c.lines, chars: c.chars, model: c.model, cut: 0, problem: null, tries: c.tries })),
    costUsd, retakes: 0, fallbacks: 0, cut: 0,
    gemini: { model: voice.model, voice: voice.voice, audioSeconds: take.audioSeconds, tokens: take.tokens, usd: take.geminiUsd, usdFrom2027: take.geminiUsdFrom2027, alignUsd: take.alignUsd, pieces: chunks.length, levels: stats.levels },
  };
}

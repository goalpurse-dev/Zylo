// In This Town on Gemini (owner 2026-12-16): the take files, the split + join, the owner gate, the ElevenLabs fallback.
// Free: every paid call is a fake.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { wavFrom, loudnessLufs, pcmOf } from "../supabase/functions/_shared/voice/provider.js";
import { VOICE_CONFIG } from "../supabase/functions/_shared/voice/voiceConfig.js";
import { geminiTake, townGeminiVoice, worstPieceUsd, GEMINI_TAKE, pitchFile } from "../scripts/blockyWorlds/studio/geminiVoice.mjs";
import { geminiGate } from "../scripts/blockyWorlds/studioWorker/geminiGate.mjs";
import { COST_KEYS } from "../scripts/blockyWorlds/studioWorker/runner.mjs";

const tone = (seconds, amp, rate = 24000) => {
  const n = Math.round(seconds * rate), pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = Math.round(amp * 32767 * Math.sin((2 * Math.PI * 300 * i) / rate));
  return wavFrom(pcm, rate);
};
// a fake Gemini: ~15 characters a second, quiet (-35 LUFS-ish), $9 / 1M tokens
const fakeSpeak = (calls) => async ({ text, voice, style, model }) => {
  calls.push({ text, voice, style, model });
  const seconds = Math.max(1, text.length / 15);
  return { wav: tone(seconds, 0.02), seconds, tokens: Math.round(seconds * 25), usd: +(seconds * 25 * 9e-6).toFixed(6), usdFrom2027: +(seconds * 25 * 18e-6).toFixed(6), model, voice };
};
// a fake alignment: the words spread over the audio
const fakeAlign = async ({ text, seconds }) => {
  const w = text.split(/\s+/).filter(Boolean), step = (seconds - 0.2) / w.length;
  return { words: w.map((x, i) => ({ w: x, s: +(0.1 + i * step).toFixed(3), e: +(0.1 + (i + 0.9) * step).toFixed(3) })), usd: +(seconds * 0.2 / 3600).toFixed(6) };
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "town-gemini-"));
const line = (n) => ({ text: `Line ${n}: the mayor of the town said the bridge was fine, and then the bridge was not fine at all.` });

test("config -> the voice spec: Flash, the owner's voice, the style, levelled to the ElevenLabs level", () => {
  const v = townGeminiVoice();
  assert.deepEqual(v, { provider: "gemini", model: "gemini-3.8-flash-tts", voice: "voice_0o3l0o0jsood", style: "fun, lively young storyteller, quick pace, consistent tone and volume", matchLufs: -16, pitchSemitones: 3 });
  assert.equal(townGeminiVoice({ ...VOICE_CONFIG, "in-this-town": { ...VOICE_CONFIG["in-this-town"], active: "current" } }), null);
  assert.ok(worstPieceUsd(2000, v.model) < 0.15); // 250 s at the 2027 price: the cap check's worst case
  assert.equal(COST_KEYS.voice_gemini.provider, "google");
});

test("a 60-120 s story (<= 3,500 characters) is ONE Gemini call: no seam; take.json + voice.mp3 in the pace step's format", async () => {
  const dir = tmp(), calls = [], booked = [], checked = [];
  const lines = Array.from({ length: 24 }, (_, i) => line(i + 1)); // ~2,400 characters ~ a 120 s story
  const r = await geminiTake({ lines, outDir: dir, geminiKey: "g", elevenKey: "e", voice: townGeminiVoice(), speak: fakeSpeak(calls), align: fakeAlign,
    endProblem: () => null, check: (u) => checked.push(u), book: (k, u) => booked.push([k, u]) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].style, townGeminiVoice().style);
  assert.equal(r.gemini.pieces, 1);
  const take = JSON.parse(fs.readFileSync(path.join(dir, "take.json"), "utf8"));
  assert.equal(take.provider, "gemini");
  assert.equal(take.spoken.length, lines.map((l) => l.text).join(" ").split(/\s+/).length);
  assert.ok(take.spoken.every((w, i) => w.e > w.s && (i === 0 || w.s >= take.spoken[i - 1].s)));
  assert.ok(fs.existsSync(path.join(dir, "voice.mp3")));
  assert.deepEqual(booked.map((b) => b[0]), ["voice_gemini", "voice_align"]);
  assert.ok(checked[0] >= r.gemini.usd);
  // levelled to -16 LUFS before the mix (the fake is ~-37)
  const lv = loudnessLufs(...Object.values(pcmOf(fs.readFileSync(path.join(dir, "chunks", "g00.wav")))));
  assert.ok(Math.abs(lv - -16) < 0.6, `level ${lv}`);
});

test("a longer story is split at line boundaries, every piece levelled the same, joined in order with the timings shifted", async () => {
  const dir = tmp(), calls = [];
  const lines = Array.from({ length: 50 }, (_, i) => line(i + 1)); // ~5,000 characters
  const r = await geminiTake({ lines, outDir: dir, geminiKey: "g", elevenKey: "e", voice: townGeminiVoice(), speak: fakeSpeak(calls), align: fakeAlign, endProblem: () => null });
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.text.length <= GEMINI_TAKE.maxChars));
  assert.equal(calls.map((c) => c.text).join("\n"), lines.map((l) => l.text).join("\n"));
  assert.ok(Math.abs(r.gemini.levels[0].before + r.gemini.levels[0].gainDb - (r.gemini.levels[1].before + r.gemini.levels[1].gainDb)) < 0.2);
  const take = JSON.parse(fs.readFileSync(path.join(dir, "take.json"), "utf8"));
  const k = take.spoken.findIndex((w) => w.w === "51:") ; assert.equal(k, -1);
  for (let i = 1; i < take.spoken.length; i++) assert.ok(take.spoken[i].s >= take.spoken[i - 1].e - 1e-6, `word ${i} goes back in time`);
  const gaps = take.spoken.slice(1).map((w, i) => w.s - take.spoken[i].e);
  assert.ok(Math.max(...gaps) < 0.6, `largest gap ${Math.max(...gaps)}`); // the seam is a normal pause the pace step trims
});

test("any problem throws (the caller falls back to ElevenLabs): no key, a refused call, a cut ending, bracket directions", async () => {
  const dir = tmp(), v = townGeminiVoice(), lines = [line(1)];
  await assert.rejects(geminiTake({ lines, outDir: dir, geminiKey: "", elevenKey: "e", voice: v }), /GEMINI_KEY/);
  await assert.rejects(geminiTake({ lines, outDir: dir, geminiKey: "g", elevenKey: "e", voice: v, speak: async () => { throw new Error("429 free tier"); }, align: fakeAlign }), /429/);
  await assert.rejects(geminiTake({ lines, outDir: dir, geminiKey: "g", elevenKey: "e", voice: v, speak: fakeSpeak([]), align: fakeAlign, endProblem: () => "the last word is silent" }), /cut/);
  await assert.rejects(geminiTake({ lines: [{ text: "[whispers] hello" }], outDir: dir, geminiKey: "g", elevenKey: "e", voice: v, speak: fakeSpeak([]), align: fakeAlign }), /cannot go to Gemini/);
});

test("the worker gate: owner only by default, fails closed, off switch, needs the key", async () => {
  const users = { own: { id: "own", email: "owner@example.com", email_confirmed_at: "2026-01-01" }, other: { id: "other", email: "someone@example.com", email_confirmed_at: "2026-01-01" } };
  const admin = { auth: { admin: { getUserById: async (id) => { if (id === "boom") throw new Error("down"); return { data: { user: users[id] ?? null } }; } } } };
  const env = { BLOCKY_WORLDS_OWNER_EMAILS: "owner@example.com" };
  const g = geminiGate({ geminiKey: "g", env, admin });
  assert.equal((await g("own"))?.voice, "voice_0o3l0o0jsood");
  assert.equal(await g("other"), null);
  assert.equal(await g("boom"), null);
  assert.equal(await g(null), null);
  assert.equal(await geminiGate({ geminiKey: "g", env: { ...env, GEMINI_TTS_ACCESS: "off" }, admin })("own"), null);
  assert.equal(await geminiGate({ geminiKey: null, env, admin })("own"), null);
  assert.equal((await geminiGate({ geminiKey: "g", env: { ...env, GEMINI_TTS_ACCESS: "all" }, admin })("other"))?.provider, "gemini");
});

test("steps.voice: Gemini for the owner; a Gemini failure falls back to the ElevenLabs chunks; others never touch Gemini", async () => {
  const { makeSteps } = await import("../scripts/blockyWorlds/studioWorker/steps.mjs");
  const script = { lines: [line(1), line(2)] };
  const L = { costs: {}, check() {}, add(k, u) { this.costs[k] = (this.costs[k] ?? 0) + u; }, log(x) { L.last = x; } };
  const used = [];
  const elevenFake = async ({ lines, outDir }) => { used.push("eleven"); return fakeTakeFiles(lines, outDir); };
  const geminiFake = (fail) => async ({ lines, outDir, voice }) => { used.push("gemini"); if (fail) throw new Error("429"); const r = await fakeTakeFiles(lines, outDir); return { ...r, gemini: { model: voice.model, voice: voice.voice, audioSeconds: 6, tokens: 150, usd: 0.00135, alignUsd: 0.0003 } }; };
  const run = async (fail, userId) => {
    const dir = tmp();
    const steps = makeSteps({ anthropicKey: "a", elevenKey: "e", geminiKey: "g", geminiFor: async (id) => (id === "own" ? townGeminiVoice() : null), deps: { chunkedVoice: elevenFake, geminiTake: geminiFake(fail) } });
    return steps.voice({ script, dir, L, run: { user_id: userId } });
  };
  used.length = 0; await run(false, "own"); assert.deepEqual(used, ["gemini"]); assert.equal(L.last.provider, "gemini");
  used.length = 0; await run(true, "own"); assert.deepEqual(used, ["gemini", "eleven"]); assert.equal(L.last.provider, "elevenlabs");
  used.length = 0; await run(false, "other"); assert.deepEqual(used, ["eleven"]);
});

// a real (silent-ish tone) take in the shared format, so processTake / tighten run for real
async function fakeTakeFiles(lines, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const text = lines.map((l) => l.text).join("\n"), words = text.split(/\s+/);
  const seconds = words.length * 0.3 + 0.4;
  const wavFile = path.join(outDir, "raw.wav");
  fs.writeFileSync(wavFile, tone(seconds, 0.2));
  const { execFileSync } = await import("node:child_process");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wavFile, "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "128k", path.join(outDir, "voice.mp3")]);
  const spoken = words.map((w, i) => ({ w, s: +(0.2 + i * 0.3).toFixed(3), e: +(0.2 + i * 0.3 + 0.25).toFixed(3) }));
  fs.writeFileSync(path.join(outDir, "take.json"), JSON.stringify({ text, spoken, costUsd: 0 }));
  return { chunks: [{ lines: [0, 1], chars: text.length, model: "x", cut: 0, problem: null, tries: [{}] }], costUsd: 0, retakes: 0, fallbacks: 0, cut: 0 };
}

test("the pitch step: +3 semitones, the same length (the word timings hold); a take carries it", async () => {
  const dir = tmp(), f = path.join(dir, "t.wav");
  fs.writeFileSync(f, tone(2, 0.3));
  const zc = (file) => { const { pcm } = pcmOf(fs.readFileSync(file)); let n = 0; for (let i = 1; i < pcm.length; i++) if ((pcm[i - 1] < 0) !== (pcm[i] < 0)) n++; return { n, len: pcm.length }; };
  const before = zc(f);
  const how = pitchFile(f, 3);
  const after = zc(f);
  assert.ok(["rubberband", "asetrate"].includes(how));
  assert.ok(Math.abs(after.len - before.len) / before.len < 0.01, `length ${before.len} -> ${after.len}`);
  const ratio = after.n / before.n;
  assert.ok(Math.abs(ratio - Math.pow(2, 3 / 12)) < 0.04, `pitch ratio ${ratio}`);
  const used = [];
  const out = tmp();
  await geminiTake({ lines: [line(1)], outDir: out, geminiKey: "g", elevenKey: "e", voice: townGeminiVoice(), speak: fakeSpeak([]), align: fakeAlign, endProblem: () => null, pitch: (file, st) => { used.push(st); return "fake"; } });
  assert.deepEqual(used, [3]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, "take.json"), "utf8")).pitchSemitones, 3);
});

import test from "node:test";
import assert from "node:assert/strict";
import { VOICE_CONFIG, voiceConfigProblems, GEMINI_MODELS, geminiChoices } from "../supabase/functions/_shared/voice/voiceConfig.js";
import { wavInfo, geminiCost, spokenTextProblems, choose, speak, geminiAccessMode, forcedAlignWords, tokenTimes, elevenAlignmentFrom, loudnessLufs, levelWav, pcmOf, wavFrom, joinWavs, chunkText, restClient, geminiSpeakLong } from "../supabase/functions/_shared/voice/provider.js";
import { geminiForUser } from "../supabase/functions/_shared/voice/access.js";
import { alignmentWords as cutawayWords } from "../supabase/functions/_shared/cutaway/voice.js";
import { alignmentToWords } from "../supabase/functions/_shared/ttsAlignment.ts";
import { cleanClipOptions, clippingTemplate, geminiStoryVoices, geminiStoryVoice } from "../supabase/functions/_shared/clipping/config.js";
import { jobFor } from "../supabase/functions/_shared/cutaway/jobs.js";
import { layoutTake } from "../scripts/clipping/geminiVoice.mjs";

function wav(seconds, rate = 24000, amp = 0) {
  const n = Math.round(seconds * rate), pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = Math.round(amp * 32767 * Math.sin((2 * Math.PI * 1000 * i) / rate));
  return wavFrom(pcm, rate);
}
const fakeClient = (seconds, fail = false) => ({
  calls: 0,
  interactions: { create: async (req) => { if (fail) throw new Error("503"); fakeClient.last = req; fakeClient.n = (fakeClient.n ?? 0) + 1; return { output_audio: { data: Buffer.from(wav(seconds)).toString("base64") } }; } },
});
const onGemini = (key) => ({ ...VOICE_CONFIG, [key]: { ...VOICE_CONFIG[key], active: "gemini", gemini: { ...VOICE_CONFIG[key].gemini, voice: "kore", style: "slow, scary whisper" } } });

test("config: the owner's picks of 2026-12-15", () => {
  assert.deepEqual(voiceConfigProblems(), []);
  assert.deepEqual([VOICE_CONFIG.cutaway.active, VOICE_CONFIG.cutaway.gemini.voice, VOICE_CONFIG.cutaway.gemini.model], ["gemini", "iapetus", GEMINI_MODELS.lite]);
  assert.deepEqual([VOICE_CONFIG["long-form"].active, VOICE_CONFIG["long-form"].gemini.voice, VOICE_CONFIG["long-form"].gemini.model], ["gemini", "en-us-storyteller-9", GEMINI_MODELS.lite]);
  // owner 2026-12-16: In This Town on Flash with the owner's Voice Design voice
  assert.deepEqual([VOICE_CONFIG["in-this-town"].active, VOICE_CONFIG["in-this-town"].gemini.voice, VOICE_CONFIG["in-this-town"].gemini.model], ["gemini", "voice_b0sorrnq5eup", GEMINI_MODELS.flash]);
  assert.equal(VOICE_CONFIG["in-this-town"].gemini.style, "fast, punchy viral storyteller, deadpan punchlines, consistent tone and volume");
  for (const k of ["scary-stories", "nightmare-wheel", "ai-cooking"]) assert.equal(VOICE_CONFIG[k].active, "current", k);
  assert.equal(VOICE_CONFIG["nightmare-wheel"].current.provider, "kokoro");
  assert.deepEqual(geminiChoices("reddit-story").map((v) => v.voice), ["en-us-commercial-9", "zubenelgenubi", "callirrhoe", "leda"]);
  assert.deepEqual(geminiChoices("document-story").map((v) => v.voice), ["rasalgethi", "en-us-storyteller-14", "gacrux"]);
  assert.deepEqual(geminiChoices("cutaway"), []);
});

test("wavInfo + cost: 10 s = 250 tokens; flash $9 -> $18, lite $6 -> $12 per 1M", () => {
  assert.equal(Math.round(wavInfo(wav(10)).seconds), 10);
  assert.deepEqual(geminiCost({ model: GEMINI_MODELS.flash, seconds: 10, at: "2026-12-14" }), { tokens: 250, usd: 0.00225, usdFrom2027: 0.0045 });
  assert.equal(geminiCost({ model: GEMINI_MODELS.lite, seconds: 10, at: "2027-01-02" }).usd, 0.003);
  assert.equal(geminiCost({ seconds: 10, outputTokens: 300, at: "2026-12-14" }).tokens, 300);
});

test("directions are refused in the spoken text, angle-bracket vocal tags are fine", () => {
  assert.equal(spokenTextProblems("<gasp> Did you hear that? <short pause> Run.").length, 0);
  assert.ok(spokenTextProblems("[whispers] Did you hear that?").length);
  assert.ok(spokenTextProblems("(whispering) Did you hear that?").length);
});

test("access: owner (verified email) by default, off beats all", () => {
  assert.equal(geminiAccessMode("nonsense"), "owner");
  const owner = { id: "u1", email: "owner@example.com", email_confirmed_at: "x" };
  const unverified = { ...owner, email_confirmed_at: null };
  const other = { id: "u2", email: "someone@example.com", email_confirmed_at: "x" };
  const ownersRaw = "owner@example.com";
  assert.equal(geminiForUser({ user: owner, mode: undefined, ownersRaw }), true);
  assert.equal(geminiForUser({ user: unverified, mode: undefined, ownersRaw }), false);
  assert.equal(geminiForUser({ user: other, mode: "owner", ownersRaw }), false);
  assert.equal(geminiForUser({ user: other, mode: "all", ownersRaw }), true);
  assert.equal(geminiForUser({ user: owner, mode: "off", ownersRaw }), false);
  assert.equal(choose({ template: "ai-cooking", isOwner: true, accessMode: "all" }).useGemini, false);
});

test("speak: style goes to speech_metadata, never the text; Gemini failure falls back and says so", async () => {
  const logs = [];
  const r = await speak({ template: "cutaway", text: "Hello there.", isOwner: true, config: onGemini("cutaway"), client: fakeClient(3), current: async () => assert.fail("no fallback"), log: (l) => logs.push(l) });
  assert.equal(r.provider, "gemini");
  const content = fakeClient.last.input[0].content[0];
  assert.equal(content.text, "Hello there.");
  assert.deepEqual(content.annotations, [{ type: "speech_metadata", style: "slow, scary whisper" }]);
  assert.match(logs[0], /provider=gemini .*audio_seconds=3\.00 tokens=75/);
  const r2 = await speak({ template: "cutaway", text: "Hello.", isOwner: true, config: onGemini("cutaway"), client: fakeClient(1, true), current: async () => ({ provider: "elevenlabs" }), log: (l) => logs.push(l) });
  assert.equal(r2.provider, "elevenlabs");
  assert.match(logs[1], /provider=elevenlabs reason="gemini failed: 503"/);
});

test("forced alignment -> times on OUR words (punctuation kept), whatever shape the answer has", async () => {
  const text = "Hi, you. Go!";
  const byChars = { characters: [...text].map((c, i) => ({ text: c, start: i * 0.1, end: i * 0.1 + 0.1 })) };
  assert.deepEqual(tokenTimes(text, byChars).map((w) => [w.w, +w.s.toFixed(1), +w.e.toFixed(1)]), [["Hi,", 0, 0.3], ["you.", 0.4, 0.8], ["Go!", 0.9, 1.2]]);
  const byWords = { words: [{ text: "Hi", start: 0.1, end: 0.3 }, { text: " ", start: 0.3, end: 0.35 }, { text: "you", start: 0.35, end: 0.6 }, { text: "Go", start: 0.7, end: 0.9 }] };
  assert.deepEqual(tokenTimes(text, byWords), [{ w: "Hi,", s: 0.1, e: 0.3 }, { w: "you.", s: 0.35, e: 0.6 }, { w: "Go!", s: 0.7, e: 0.9 }]);
  const odd = { words: [{ text: "Hi", start: 0, end: 0.2 }, { text: "you", start: 0.3, end: 0.5 }, { text: "go", start: 0.6, end: 0.7 }, { text: "extra", start: 0.8, end: 1.0 }] };
  const spread = tokenTimes(text, odd);
  assert.equal(spread.length, 3); assert.equal(spread[0].s, 0); assert.equal(spread.at(-1).e, 1);
  const fetchImpl = async () => new Response(JSON.stringify(byWords));
  assert.deepEqual((await forcedAlignWords({ elevenKey: "k", audio: wav(1), text, fetchImpl })).map((w) => w.w), ["Hi,", "you.", "Go!"]);
});

test("ElevenLabs alignment shape round-trips through Cutaway's and Long Form's own readers", () => {
  const text = "You're gripping a shield,  screaming.";
  const words = [{ w: "You're", s: 0, e: 0.3 }, { w: "gripping", s: 0.35, e: 0.8 }, { w: "a", s: 0.85, e: 0.9 }, { w: "shield,", s: 1, e: 1.4 }, { w: "screaming.", s: 1.6, e: 2.2 }];
  const al = elevenAlignmentFrom(text, words);
  assert.equal(al.characters.length, text.length);
  assert.deepEqual(cutawayWords(al).map((w) => [w.w, w.s, w.e]), words.map((w) => [w.w, w.s, w.e]));
  const lf = alignmentToWords(al);
  assert.deepEqual(lf.map((w) => w.word ?? w.text ?? w.w), words.map((w) => w.w));
  assert.equal(lf.at(-1).end, 2.2);
});

test("loudness: a 1 kHz sine at -20 dBFS reads about -23 LUFS; levelWav brings a quiet take to -23, peaks kept", () => {
  const { pcm, rate } = pcmOf(wav(5, 24000, 0.1));
  assert.ok(Math.abs(loudnessLufs(pcm, rate) - -23) < 0.4, `got ${loudnessLufs(pcm, rate)}`);
  const quiet = wav(5, 24000, 0.02);
  const lv = levelWav(quiet, -23);
  assert.ok(Math.abs(lv.before - -37) < 0.6, `before ${lv.before}`);
  const after = pcmOf(lv.wav);
  assert.ok(Math.abs(loudnessLufs(after.pcm, after.rate) - -23) < 0.4);
  const loud = levelWav(wav(2, 24000, 0.9), -10); // would clip: held to -1 dBFS
  assert.ok(Math.max(...pcmOf(loud.wav).pcm.slice(0, 2000)) <= 0.892 * 32767);
});

test("long text: whole sentences under the limit, takes joined in order", async () => {
  const text = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
  const parts = chunkText(text, 300);
  assert.ok(parts.length > 3 && parts.every((p) => p.length <= 300 && /\.$/.test(p)));
  assert.equal(parts.join(" "), text);
  fakeClient.n = 0;
  const long = await geminiSpeakLong({ text, voice: "kore", model: GEMINI_MODELS.lite, client: fakeClient(2), maxChars: 300 });
  assert.equal(long.chunks, parts.length); assert.equal(fakeClient.n, parts.length);
  assert.ok(Math.abs(long.seconds - (2 * parts.length + 0.3 * (parts.length - 1))) < 0.01);
  assert.equal(joinWavs([wav(1), wav(2)], 0.5).offsets[1], 1.5);
});

test("REST client (no SDK on the machine) reads the documented answer", async () => {
  const data = Buffer.from(wav(1)).toString("base64");
  const c = restClient("k", async (url, init) => { assert.match(url, /v1beta\/interactions$/); assert.equal(init.headers["x-goog-api-key"], "k"); return new Response(JSON.stringify({ steps: [{ type: "model_output", content: [{ type: "audio", data }] }] })); });
  assert.equal((await c.interactions.create({})).output_audio.data, data);
});

test("Clipping: Gemini voices only for their own template; the layout matches voice.py's (lead, pauses, max length)", () => {
  const reddit = clippingTemplate("clipping-reddit"), doc = clippingTemplate("clipping-document");
  assert.equal(geminiStoryVoices("clipping-reddit").length, 4);
  assert.equal(cleanClipOptions(reddit, { voice: "gemini:leda" }).voice, "gemini:leda");
  assert.equal(cleanClipOptions(doc, { voice: "gemini:leda" }).voice, "am_michael");
  assert.equal(cleanClipOptions(doc, { voice: "gemini:gacrux" }).voice, "gemini:gacrux");
  assert.equal(cleanClipOptions(reddit, { voice: "gemini:anything" }).voice, "am_michael");
  assert.equal(geminiStoryVoice("clipping-document", "gemini:gacrux").model, GEMINI_MODELS.lite);
  const rate = 1000, pcm = new Int16Array(4000).fill(1);
  const sentences = ["One two.", "Three four.", "Five."];
  const words = [{ w: "One", s: 0.1, e: 0.4 }, { w: "two.", s: 0.5, e: 0.9 }, { w: "Three", s: 1.3, e: 1.6 }, { w: "four.", s: 1.7, e: 2.1 }, { w: "Five.", s: 2.5, e: 3.0 }];
  const r = layoutTake({ pcm, rate, words, sentences, pauses: { 1: 0.7 } });
  assert.equal(r.sentences, 3);
  assert.equal(r.starts[0], 0.3);                // 0.25 lead + 0.05 before the first word
  assert.ok(Math.abs(r.starts[1] - (r.words[1].e + (1.3 - 0.9) + 0.7)) < 0.01); // its own gap + the Ask pause
  assert.ok(Math.abs(r.seconds - (0.25 + 0.7 + (3.15 - 0.05))) < 0.01);
  assert.equal(layoutTake({ pcm, rate, words, sentences, maxSeconds: 2.8 }).sentences, 2); // whole sentences only (2.5 s + 0.2 s margin)
  assert.throws(() => layoutTake({ pcm, rate, words: words.slice(1), sentences }), /don't match/);
});

test("Cutaway job carries the run's voice to the plan/video machines only", () => {
  const run = { id: "r", topic: "x", length_sec: 30, kind: "custom" };
  const urls = { planPut: "p", frames: [], final: "f", web: "w", poster: "q", segment: "s" };
  const v = { provider: "gemini", model: GEMINI_MODELS.lite, voice: "iapetus", style: "clear" };
  assert.deepEqual(jobFor(run, { role: "plan", mode: "cpu", urls, callback: {}, voice: v }).voice, v);
  assert.equal(jobFor(run, { role: "chunk", mode: "cpu", urls, callback: {}, chunk: {}, voice: v }).voice, undefined);
  assert.equal(jobFor(run, { role: "video", mode: "gpu", urls, callback: {} }).voice, undefined);
});

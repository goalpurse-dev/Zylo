import test from "node:test";
import assert from "node:assert/strict";
import { VOICE_CONFIG, voiceConfigProblems, GEMINI_MODELS } from "../supabase/functions/_shared/voice/voiceConfig.js";
import { wavInfo, geminiCost, spokenTextProblems, choose, speak, geminiAccessMode, forcedAlignWords } from "../supabase/functions/_shared/voice/provider.js";

function wav(seconds, rate = 24000) {
  const n = Math.round(seconds * rate) * 2, b = new Uint8Array(44 + n), dv = new DataView(b.buffer);
  const put = (o, s) => [...s].forEach((ch, i) => (b[o + i] = ch.charCodeAt(0)));
  put(0, "RIFF"); dv.setUint32(4, 36 + n, true); put(8, "WAVE"); put(12, "fmt "); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); put(36, "data"); dv.setUint32(40, n, true);
  return b;
}
const fakeClient = (seconds, fail = false) => ({
  interactions: { create: async (req) => { if (fail) throw new Error("503"); fakeClient.last = req; return { output_audio: { data: Buffer.from(wav(seconds)).toString("base64") } }; } },
});
const onGemini = (key) => ({ ...VOICE_CONFIG, [key]: { ...VOICE_CONFIG[key], active: "gemini", gemini: { ...VOICE_CONFIG[key].gemini, voice: "kore", style: "slow, scary whisper" } } });

test("config: valid, every template still on its current voice, In This Town has a voice_ placeholder", () => {
  assert.deepEqual(voiceConfigProblems(), []);
  for (const [k, t] of Object.entries(VOICE_CONFIG)) assert.equal(t.active, "current", k);
  assert.match(VOICE_CONFIG["in-this-town"].gemini.voice, /^voice_/);
  assert.equal(VOICE_CONFIG["in-this-town"].candidates.length, 0);
  assert.equal(VOICE_CONFIG["nightmare-wheel"].current.provider, "kokoro");
  assert.ok(Object.values(VOICE_CONFIG).every((t) => Object.values(GEMINI_MODELS).includes(t.gemini.model)));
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

test("access: owner by default, off beats all, a template not on Gemini never uses it", () => {
  assert.equal(geminiAccessMode("nonsense"), "owner");
  assert.equal(choose({ template: "cutaway", isOwner: true, accessMode: "all" }).useGemini, false);
  const cfg = onGemini("cutaway");
  assert.equal(choose({ template: "cutaway", isOwner: true, accessMode: undefined, config: cfg }).useGemini, true);
  assert.equal(choose({ template: "cutaway", isOwner: false, accessMode: undefined, config: cfg }).useGemini, false);
  assert.equal(choose({ template: "cutaway", isOwner: true, accessMode: "off", config: cfg }).useGemini, false);
});

test("speak: style goes to speech_metadata, never the text; logs provider + audio seconds", async () => {
  const logs = [];
  const r = await speak({ template: "cutaway", text: "Hello there.", isOwner: true, config: onGemini("cutaway"), client: fakeClient(3), current: async () => assert.fail("no fallback"), log: (l) => logs.push(l) });
  assert.equal(r.provider, "gemini");
  const content = fakeClient.last.input[0].content[0];
  assert.equal(content.text, "Hello there.");
  assert.deepEqual(content.annotations, [{ type: "speech_metadata", style: "slow, scary whisper" }]);
  assert.match(logs[0], /provider=gemini .*audio_seconds=3\.00 tokens=75/);
});

test("speak: Gemini failure falls back to the current voice and says so", async () => {
  const logs = [];
  const r = await speak({ template: "cutaway", text: "Hello.", isOwner: true, config: onGemini("cutaway"), client: fakeClient(1, true), current: async () => ({ provider: "elevenlabs", ok: 1 }), log: (l) => logs.push(l) });
  assert.equal(r.provider, "elevenlabs");
  assert.match(logs[0], /provider=elevenlabs reason="gemini failed: 503"/);
});

test("forced alignment maps ElevenLabs words to {w,s,e}", async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ words: [{ text: "Hi", start: 0.1, end: 0.3 }, { text: " ", start: 0.3, end: 0.35 }, { text: "you", start: 0.35, end: 0.6 }] }));
  assert.deepEqual(await forcedAlignWords({ elevenKey: "k", audio: wav(1), text: "Hi you", fetchImpl }), [{ w: "Hi", s: 0.1, e: 0.3 }, { w: "you", s: 0.35, e: 0.6 }]);
});

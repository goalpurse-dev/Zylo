// The voice outage of 20-26 December 2026: ElevenLabs out of credits stopped every order for 6 days, unnoticed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { creditsLeft, timeWords, voiceFailure, wavFrom, wavInfo, wavUnder, withRetry, wordsFromHeard } from "../supabase/functions/_shared/voice/provider.js";
import { customerVoice, nextPacificMidnight, voiceGate, voiceRow, voiceStatus } from "../supabase/functions/_shared/voice/status.js";
import { SERVICES, judge, streakAlarm, voiceAlarms } from "../supabase/functions/_shared/opsHealth.js";
import { narrate } from "../scripts/blockyWorlds/studio/narrate.mjs";

const QUOTA = 'ALIGN_FAILED: 401 {"detail":{"code":"quota_exceeded","message":"This request exceeds your quota of 255136. You have 14 credits remaining, while 25 credits are required"}}';
const now = Date.parse("2026-12-26T19:00:00Z"), at = (min) => new Date(now - min * 60_000).toISOString();
const row = (provider, error, min, model = null) => ({ ...voiceRow({ provider, template: "t", error, model }), created_at: at(min) });
const noSleep = async () => {};

test("a refusal's kind decides: try again, wait, or stop", () => {
  assert.equal(voiceFailure(new Error(QUOTA)), "quota");
  assert.equal(creditsLeft(QUOTA), 14);
  assert.equal(voiceFailure("GEMINI 429 Quota exceeded for metric generate_requests_per_model_per_day, limit: 100"), "daily");
  assert.equal(voiceFailure("GEMINI 429 Resource has been exhausted"), "transient");
  assert.equal(voiceFailure("GEMINI 402 Your prepaid credits are depleted"), "quota");
  assert.equal(voiceFailure("GEMINI 503 overloaded"), "transient");
  assert.equal(voiceFailure("GEMINI 404 voice not found"), "input");
  assert.equal(voiceFailure("The operation was aborted due to timeout"), "transient");
});

test("only a hiccup is tried again, twice", async () => {
  let n = 0;
  assert.equal(await withRetry(async () => { if (++n < 3) throw new Error("GEMINI 503"); return "ok"; }, { sleep: noSleep }), "ok");
  assert.equal(n, 3);
  n = 0;
  await assert.rejects(withRetry(async () => { n++; throw new Error(QUOTA); }, { sleep: noSleep }), /quota/);
  assert.equal(n, 1, "an empty account is not asked again");
});

test("our words get the times of the words heard, numbers and all; the wrong audio is refused", () => {
  const heard = "In 1912 the Titanic carried 2 224 people".split(" ").map((w, i) => ({ w, s: i, e: i + 0.8 }));
  const t = wordsFromHeard("In 1912, the Titanic carried 2,224 people.", heard);
  assert.deepEqual(t.map((x) => x.w), ["In", "1912,", "the", "Titanic", "carried", "2,224", "people."]);
  assert.deepEqual([t[5].s, t[5].e], [5, 6.8], "2,224 covers both heard numbers");
  assert.equal(t[6].s, 7);
  assert.throws(() => wordsFromHeard("a completely different line of text", heard), /ALIGN_FAILED: only/);
  const gap = wordsFromHeard("the big red dog ran home fast", "the dog ran home fast".split(" ").map((w, i) => ({ w, s: i * 2, e: i * 2 + 1 })));
  assert.ok(gap.every((x, i) => x.e >= x.s && (!i || x.s >= gap[i - 1].s)), "a word nobody heard still gets a place, in order");
});

test("words Whisper gave no length share the time of the word before; a take that stopped early is refused", () => {
  const heard = [["was", 67.22, 67.3], ["the", 67.3, 67.64], ["mayor", 67.64, 67.64], ["and", 67.64, 68.04]].map(([w, s, e]) => ({ w, s, e }));
  const t = wordsFromHeard("was the mayor, and", heard);
  assert.ok(t.every((x) => x.e - x.s > 0.05), JSON.stringify(t));
  assert.equal(t[3].s, 67.64, "the next word stays where it was");
  assert.throws(() => wordsFromHeard("was the mayor, and nobody came", heard), /stopped early/);
});

test("ElevenLabs refuses the timing -> the backup times it", async () => {
  const words = [{ w: "hi", s: 0, e: 1 }], align = async () => { throw new Error(QUOTA); };
  assert.equal((await timeWords({ elevenKey: "e", openaiKey: "o", text: "hi", align, whisper: async () => ({ words, usd: 0.01 }), sleep: noSleep })).by, "whisper");
  assert.equal((await timeWords({ elevenKey: "e", text: "hi", align, hear: async () => words, sleep: noSleep })).by, "local");
  await assert.rejects(timeWords({ elevenKey: "e", text: "hi", align, sleep: noSleep }), /quota_exceeded/);
});

test("a long narration is made small enough for the backup, same length", () => {
  const wav = wavFrom(new Int16Array(24000 * 20), 24000), small = wavUnder(wav, 400_000);
  assert.ok(small.length <= 400_000);
  assert.equal(wavInfo(small).seconds, 20);
});

test("Gemini fails -> ElevenLabs; both fail -> one error with both reasons; a spending cap never falls through", async () => {
  const notes = [], base = { lines: [{ text: "x" }], outDir: "x", userId: "u", eleven: async () => ({ chunks: [] }) };
  const voice = { geminiKey: "g", geminiFor: async () => ({ voice: "v", model: "m" }), voiceLog: async (r) => notes.push(`${r.provider}:${r.error ? "failed" : "ok"}`) };
  const good = { gemini: { model: "m" } };
  assert.equal((await narrate({ ...base, voice, take: async () => good })).gemini, good.gemini);
  assert.equal((await narrate({ ...base, voice, take: async () => { throw new Error("GEMINI 402"); } })).gemini, null);
  assert.deepEqual(notes, ["gemini:ok", "gemini:failed", "elevenlabs:ok"]);
  await assert.rejects(narrate({ ...base, voice, take: async () => { throw new Error("GEMINI 402"); }, eleven: async () => { throw new Error("VOICE_FAILED: quota_exceeded"); } }), /quota_exceeded \(Gemini failed first: GEMINI 402\)/);
  await assert.rejects(narrate({ ...base, voice, take: async () => { throw Object.assign(new Error("cap"), { code: "CAP" }); }, eleven: () => assert.fail("must not be paid") }), /cap/);
  assert.equal((await narrate({ ...base, voice: {}, take: () => assert.fail("no key") })).gemini, null);
});

test("every In This Town engine speaks through narrate (the Three.js one called ElevenLabs by itself)", () => {
  const three = readFileSync(new URL("../scripts/threejsEngine/switch/workerSteps.mjs", import.meta.url), "utf8");
  assert.match(three, /const \{ made, gemini \} = await narrate\(/);
  const worker = readFileSync(new URL("../scripts/blockyWorlds/studioWorker/worker.mjs", import.meta.url), "utf8");
  assert.match(worker, /makeThreejsSteps\(\{ base: steps,[^\n]*, voice,/);
});

test("orders stop before the charge only when neither voice works, and open again by themselves", async () => {
  const both = [row("elevenlabs", QUOTA, 5), row("gemini", "GEMINI 402 credits are depleted", 6)];
  const can = (rows, mode = "all", opt = {}) => customerVoice(voiceStatus(rows, { now, ...opt }), { mode, geminiKey: "g" }).ok;
  assert.equal(can(both), false);
  assert.equal(can([row("elevenlabs", QUOTA, 5)]), true, "Gemini speaks");
  assert.equal(can([row("elevenlabs", QUOTA, 5)], "owner"), false, "Gemini is on for the owner only");
  assert.equal(can([row("gemini", null, 1), ...both]), true, "a voice that worked clears it");
  assert.equal(can(both.map((r) => ({ ...r, created_at: at(40) }))), true, "after 30 minutes one order may try");
  assert.equal(can(both, "all", { elevenLeft: 90000 }), true, "a top-up we can read counts at once");
  assert.equal(can([row("gemini", "GEMINI 429 per_day", 300), row("elevenlabs", QUOTA, 2)]), false, "a daily limit holds until midnight in California");
  assert.equal(new Date(nextPacificMidnight(now)).toISOString(), "2026-12-27T08:00:00.000Z");
  assert.equal(can([row("gemini", "GEMINI 503", 1), row("gemini", null, 2), row("elevenlabs", QUOTA, 2)]), true, "one hiccup is not down");
  const admin = (rows) => ({ from: (t) => { const q = { then: (f) => f({ data: t === "system_logs" ? rows : [] }) }; for (const k of ["select", "eq", "gte", "order", "limit"]) q[k] = () => q; return q; } });
  assert.equal((await voiceGate(admin(both), { mode: "all", geminiKey: "g", now })).ok, false);
  assert.equal((await voiceGate({ from: () => { throw new Error("db"); } }, { mode: "all", geminiKey: "g", now })).ok, true, "an unreadable log never blocks an order");
});

test("alarms: 3 in a row for one reason, the daily limit, credits gone or low", () => {
  const o = (ok, message, min, code = "PROVIDER_BALANCE") => ({ id: "r", ok, code: ok ? null : code, message, at: at(min) });
  const v = "VOICE_FAILED: 401 quota_exceeded";
  assert.match(streakAlarm("In This Town", [o(false, v, 1), o(false, v, 9), o(false, v, 30), o(true, "", 60)], now).subject, /In This Town, 3 in a row \(the voice service is out of credits\)/);
  assert.equal(streakAlarm("x", [o(false, v, 1), o(true, "", 9), o(false, v, 30)], now), null);
  assert.equal(streakAlarm("x", [o(false, v, 1), o(false, "", 9, "PLAN_FAILED"), o(false, v, 30)], now), null, "different reasons");
  assert.equal(streakAlarm("x", [o(false, v, 500), o(false, v, 501), o(false, v, 502)], now), null, "old news");
  const fine = voiceStatus([], { now });
  assert.equal(voiceAlarms({ status: fine, calls: { flash: 20 } }).length, 0);
  assert.match(voiceAlarms({ status: fine, calls: { flash: 71 } })[0].subject, /close to Gemini's daily limit/);
  assert.match(voiceAlarms({ status: voiceStatus([row("gemini", "429 per_day", 5)], { now }) })[0].subject, /daily limit is used up/);
  assert.match(voiceAlarms({ status: fine, eleven: { left: 9000, total: 255136 } })[0].subject, /running low/);
  const svc = SERVICES.find((s) => s.id === "elevenlabs");
  assert.match(judge(svc, { reachable: false, error: `402 ${QUOTA}` }).red[0], /credit is empty, add credit at elevenlabs\.io/);
});

// Reference videos and images (owner 2026-11-26): the breakdown, what is copied, the engines' safe ranges, and
// reference-api end to end with a fake store, storage and machine.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  COPY_PARTS, ENGINE_RANGES, REFERENCE, cardSummary, defaultCopy, directorNotes, engineSettings, guessImageRole, paceWords,
  referenceLink, scanAllowance, scenesFromReference, scrubCreatorMarks, shotsFromCuts, shotStats, speechStats, townNote,
} from "../supabase/functions/_shared/reference/breakdown.js";
import { makeReferenceApi } from "../supabase/functions/_shared/reference/api.js";
import { scanToken, scanTokenOk, scanMachineConfig } from "../supabase/functions/_shared/reference/job.js";
import { planRequest } from "../supabase/functions/_shared/director/storyboard.js";
import { styleById } from "../supabase/functions/_shared/director/styles.js";
import { buildBreakdown, soundUnderVoice } from "../render-worker/src/scan/analyze.mjs";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const BD = {
  v: 1, stats: { seconds: 30, shots: 15, avgShot: 2, medianShot: 1.9, wordsPerSec: 3.4, pauses: 2, longestPause: 0.9 },
  shots: [{ i: 1, camera: { angle: "low", move: "push in" }, keyframes: ["u/s/shot01.jpg"] }, { i: 2, camera: { angle: "low", move: "orbit" }, keyframes: ["u/s/shot02.jpg"] }],
  look: { style: "blocky 3D game", lighting: "bright day", lightingMood: "night", palette: "red sky" },
  captions: { present: true, size: "huge", position: "middle", wordsAtATime: 1 },
  hook: { kind: "a strange rule stated as fact", topic: "town where @creatorname kids vanish", text: "In this town follow @bob" },
  structure: [{ part: "hook", what: "rule" }, { part: "build", what: "rising stakes" }, { part: "twist", what: "it was him" }],
  audio: { voice: true, music: true, sfx: null }, transcript: { text: "secret words of the creator" },
};

test("cuts -> shots: lengths add up, flickers under a quarter second join the next shot", () => {
  const shots = shotsFromCuts([1.5, 1.6, 4, 9.9], 10);
  assert.deepEqual(shots.map((s) => [s.start, s.end]), [[0, 1.5], [1.5, 4], [4, 10]]);
  assert.equal(shots.reduce((a, s) => a + s.seconds, 0), 10);
  assert.deepEqual(shotStats(shots, 10), { seconds: 10, shots: 3, avgShot: 3.33, medianShot: 2.5 });
  assert.deepEqual(shotsFromCuts([], 38).length, 1, "one long take is one shot");
  const w = [{ word: "a", start: 0, end: 0.3 }, { word: "b", start: 0.4, end: 0.6 }, { word: "c", start: 1.5, end: 1.8 }];
  assert.deepEqual(speechStats(w), { wordsPerSec: 1.67, pauses: 1, longestPause: 0.9 });
  assert.equal(paceWords({ avgShot: 1.4, wordsPerSec: 3.4 }), "fast cuts, fast talking");
});

test("links: only public TikTok, YouTube and Instagram posts, cleaned of tracking", () => {
  assert.deepEqual(referenceLink("https://www.tiktok.com/@x/video/123?is_from_webapp=1&sender=9"), { site: "tiktok", url: "https://www.tiktok.com/@x/video/123" });
  assert.deepEqual(referenceLink("https://www.youtube.com/watch?v=abc123&t=4s"), { site: "youtube", url: "https://www.youtube.com/watch?v=abc123" });
  assert.equal(referenceLink("https://evil.example.com/video.mp4"), null);
  assert.equal(referenceLink("file:///etc/passwd"), null);
});

test("never the creator's marks: handles, platform watermarks and names are scrubbed; the story is NOT copied by default", () => {
  assert.equal(scrubCreatorMarks("Follow @bob.official for more on TikTok"), "for more on");
  assert.deepEqual(defaultCopy(), { pacing: true, camera: true, look: true, captions: true, structure: true, topic: false });
  assert.deepEqual(COPY_PARTS.map((p) => p.label), ["Pacing", "Camera", "Look", "Captions", "Structure", "Topic"]);
  const notes = directorNotes(BD);
  assert.match(notes, /tell a NEW story/);
  assert.match(notes, /about 15 shots in 30 s/);
  assert.match(notes, /hook \(rule\) → build \(rising stakes\) → twist \(it was him\)/);
  assert.match(notes, /push in, orbit; mostly low/);
  assert.match(notes, /huge text, middle, 1 word\(s\) at a time/);
  assert.doesNotMatch(notes, /secret words|@bob|@creatorname|Topic:/, "no transcript, no handles, no topic unless asked");
  assert.match(directorNotes(BD, { ...defaultCopy(), topic: true }), /Topic: the same subject \(town where kids vanish\)/);
  assert.doesNotMatch(directorNotes(BD, { ...defaultCopy(), pacing: false, camera: false }), /Pacing:|Camera:/);
});

test("the Director plans with it: the same rhythm at the target length, a new story", () => {
  assert.equal(scenesFromReference(BD, 60), 30, "2 s shots over 60 s");
  assert.equal(scenesFromReference(BD, 60, { ...defaultCopy(), pacing: false }), null);
  const req = planRequest({ style: styleById("ai-fruit-story"), idea: "a grape who lies", lengthSec: 30, format: "9:16", extras: { reference: { copy: defaultCopy() }, reference_images: [{ path: "x", role: "product" }] }, reference: BD });
  const user = req.messages[1].content;
  assert.match(user, /about 15 scenes/);
  assert.match(user, /REFERENCE VIDEO/);
  assert.match(user, /image 1: a product or logo to show clearly/);
});

test("tuned engines move only inside their own ranges", () => {
  const town = engineSettings("town", BD);
  assert.equal(town.shotSec, ENGINE_RANGES.town.shotSec[0], "2 s shots clamp up to the town's 2.5 s");
  assert.equal(town.wordsPerSec, ENGINE_RANGES.town.wordsPerSec[1], "3.4 w/s clamps down to 3.2");
  assert.equal(town.captionSize, "medium", "'huge' isn't allowed: the first allowed size");
  assert.equal(town.lighting, "night");
  assert.equal(engineSettings("cutaway", BD).lighting, "day", "night isn't in Cutaway's range");
  assert.deepEqual(engineSettings("fruit", BD), {}, "other templates get notes only");
  assert.match(townNote(BD), /short scenes of about 2\.5 seconds each; narration at about 3\.2 words a second; the arc hook → build → twist/);
});

test("the card: length, shots, pace, hook (scrubbed), structure, look, captions, sound, thumbnails", () => {
  const c = cardSummary(BD);
  assert.deepEqual([c.seconds, c.shots, c.avgShot, c.pace, c.structure, c.music], [30, 15, 2, "fast cuts, fast talking", "hook → build → twist", "voice + music"]);
  assert.equal(c.hook, "In this town", "the creator's handle and the follow ask are gone");
  assert.deepEqual(c.thumbs, ["u/s/shot01.jpg", "u/s/shot02.jpg"]);
});

test("image roles are guessed and the user can change them; limits per plan", () => {
  assert.equal(guessImageRole({ hasAlpha: true }), "product");
  assert.equal(guessImageRole({ name: "my_character.png" }), "character");
  assert.equal(guessImageRole({ width: 1920, height: 1080 }), "place");
  assert.equal(guessImageRole({ width: 800, height: 800 }), "style");
  assert.deepEqual(scanAllowance({ paid: false, scansToday: 2 }), { ok: false, left: 0, limit: 2 });
  assert.deepEqual(scanAllowance({ paid: true, scansToday: 19 }), { ok: true, left: 1, limit: 20 });
  assert.equal(REFERENCE.keepFilesHours, 72);
});

test("the worker's breakdown: shots, stats, sound under the voice, the hook's first words, the costs", () => {
  const ff = { hash: "h", info: { seconds: 4, width: 1080, height: 1920, fps: 30, hasAudio: true }, shots: shotsFromCuts([2], 4).map((s) => ({ ...s, keyframes: ["a", "b", "c"] })), sound: { lufs: -15, silences: [] } };
  const words = [{ word: "In", start: 0.1, end: 0.3 }, { word: "this", start: 0.35, end: 0.5 }, { word: "town", start: 0.55, end: 0.9 }, { word: "@bob", start: 1, end: 1.2 }, { word: "rules", start: 2.5, end: 2.9 }, { word: "fast", start: 3, end: 3.3 }];
  assert.equal(soundUnderVoice(words, []), true, "no silence in the pauses: something plays under the voice");
  assert.equal(soundUnderVoice(words, [[1.2, 2.5]]), false);
  const b = buildBreakdown({ ff, transcript: { words, events: ["(laughter)"] }, vision: { read: { shots: [{ i: 1, what: "kid waves at @bob", angle: "low", move: "push in", speed: "fast" }], look: BD.look, captions: BD.captions, hook: { kind: "rule", topic: "town" }, structure: [] } }, costs: [{ part: "transcript", usd: 0.0004 }, { part: "vision", usd: 0.03 }] });
  assert.deepEqual([b.stats.shots, b.stats.avgShot, b.audio.voice, b.audio.music, b.audio.sfx], [2, 2, true, true, true]);
  assert.equal(b.shots[0].what, "kid waves at");
  assert.equal(b.hook.text, "In this town");
  assert.equal(b.cost.usd, 0.0304);
});

// ---------------------------------------------------------------- reference-api with fakes
function fakes({ paid = false } = {}) {
  const rows = new Map();
  let n = 0;
  const started = [];
  const store = {
    insert: async (r) => { const row = { id: `00000000-0000-0000-0000-${String(++n).padStart(12, "0")}`, created_at: new Date().toISOString(), files: [], ...r }; rows.set(row.id, row); return row; },
    update: async (id, p) => { const row = { ...rows.get(id), ...p }; rows.set(id, row); return row; },
    get: async (id) => rows.get(id) ?? null,
    findDoneByHash: async (h) => [...rows.values()].find((r) => r.hash === h && r.status === "done" && !r.cached_from) ?? null,
    countToday: async (u) => [...rows.values()].filter((r) => r.user_id === u && r.status !== "failed" && !r.cached_from).length,
    dueForCleanup: async () => [...rows.values()].filter((r) => !r.files_deleted_at),
  };
  const removed = [];
  const files = { signDownload: async (p) => `https://dl/${p}`, signUpload: async (p) => `https://up/${p}`, sign: async (p) => `https://signed/${p}`, remove: async (e) => removed.push(...e) };
  const api = makeReferenceApi({ store, files, machine: { start: async (job) => { started.push(job); return { ok: true, id: "m1" }; } }, user: async () => ({ paid }), secret: "s3cret", callbackUrl: "https://fn/reference-api" });
  return { api, rows, started, removed };
}
const U = "11111111-1111-1111-1111-111111111111";

test("reference-api: start -> one machine with signed links and a token; the machine reports; the card comes back", async () => {
  const f = fakes();
  const { scan } = await f.api.handle(U, { action: "start", path: `${U}/references/clip.mp4`, sha256: "a".repeat(64) });
  assert.equal(scan.status, "scanning");
  const job = f.started[0];
  assert.equal(job.source.url, `https://dl/${U}/references/clip.mp4`);
  assert.equal(job.uploads.thumbs.length, 30);
  assert.equal(await scanTokenOk("s3cret", job.scanId, job.token), true);
  assert.deepEqual(scanMachineConfig({ image: "img", job }).config.init.cmd, ["node", "src/scan/scanJob.mjs"]);
  await assert.rejects(f.api.scanReport({ scanId: job.scanId, token: "nope", step: "done", ok: true, breakdown: BD }), /Bad token/);
  await f.api.scanReport({ scanId: job.scanId, token: job.token, step: "listening" });
  assert.equal((await f.api.handle(U, { action: "status", id: job.scanId })).scan.pct, 60);
  await f.api.scanReport({ scanId: job.scanId, token: job.token, step: "done", ok: true, breakdown: { ...BD, source: { hash: "a".repeat(64) }, cost: { usd: 0.034 } } });
  const done = (await f.api.handle(U, { action: "status", id: job.scanId })).scan;
  assert.equal(done.status, "done");
  assert.deepEqual(done.card.thumbs, ["https://signed/u/s/shot01.jpg", "https://signed/u/s/shot02.jpg"]);
  assert.equal(f.rows.get(job.scanId).cost_usd, 0.034, "the scan's cost is logged");
});

test("reference-api: the same file is never scanned twice; free accounts get 2 a day; other people's scans stay private", async () => {
  const f = fakes();
  const first = await f.api.handle(U, { action: "start", path: `${U}/references/a.mp4`, sha256: "b".repeat(64) });
  const job = f.started[0];
  await f.api.scanReport({ scanId: job.scanId, token: job.token, step: "done", ok: true, breakdown: { ...BD, source: { hash: "b".repeat(64) }, cost: { usd: 0.03 } } });
  const again = await f.api.handle(U, { action: "start", path: `${U}/references/a-copy.mp4`, sha256: "b".repeat(64) });
  assert.equal(again.cached, true);
  assert.equal(f.started.length, 1, "no second machine");
  assert.equal(f.rows.get(again.scan.id).cost_usd, 0);
  await f.api.handle(U, { action: "start", path: `${U}/references/c.mp4` });
  await assert.rejects(f.api.handle(U, { action: "start", path: `${U}/references/d.mp4` }), /2 videos a day/);
  await assert.rejects(f.api.handle("22222222-2222-2222-2222-222222222222", { action: "status", id: first.scan.id }), /couldn't find/);
  await assert.rejects(f.api.handle(U, { action: "start", path: "someone-else/references/x.mp4" }), /Upload a video first/);
});

test("reference-api: the 72-hour cleanup deletes the upload and the thumbnails, the breakdown stays", async () => {
  const f = fakes({ paid: true });
  const { scan } = await f.api.handle(U, { action: "start", path: `${U}/references/a.mp4` });
  const r = await f.api.cleanup();
  assert.equal(r.scans, 1);
  assert.ok(f.removed.includes(`user-assets:${U}/references/a.mp4`));
  assert.equal(f.removed.filter((x) => x.startsWith("reference-scans:")).length, 31, "30 thumbnails + the sheet");
  assert.ok(f.rows.get(scan.id).files_deleted_at);
  assert.equal(f.rows.get(scan.id).breakdown, undefined, "(this scan never finished; a finished one keeps its breakdown)");
});

test("the pieces are in place: the migration, the function config, the scan image", () => {
  const sql = read("supabase/migrations/20261227100000_reference_scans.sql");
  assert.match(sql, /create table if not exists public\.reference_scans/);
  assert.match(sql, /create policy "reference_scans: read own"/);
  assert.match(sql, /'reference-cleanup', '17 \* \* \* \*'/);
  assert.match(read("supabase/config.toml"), /\[functions\.reference-api\]\nverify_jwt = false/);
  assert.match(read("render-worker/Dockerfile.scan"), /yt-dlp/);
  assert.match(read("render-worker/scripts/sync-shared.mjs"), /_shared\/reference\/breakdown\.js/);
});

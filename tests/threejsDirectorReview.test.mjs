// THE DIRECTOR REVIEW in the runner (owner 2026-11-28): a paused review packs the folder, gives back the credits owed,
// releases the run (review.paused, no worker); a resumed one restores the folder, skips the voice / plan and goes on.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runStudioRun } from "../scripts/blockyWorlds/studioWorker/runner.mjs";
import { studioSweepDecision } from "../supabase/functions/_shared/blockyWorlds/studio.js";
import { plainFlag, QUICK } from "../supabase/functions/_shared/blockyWorlds/director.js";

const RUN = (extra = {}) => ({ id: "11111111-2222-3333-4444-555555555555", user_id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", title: "Test", lines: [{ text: "In this town, the shoes walk." }], length_sec: 60, engine: "studio", status: "voice", claimed_at: new Date().toISOString(), card: {}, render: { engine: "threejs" }, ...extra });
function deps(steps, { files = {} } = {}) {
  const writes = [], credits = [], uploads = {};
  const db = { updateRun: async (id, patch) => { writes.push(patch); return { id }; }, ledger: async () => {}, gateState: async () => ({ settings: {}, counts: {} }), credit: async (u, n) => credits.push([u, n]), getRun: async () => null };
  const storage = { upload: async (p, f) => { uploads[p] = Buffer.isBuffer(f) ? f : fs.readFileSync(f); }, download: async (p) => uploads[p] ?? files[p] ?? null };
  const ledger = () => ({ costs: {}, total: () => 0, check: () => {} });
  return { writes, credits, uploads, d: { db, steps, storage, makeLedger: ledger, workerId: "w1", workDir: fs.mkdtempSync(path.join(os.tmpdir(), "dr-")), timers: { set: () => 0, clear: () => {} }, buildsForRun: async () => ({ builds: [], assets: {} }), log: () => {} } };
}
test("a paused review: packed, credits back, the run released as review.paused (no worker)", async () => {
  let voiced = 0;
  const steps = { voice: async ({ dir }) => { voiced++; fs.writeFileSync(path.join(dir, "marker.txt"), "kept"); return { wav: null, words: [], duration: 60 }; }, plan: async () => ({ tl0: 0 }), mix: async () => null,
    direct: async () => ({ pause: true, owed: 5 }), final: async () => { throw new Error("no final while paused"); }, outputs: async () => ({}) };
  const { writes, credits, uploads, d } = deps(steps);
  const r = await runStudioRun(RUN(), d, { hardMin: 120, minLimitMin: 30, progressStaleMin: 25, runCapUsd: 4, agentCapUsd: 3, heartbeatSec: 30, maxUploadBytes: 1e9 });
  assert.equal(r.paused, true); assert.equal(voiced, 1);
  assert.deepEqual(credits, [["aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", 5]]);
  const pack = Object.keys(uploads).find((k) => k.endsWith("review-pack.tgz")); assert.ok(pack && uploads[pack].length > 0);
  const last = writes.at(-1); assert.equal(last.worker_id, null); assert.equal(last.studio_stage, "review"); assert.equal(last.render.review.paused, true); assert.equal(last.render.engine, "threejs");
});
test("a resumed review: the folder restored, no voice / plan, the video made", async () => {
  // first a pause to get a real pack
  const a = deps({ voice: async ({ dir }) => { fs.mkdirSync(path.join(dir, "voice"), { recursive: true }); const wav = path.join(dir, "voice", "voice.wav"); fs.writeFileSync(wav, "RIFF"); fs.writeFileSync(path.join(dir, "marker.txt"), "kept"); return { wav, words: [{ w: "in", start: 0, end: 0.2 }], duration: 60 }; }, plan: async () => ({ tl0: 0 }), mix: async () => null, direct: async () => ({ pause: true, owed: 0 }) });
  await runStudioRun(RUN(), a.d, { hardMin: 120, minLimitMin: 30, progressStaleMin: 25, runCapUsd: 4, agentCapUsd: 3, heartbeatSec: 30, maxUploadBytes: 1e9 });
  let voiced = 0, planned = 0, sawMarker = false, gotResume = false;
  const steps = { voice: async () => { voiced++; return {}; }, plan: async () => { planned++; return {}; }, mix: async () => null,
    direct: async ({ dir, reviewResume }) => { gotResume = reviewResume; sawMarker = fs.existsSync(path.join(dir, "marker.txt")); return { plan: { shots: [{ id: 1 }], bible: { homes: { threejs: true } } }, owed: 10 }; },
    final: async ({ dir }) => { const f = path.join(dir, "v.mp4"); fs.writeFileSync(f, "x"); return { final: f }; }, outputs: async ({ final }) => ({ final, web: final, poster: final }) };
  const b = deps(steps, { files: a.uploads });
  const r = await runStudioRun(RUN({ render: { engine: "threejs", review: { paused: true, resume: true, since: new Date().toISOString() } } }), b.d, { hardMin: 120, minLimitMin: 30, progressStaleMin: 25, runCapUsd: 4, agentCapUsd: 3, heartbeatSec: 30, maxUploadBytes: 1e9 });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(voiced, 0); assert.equal(planned, 0); assert.equal(gotResume, true); assert.equal(sawMarker, true);
  assert.deepEqual(b.credits, [["aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", 10]]);
  assert.equal(b.writes.at(-1).status, "done");
});
test("a customer's run never takes the review path (no render.review, no pause from its steps)", async () => {
  let voiced = 0;
  const steps = { voice: async () => { voiced++; return { wav: null, words: [], duration: 60 }; }, plan: async () => ({ tl0: 0 }), mix: async () => null,
    direct: async ({ reviewResume }) => { assert.equal(reviewResume, false); return { plan: { shots: [{ id: 1 }], bible: { homes: {} } } }; }, final: async ({ dir }) => { const f = path.join(dir, "v.mp4"); fs.writeFileSync(f, "x"); return { final: f }; }, outputs: async ({ final }) => ({ final, web: final, poster: final }) };
  const { d, credits } = deps(steps);
  const r = await runStudioRun(RUN({ render: null }), d, { hardMin: 120, minLimitMin: 30, progressStaleMin: 25, runCapUsd: 4, agentCapUsd: 3, heartbeatSec: 30, maxUploadBytes: 1e9 });
  assert.equal(r.ok, true); assert.equal(voiced, 1); assert.deepEqual(credits, []);
});
test("the sweeper leaves a paused review alone and still times out everything else", () => {
  const base = { engine: "studio", status: "queued", worker_id: null, created_at: "2026-01-01T00:00:00Z" };
  assert.equal(studioSweepDecision({ ...base, review: { paused: true } }), null);
  assert.equal(studioSweepDecision(base)?.code, "QUEUE_TIMEOUT");
});
test("plain flags: words for the grid, the suggested fix, its quick fix", () => {
  assert.equal(plainFlag(["me: head_cut (head v 0.1-0.3)"], { nameOf: () => "the narrator" }).quick, "further");
  assert.match(plainFlag(["object shoes: not visible"], { nameOf: () => "shoes" }).why, /shoes can't be seen/);
  assert.equal(QUICK.length, 8);
});
test("a review visit that breaks puts the review back (never failed, never refunded)", async () => {
  const steps = { voice: async () => ({}), plan: async () => ({}), mix: async () => null, direct: async () => { throw new Error("the Three.js stills failed: ENOENT script.json"); } };
  const a = deps({ voice: async ({ dir }) => { fs.mkdirSync(path.join(dir, "voice"), { recursive: true }); const wav = path.join(dir, "voice", "voice.wav"); fs.writeFileSync(wav, "RIFF"); return { wav, words: [{ w: "in", start: 0, end: 0.2 }], duration: 60 }; }, plan: async () => ({ tl0: 0 }), mix: async () => null, direct: async () => ({ pause: true, owed: 0 }) });
  await runStudioRun(RUN(), a.d, { hardMin: 120, minLimitMin: 30, progressStaleMin: 25, runCapUsd: 4, agentCapUsd: 3, heartbeatSec: 30, maxUploadBytes: 1e9 });
  const b = deps(steps, { files: a.uploads }); let failed = false; b.d.db.failRun = async () => { failed = true; };
  const r = await runStudioRun(RUN({ render: { engine: "threejs", review: { paused: true, resume: true, since: new Date().toISOString() } } }), b.d, { hardMin: 120, minLimitMin: 30, progressStaleMin: 25, runCapUsd: 4, agentCapUsd: 3, heartbeatSec: 30, maxUploadBytes: 1e9 });
  assert.equal(r.ok, true); assert.equal(r.paused, true); assert.equal(r.broke, true);
  const last = b.writes.at(-1); assert.equal(last.status, "plan"); assert.equal(last.worker_id, null); assert.equal(last.render.review.paused, true);
  assert.ok(!b.writes.some((w) => w.status === "failed"));
});
test("the sweeper never fails a review visit in progress", () => {
  assert.equal(studioSweepDecision({ engine: "studio", status: "plan", worker_id: "w1", claimed_at: "2026-01-01T00:00:00Z", heartbeat_at: "2026-01-01T00:00:00Z", review: { active: true } }), null);
});

// THE LIVE FEED (owner 2026-11-27): what a run is doing, for the new UI (Maestro / the Short Form studio chat): the step in
// plain words, a count ("17 of 38 shots"), each shot's still as a small thumbnail the moment it is checked (a repaired
// shot replaces its old still), then the finished video. Owner runs only (the Three.js engine). The shape is documented
// in docs/in-this-town-live-feed.md (main repo); blocky-worlds-api "status" returns it as `live` (owner only).
// Storage: the private bucket blocky-worlds-renders, threejs-live/<runId>/feed.json + threejs-live/<runId>/shot_<n>_v<v>.jpg
// Never fatal: a feed that cannot be written is skipped (the video is made either way).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const FEED_BUCKET = "blocky-worlds-renders";
export const feedPrefix = (runId) => `threejs-live/${runId}`;
// the steps in plain words (the page's own stage labels: _shared/blockyWorlds/studioStages.js STUDIO_STAGES)
export const STEP_WORDS = { voice: "Recording the narrator", plan: "Timing every line", directing: "Directing every shot", previews: "Test-shooting every shot", checking: "Checking every frame", fixing: "Fixing the weak shots", rendering: "Rendering the video", finishing: "Finishing up", review: "Your shots are ready: continue, or change a shot", done: "Your video is ready" };

export function makeFeed({ runId, env = process.env, log = () => {} }) {
  const url = env.SUPABASE_URL, key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!runId || !url || !key) return null;
  const P = feedPrefix(runId);
  const up = async (name, body, type) => {
    const r = await fetch(`${url}/storage/v1/object/${FEED_BUCKET}/${P}/${name}`, { method: "POST", headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": type, "x-upsert": "true", "cache-control": "no-cache" }, body });
    if (!r.ok) throw new Error(`feed upload ${name}: HTTP ${r.status}`);
  };
  const feed = { v: 1, runId, engine: "threejs", step: { stage: "directing", words: STEP_WORDS.directing, detail: "" }, count: { done: 0, total: 0, pass: 0, fail: 0 }, shots: [], video: { ready: false }, updatedAt: null };
  let writing = Promise.resolve();
  const save = () => { feed.updatedAt = new Date().toISOString(); const body = Buffer.from(JSON.stringify(feed)); writing = writing.then(() => up("feed.json", body, "application/json")).catch((e) => log(`feed skipped: ${e.message}`)); return writing; };
  /** a small JPEG (180 x 320) of a still, or null */
  const thumb = (png) => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "zyvo-feed-")), out = path.join(T, "t.jpg");
    try { const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-vf", "scale=180:320", "-q:v", "6", out]); return r.status === 0 ? fs.readFileSync(out) : null; } finally { fs.rmSync(T, { recursive: true, force: true }); }
  };
  return {
    feed,
    /** the step (stage + plain words + what is happening) */
    step(stage, detail = "") { feed.step = { stage, words: STEP_WORDS[stage] ?? stage, detail: String(detail).slice(0, 120) }; return save(); },
    /** the shot list once the shots are planned: [{ n, line, text }] (all "pending") */
    shots(list) { feed.shots = list.map((s) => ({ n: s.n, line: s.line, text: String(s.text ?? "").slice(0, 140), state: "pending", v: 0, thumb: null })); feed.count = { done: 0, total: list.length, pass: 0, fail: 0 }; return save(); },
    /** one shot checked: its still (png path), pass / fail, why; a repair round marks "repaired" (pass) or "safe" */
    async shot(n, { png = null, ok, fails = [], repaired = false, safe = false } = {}) {
      const s = feed.shots.find((x) => x.n === n); if (!s) return;
      s.v += 1; s.state = ok ? (safe ? "safe" : repaired ? "repaired" : "pass") : "fail"; s.why = ok ? null : String(fails[0] ?? "").slice(0, 140); s.at = new Date().toISOString();
      const jpg = png && fs.existsSync(png) ? thumb(png) : null;
      if (jpg) { const name = `shot_${n}_v${s.v}.jpg`; writing = writing.then(() => up(name, jpg, "image/jpeg")).then(() => { s.thumb = `${P}/${name}`; }).catch((e) => log(`feed thumb skipped: ${e.message}`)); await writing; }
      feed.count.done = feed.shots.filter((x) => x.v > 0).length; feed.count.pass = feed.shots.filter((x) => ["pass", "repaired", "safe"].includes(x.state)).length; feed.count.fail = feed.shots.filter((x) => x.state === "fail").length;
      feed.step.detail = `${feed.count.done} of ${feed.count.total} shots`;
      return save();
    },
    /** the finished video (the run's own final file; the status call signs it) */
    video() { feed.video = { ready: true, at: new Date().toISOString() }; feed.step = { stage: "done", words: STEP_WORDS.done, detail: "" }; return save(); },
    /** THE REVIEW PAUSE (owner 2026-11-27): { open, until, seconds, notes: [{ n, note, state }] }; open:false once it goes on */
    review(r) {
      feed.review = { open: !!r.open, until: String(r.until ?? ""), seconds: Number(r.seconds) || 60, notes: (r.notes ?? []).slice(0, 8).map((x) => ({ n: Number(x.n) || 0, note: String(x.note ?? "").slice(0, 300), state: ["queued", "done", "skipped"].includes(x.state) ? x.state : "queued" })) };
      if (r.open) feed.step = { stage: "review", words: STEP_WORDS.review, detail: feed.review.notes.some((x) => x.state === "queued") ? "re-shooting your change" : `continues by itself in ${feed.review.seconds} s` };
      return save();
    },
    flush: () => writing,
  };
}

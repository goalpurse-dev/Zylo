// THE ENGINE SWITCH (owner-only): the Three.js engine as an OPTION of the Studio worker (scripts/blockyWorlds/
// studioWorker/), built like the Blender kit option (blenderKit/workerSteps.mjs): the same queue, claim, heartbeat,
// stages, ledger, SPEND GUARD (runner.mjs gate() before the voice and the director; L.check() before each paid step
// here) and REFUND ON FAILURE (runner.mjs failRun: failed once, refunded once), with `voice` (it starts the render pod),
// `direct` and `final` swapped for the Three.js port (scripts/threejsEngine/port/).
// OWNER ONLY (owner 2026-11-27: "customers get exactly what they get today"): a run uses Three.js ONLY when its user is
// listed in BLOCKY_WORLDS_THREEJS_OWNER_IDS. Every other run is decided by the worker's existing pickSteps (the
// Blender / Studio choice), untouched. BLOCKY_WORLDS_RENDER_ENGINE (the Blender switch) is not read here.
// FLY DRAWS NOTHING (owner 2026-11-27): ONE RunPod GPU pod per video (pod/client.mjs + pod/server.mjs) draws the build
// stills, the stills, the repair rounds and the final. It is started with the voice (warm when the stills begin),
// replaced up to 3 times when it renders in software or never answers, and ALWAYS terminated.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = path.resolve(HERE, "..", "port");
// the run's Three.js folder lives INSIDE the app (the page server serves the repo root: every place / asset URL of a
// job is root-relative), one per run; the oldest are removed so the worker's disk never fills
const ROOT = path.resolve(HERE, "..", "..", "..");
const ORDERS = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders");
export const threejsDir = (dir) => path.join(ORDERS, `run_${path.basename(dir)}`);
function tidy(keep) {
  try { const old = fs.readdirSync(ORDERS).filter((d) => d.startsWith("run_") && path.join(ORDERS, d) !== keep).map((d) => [d, fs.statSync(path.join(ORDERS, d)).mtimeMs]).sort((a, b) => b[1] - a[1]).slice(1);
    for (const [d] of old) fs.rmSync(path.join(ORDERS, d), { recursive: true, force: true }); } catch { /* never fatal */ }
}

// ("blender-owners" = the same ids as BLOCKY_WORLDS_BLENDER_OWNER_IDS, the owner's auth user id set at the Blender launch)
const idsOf = (v) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const threejsOwners = (env = process.env) => (String(env.BLOCKY_WORLDS_THREEJS_OWNER_IDS ?? "").trim() === "blender-owners" ? idsOf(env.BLOCKY_WORLDS_BLENDER_OWNER_IDS) : idsOf(env.BLOCKY_WORLDS_THREEJS_OWNER_IDS));
/** true only for a listed owner's run; never for anyone else, whatever the other switches say */
export const usesThreejs = (run, env = process.env) => Boolean(run?.user_id) && threejsOwners(env).includes(run.user_id);
/** the steps for this run: Three.js for a listed owner, else EXACTLY what `existing(run)` (the worker's pickSteps) gives */
export const stepsForRun = (run, { threejs, existing, env = process.env }) => (threejs && usesThreejs(run, env) ? threejs : existing(run));

/** the run's voice as the port reads it: [{ word, start, end }] */
export function wordsOf(words) {
  return (words ?? []).map((w) => ({ word: String(w.word ?? w.text ?? w.w ?? ""), start: Number(w.start ?? w.s ?? w.t0 ?? 0), end: Number(w.end ?? w.e ?? w.t1 ?? 0) })).filter((w) => w.word);
}

// THE PLANNER'S PROGRESS from its own log lines (no change in the planner): the "directing" band of the page (10-42 %)
const PLANNER_STEPS = [[/script given/, 12, "reading the script"], [/story objects:/, 20, "the story's things"], [/build stills|BUILT:/, 26, "building the story's things"], [/location plan try/, 32, "the places"], [/rows try/, 38, "every shot"], [/free checks:/, 41, "checking the plan"]];
export function progressOf(line) {
  const m = String(line).match(/^PROGRESS (\{.*\})\s*$/);
  if (m) { try { const p = JSON.parse(m[1]); return { stage: p.stage, pct: p.pct, detail: p.detail ?? "" }; } catch { return null; } }
  for (const [re, pct, detail] of PLANNER_STEPS) if (re.test(line)) return { stage: "directing", pct, detail };
  return null;
}

const run = (node, args, env, log, onLine = null, onFeed = null) => new Promise((resolve) => {
  let err = "", buf = "";
  const p = spawn(node, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (b) => { buf += String(b); const parts = buf.split("\n"); buf = parts.pop(); parts.filter(Boolean).forEach((l) => {
    const fm = l.match(/^(FEEDSHOTS|FEEDSHOT) (.*)$/); if (fm) { try { onFeed?.(fm[1], JSON.parse(fm[2])); } catch { /* */ } return; }
    const pr = progressOf(l); if (pr) onLine?.(pr); if (!/^PROGRESS /.test(l)) log(`threejs: ${l}`); }); });
  p.stderr.on("data", (b) => { err = (err + String(b)).slice(-6000); });
  p.on("close", (code) => resolve({ code, err }));
});

export function makeThreejsSteps({ base, anthropicKey, cfg, env = process.env, node = process.execPath, finalOn = "pod", podClient = null }) {
  const childEnv = (pod = null) => ({ PATH: env.PATH, SystemRoot: env.SystemRoot, HOME: env.HOME, TMPDIR: env.TMPDIR, ANTHROPIC_API_KEY: anthropicKey, RUNPOD_API_KEY: env.RUNPOD_API_KEY,
    THREEJS_GPU: env.THREEJS_GPU, PLAYWRIGHT_BROWSERS_PATH: env.PLAYWRIGHT_BROWSERS_PATH,
    // the RunPod client reads its keys from the environment in the worker image (runpod/client.mjs loadEnv)
    BLOCKY_WORLDS_KEYS_FROM_ENV: env.BLOCKY_WORLDS_KEYS_FROM_ENV, SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
    ...(pod?.file ? { THREEJS_POD: pod.file } : {}) });
  const book = (dir, L, key, usd) => { L.costs[key] = +((Number(L.costs[key]) || 0) + (Number(usd) || 0)).toFixed(5); try { fs.writeFileSync(path.join(dir, "costs.json"), JSON.stringify(L.costs)); } catch { /* the runner books from L */ } };
  const client = async () => podClient ?? (await import("../pod/client.mjs"));
  // ONE pod per run folder: started with the voice, used by direct and final, terminated at the end or on a failure
  const PODS = new Map(), PROG = new Map(), FEEDS = new Map();
  const ensurePod = (dir, L, log) => {
    if (finalOn !== "pod") return null;
    if (!PODS.has(dir)) {
      L?.check?.("threejs render pod", cfg.threejsPodWorstUsd ?? 0.2);   // the spend guard before paying for a GPU
      const p = client().then((C) => C.startPod({ log, label: path.basename(dir).slice(0, 12) }));
      p.catch(() => {});   // read by direct / final
      PODS.set(dir, p);
    }
    return PODS.get(dir);
  };
  const endPod = async (dir, L, log) => {
    const p = PODS.get(dir); if (!p) return 0;
    PODS.delete(dir);
    try { const pod = await p; const C = await client(); const usd = await C.terminate(pod, log); book(dir, L, "threejs_gpu", usd); return usd; } catch { return 0; }
  };
  return {
    ...base,   // plan, mix, outputs: the Studio steps, unchanged
    /** the production voice (unchanged) + THE RENDER POD STARTED NOW, so it is warm when the stills begin */
    async voice(a) {
      try { ensurePod(a.dir, a.L, a.log ?? console.log); } catch (e) { (a.log ?? console.log)(`threejs: the render pod was not started: ${e?.message ?? e}`); }
      return base.voice(a);
    },
    /** the Three.js port: the v2 planner (one round, repairs in code) + stills through the framing gate + repairs */
    async direct({ script, dir, L, card = null, log = console.log, onProgress = null }) {
      const D = threejsDir(dir); tidy(D); fs.mkdirSync(path.join(D, "voice"), { recursive: true });
      // THE LIVE FEED (owner 2026-11-27, docs/in-this-town-live-feed.md): written here only, never fatal
      const F = await import("../pod/feed.mjs").then((m) => m.makeFeed({ runId: path.basename(dir), env, log })).catch(() => null);
      FEEDS.set(dir, F);
      const prog = (p) => { try { onProgress?.(p); } catch { /* never fatal */ } try { if (p?.stage && p.stage !== "previews" && p.stage !== "fixing") F?.step(p.stage, p.detail ?? ""); else if (p?.stage) F?.step(p.stage, F.feed.step.detail || p.detail || ""); } catch { /* */ } };
      const onFeed = (kind, x) => { try { if (kind === "FEEDSHOTS") F?.shots(x); else F?.shot(x.n, x); } catch { /* */ } };
      PROG.set(dir, prog);
      prog({ stage: "directing", pct: 10, detail: "starting" });
      fs.writeFileSync(path.join(D, "lines_in.json"), JSON.stringify({ title: script.title, lines: script.lines.map((l) => l.text ?? l) }));
      // the run's voice (paid and timed by the voice step; the runner keeps it in voice-result.json) + the mix
      let voice = null; try { voice = JSON.parse(fs.readFileSync(path.join(dir, "voice-result.json"), "utf8")); } catch { /* none */ }
      const words = wordsOf(voice?.words);
      const stop = async (reason, extra = {}) => { await endPod(dir, L, log); return { plan: null, report: { finished: { reason, ...extra } } }; };
      if (!words.length) return stop("the Three.js engine found no timed voice (voice-result.json)");
      fs.writeFileSync(path.join(D, "voice", "words.json"), JSON.stringify(words));
      const mix = fs.existsSync(path.join(dir, "mix.m4a")) ? path.join(dir, "mix.m4a") : voice?.wav ? path.join(dir, ...String(voice.wav).split(/[\\/]/)) : null;
      if (mix) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", mix, "-ar", "48000", "-ac", "2", path.join(D, "voice", "audio_mix.wav")]);
      // the pod (started with the voice; a "Try again" that reused its voice starts it here)
      let pod = null;
      if (finalOn === "pod") {
        try { pod = await ensurePod(dir, L, log); } catch (e) { PODS.delete(dir); return stop(`no working GPU pod: ${String(e?.message ?? e).slice(0, 300)}`); }
        const C = await client();
        C.savePod(pod, path.join(D, "pod.json"));   // the planner / renderer processes open it from here
        // THE CAST TO THE POD NOW, while the planner works (the first stills round then waits for no files)
        try {
          const CAST = path.join(ROOT, "reference", "blocky-worlds", "threejs", "cast2");
          const cast = fs.readdirSync(CAST).filter((f) => /\.(glb|json)$/.test(f) && !f.startsWith("_")).map((f) => `reference/blocky-worlds/threejs/cast2/${f}`);
          await C.preload(pod, cast, log);
        } catch (e) { log(`threejs: cast preload skipped (${String(e?.message ?? e).slice(0, 120)})`); }
      }
      const cap = Math.min(cfg.runCapUsd ?? 1, Number(card?.cap_usd) > 0 ? Number(card.cap_usd) : Infinity);
      L.check?.("threejs planner", 0.35, { agent: true });   // the worst case of one planner round, before it is sent
      const a = await run(node, [path.join(PORT, "storyV2.mjs"), "--name", "run", "--out", D, "--lines-file", path.join(D, "lines_in.json"), "--cap", String(Math.min(0.35, cap)), "--yes"], childEnv(pod), log, prog);
      const calls = fs.existsSync(path.join(D, "calls.json")) ? JSON.parse(fs.readFileSync(path.join(D, "calls.json"), "utf8")) : [];
      book(dir, L, "threejs_planner", calls.reduce((s, c) => s + (Number(c.usd) || 0), 0));
      if (a.code !== 0) return stop(`the Three.js planner failed: ${a.err.slice(-300)}`);
      L.check?.("threejs ai look", 0.1);
      // (on the pod path the same run also writes the final's segment jobs: the stills + repairs are not done twice)
      const b = await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--ai", "5", "--yes", ...(finalOn === "pod" ? ["--final", "--jobs-only"] : [])], childEnv(pod), log, prog, onFeed);
      await F?.flush();
      const R = fs.existsSync(path.join(D, "render_result.json")) ? JSON.parse(fs.readFileSync(path.join(D, "render_result.json"), "utf8")) : null;
      book(dir, L, "threejs_ai_look", R?.aiUsd ?? 0);
      if (!R) return stop(`the Three.js stills failed: ${b.err.slice(-300)}`);
      // REFUSED (a key shot or over 10% still failing after the repairs): no plan -> the runner fails the run -> the refund
      if (R.refused) return { ...(await stop(`Three.js gate: ${R.refusedWhy}`, { code: "QUALITY_GATE" })), report: { finished: { code: "QUALITY_GATE", reason: `Three.js gate: ${R.refusedWhy}` }, threejs: R } };
      prog({ stage: "fixing", pct: 62, detail: `${R.stillsPass ?? "?"} of ${R.rows} shots pass` });
      return { plan: { shots: Array.from({ length: R.rows }, (_, i) => ({ id: i + 1 })), bible: { homes: { threejs: true } } }, report: { threejs: R, repairs: R.repairs, pod: pod ? { id: pod.id, gpu: pod.gpu, readyS: pod.readyS } : null }, threejs: { dir: D } };
    },
    /** the final: on the same GPU pod (one more pod if that one died), the mp4 back here; the pod always terminated */
    async final({ dir, L, log = console.log }) {
      const D = threejsDir(dir), prog = PROG.get(dir) ?? (() => {});
      L.check?.("threejs final", cfg.threejsFinalWorstUsd ?? 0.25);   // the spend guard before paying for the GPU
      try {
        let r;
        if (finalOn === "local") r = await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--final", "--ai", "0"], childEnv(), log);
        else {
          const haveJobs = fs.existsSync(path.join(D, "final")) && fs.readdirSync(path.join(D, "final")).some((s) => /^seg\d+$/.test(s));
          r = haveJobs ? { code: 0, err: "" } : await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--final", "--jobs-only", "--ai", "0"], childEnv(), log);
          if (r.code !== 0) throw Object.assign(new Error(`the Three.js final jobs failed: ${r.err.slice(-300)}`), { code: "RENDER_FAILED" });
          const C = await client(), segDirs = fs.readdirSync(path.join(D, "final")).filter((s) => /^seg\d+$/.test(s)).sort().map((s) => path.join(D, "final", s));
          const go = async (pod) => C.final(pod, { segDirs, audio: path.join(D, "voice", "audio_mix.wav"), out: D }, { onProgress: (d, n) => n && prog({ stage: "rendering", pct: 62 + 30 * (d / n), detail: `${Math.min(d, n - 1)} of ${n - 1} parts` }) });
          prog({ stage: "rendering", pct: 62, detail: "rendering the video" });
          let pod = await ensurePod(dir, L, log);
          if (fs.existsSync(path.join(D, "pod.json"))) { const st = await C.openPod(path.join(D, "pod.json")); pod.box.next = st.box.next; pod.box.sent = st.box.sent; pod.file = st.file; }   // the slots the renderer used
          try { await go(pod); }
          catch (e) {   // the pod died / failed: one fresh pod (it starts with nothing: the files go again)
            log(`threejs: the final failed on pod ${pod.id} (${String(e.message).slice(0, 160)}): one more pod`);
            await endPod(dir, L, log);
            L.check?.("threejs final retry", cfg.threejsFinalWorstUsd ?? 0.25);
            pod = await ensurePod(dir, L, log); await go(pod);
          }
          r = { code: 0, err: "" };
        }
        const f = path.join(D, "video.mp4");
        if (r.code !== 0 || !fs.existsSync(f)) throw Object.assign(new Error(`the Three.js final failed: ${r.err.slice(-300)}`), { code: "RENDER_FAILED" });
        prog({ stage: "finishing", pct: 93, detail: "finishing up" });
        try { await FEEDS.get(dir)?.video(); } catch { /* never fatal */ }
        return { final: f, noMusic: null, frames: null, jobs: null, wallSec: null, gate: null, cuts: null, mix: null };
      } catch (e) { throw Object.assign(e, { code: e.code ?? "RENDER_FAILED" }); }
      finally { await endPod(dir, L, log); }
    },
    /** our pods left by a run that died between its steps (older than maxMin): terminated */
    async sweepPods(opts = {}) { if (finalOn !== "pod") return 0; const C = await client(); return C.sweep(opts); },
  };
}

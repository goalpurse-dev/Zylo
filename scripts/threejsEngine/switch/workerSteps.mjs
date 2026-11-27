// THE ENGINE SWITCH (owner-only): the Three.js engine as an OPTION of the Studio worker (scripts/blockyWorlds/
// studioWorker/), built like the Blender kit option (blenderKit/workerSteps.mjs): the same queue, claim, heartbeat,
// stages, ledger, SPEND GUARD (runner.mjs gate() before the voice and the director; L.check() before each paid step
// here) and REFUND ON FAILURE (runner.mjs failRun: failed once, refunded once), with `direct` and `final` swapped for
// the Three.js port (scripts/threejsEngine/port/).
// OWNER ONLY (owner 2026-11-27: "customers get exactly what they get today"): a run uses Three.js ONLY when its user is
// listed in BLOCKY_WORLDS_THREEJS_OWNER_IDS. Every other run is decided by the worker's existing pickSteps (the
// Blender / Studio choice), untouched. BLOCKY_WORLDS_RENDER_ENGINE (the Blender switch) is not read here.
// The engine is SAVED ON THE RUN (blocky_worlds_runs.render.engine = "threejs", owner runs only; the `engine` column is
// the queue's and is never touched).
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

/** the owner ids that get Three.js (empty = nobody) */
// ("blender-owners" = the same ids as BLOCKY_WORLDS_BLENDER_OWNER_IDS, the owner's auth user id set at the Blender launch)
const idsOf = (v) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const threejsOwners = (env = process.env) => (String(env.BLOCKY_WORLDS_THREEJS_OWNER_IDS ?? "").trim() === "blender-owners" ? idsOf(env.BLOCKY_WORLDS_BLENDER_OWNER_IDS) : idsOf(env.BLOCKY_WORLDS_THREEJS_OWNER_IDS));
/** true only for a listed owner's run; never for anyone else, whatever the other switches say */
export const usesThreejs = (run, env = process.env) => Boolean(run?.user_id) && threejsOwners(env).includes(run.user_id);
/** the steps for this run: Three.js for a listed owner, else EXACTLY what `existing(run)` (the worker's pickSteps) gives */
export const stepsForRun = (run, { threejs, existing, env = process.env }) => (threejs && usesThreejs(run, env) ? threejs : existing(run));

const run = (node, args, env, log) => new Promise((resolve) => {
  let err = "";
  const p = spawn(node, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (b) => String(b).split("\n").filter(Boolean).forEach((l) => log(`threejs: ${l}`)));
  p.stderr.on("data", (b) => { err = (err + String(b)).slice(-6000); });
  p.on("close", (code) => resolve({ code, err }));
});

/** the run's voice as the port reads it: [{ word, start, end }] */
export function wordsOf(words) {
  return (words ?? []).map((w) => ({ word: String(w.word ?? w.text ?? w.w ?? ""), start: Number(w.start ?? w.s ?? w.t0 ?? 0), end: Number(w.end ?? w.e ?? w.t1 ?? 0) })).filter((w) => w.word);
}

export function makeThreejsSteps({ base, anthropicKey, cfg, env = process.env, node = process.execPath, finalOn = "runpod" }) {
  const childEnv = () => ({ PATH: env.PATH, SystemRoot: env.SystemRoot, HOME: env.HOME, TMPDIR: env.TMPDIR, ANTHROPIC_API_KEY: anthropicKey, RUNPOD_API_KEY: env.RUNPOD_API_KEY,
    THREEJS_GPU: env.THREEJS_GPU, PLAYWRIGHT_BROWSERS_PATH: env.PLAYWRIGHT_BROWSERS_PATH,
    // the RunPod client reads its keys from the environment in the worker image (runpod/client.mjs loadEnv)
    BLOCKY_WORLDS_KEYS_FROM_ENV: env.BLOCKY_WORLDS_KEYS_FROM_ENV, SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY });
  const book = (dir, L, key, usd) => { L.costs[key] = +((Number(L.costs[key]) || 0) + (Number(usd) || 0)).toFixed(5); try { fs.writeFileSync(path.join(dir, "costs.json"), JSON.stringify(L.costs)); } catch { /* the runner books from L */ } };
  return {
    ...base,   // voice (the production ElevenLabs voice), plan, mix, outputs: the Studio steps, unchanged
    /** the Three.js port: the v2 planner (one round, repairs in code) + stills through the framing gate + repairs */
    async direct({ script, dir, L, card = null, log = console.log }) {
      const D = threejsDir(dir); tidy(D); fs.mkdirSync(path.join(D, "voice"), { recursive: true });
      fs.writeFileSync(path.join(D, "lines_in.json"), JSON.stringify({ title: script.title, lines: script.lines.map((l) => l.text ?? l) }));
      // the run's voice (paid and timed by the voice step; the runner keeps it in voice-result.json) + the mix
      let voice = null; try { voice = JSON.parse(fs.readFileSync(path.join(dir, "voice-result.json"), "utf8")); } catch { /* none */ }
      const words = wordsOf(voice?.words);
      if (!words.length) return { plan: null, report: { finished: { reason: "the Three.js engine found no timed voice (voice-result.json)" } } };
      fs.writeFileSync(path.join(D, "voice", "words.json"), JSON.stringify(words));
      const mix = fs.existsSync(path.join(dir, "mix.m4a")) ? path.join(dir, "mix.m4a") : voice?.wav ? path.join(dir, ...String(voice.wav).split(/[\\/]/)) : null;
      if (mix) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", mix, "-ar", "48000", "-ac", "2", path.join(D, "voice", "audio_mix.wav")]);
      const cap = Math.min(cfg.runCapUsd ?? 1, Number(card?.cap_usd) > 0 ? Number(card.cap_usd) : Infinity);
      L.check?.("threejs planner", 0.35, { agent: true });   // the worst case of one planner round, before it is sent
      const a = await run(node, [path.join(PORT, "storyV2.mjs"), "--name", "run", "--out", D, "--lines-file", path.join(D, "lines_in.json"), "--cap", String(Math.min(0.35, cap)), "--yes"], childEnv(), log);
      const calls = fs.existsSync(path.join(D, "calls.json")) ? JSON.parse(fs.readFileSync(path.join(D, "calls.json"), "utf8")) : [];
      book(dir, L, "threejs_planner", calls.reduce((s, c) => s + (Number(c.usd) || 0), 0));
      if (a.code !== 0) return { plan: null, report: { finished: { reason: `the Three.js planner failed: ${a.err.slice(-300)}` } } };
      L.check?.("threejs ai look", 0.1);
      const b = await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--ai", "5", "--yes"], childEnv(), log);
      const R = fs.existsSync(path.join(D, "render_result.json")) ? JSON.parse(fs.readFileSync(path.join(D, "render_result.json"), "utf8")) : null;
      book(dir, L, "threejs_ai_look", R?.aiUsd ?? 0);
      if (!R) return { plan: null, report: { finished: { reason: `the Three.js stills failed: ${b.err.slice(-300)}` } } };
      // REFUSED (a key shot or over 10% still failing after the repairs): no plan -> the runner fails the run -> the refund
      if (R.refused) return { plan: null, report: { finished: { code: "QUALITY_GATE", reason: `Three.js gate: ${R.refusedWhy}` }, threejs: R } };
      return { plan: { shots: Array.from({ length: R.rows }, (_, i) => ({ id: i + 1 })), bible: { homes: { threejs: true } } }, report: { threejs: R, repairs: R.repairs }, threejs: { dir: D } };
    },
    /** the final: on a RunPod GPU pod (the pinned image of port/gpuRender.mjs) or, for tests, on this machine */
    async final({ dir, L, log = console.log }) {
      const D = threejsDir(dir);
      L.check?.("threejs final", cfg.threejsFinalWorstUsd ?? 0.25);   // the spend guard before paying for the GPU
      let r;
      if (finalOn === "local") r = await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--final", "--ai", "0"], childEnv(), log);
      else {   // the segment jobs here, the render on a GPU pod (one pass), the mp4 delivered back
        r = await run(node, [path.join(PORT, "renderV2.mjs"), "--dir", D, "--final", "--jobs-only", "--ai", "0"], childEnv(), log);
        // a pod that falls back to software rendering is stopped by gpuRender (exit 2): a new pod, at most 3 tries
        for (let k = 0; k < 3 && r.code === 0 ? true : false; k++) {
          r = await run(node, [path.join(PORT, "gpuRender.mjs"), "--order", D, "--passes", "1", "--deliver", path.join(D, "video.mp4"), "--yes"], childEnv(), log);
          try { const g = JSON.parse(fs.readFileSync(path.join(D, "gpu_final.json"), "utf8")); book(dir, L, "threejs_gpu", g.podCostUsd ?? 0); fs.renameSync(path.join(D, "gpu_final.json"), path.join(D, `gpu_final_${k + 1}.json`)); } catch { /* none */ }
          if (r.code !== 2) break;
          log(`threejs: the GPU pod rendered in software: a new pod (${k + 2} of 3)`);
          L.check?.("threejs final retry", cfg.threejsFinalWorstUsd ?? 0.25);
          r = { code: 0, err: "" };
        }
      }
      const f = path.join(D, "video.mp4");
      if (r.code !== 0 || !fs.existsSync(f)) throw Object.assign(new Error(`the Three.js final failed: ${r.err.slice(-300)}`), { code: "RENDER_FAILED" });
      return { final: f, noMusic: null, frames: null, jobs: null, wallSec: null, gate: null, cuts: null, mix: null };
    },
  };
}

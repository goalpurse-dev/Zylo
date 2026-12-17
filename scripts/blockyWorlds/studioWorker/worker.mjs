// Blocky Worlds STUDIO WORKER (soft launch 2026-11-13): a small CPU process (one Fly machine, docs/blocky-worlds-launch.md)
// that pulls queued Studio runs from the database ONE at a time, runs the Studio v3 loop (runner.mjs + steps.mjs: the
// voice, the Sonnet director with its RunPod previews + checker + one fix round, the final on RunPod), uploads the video
// and moves the run's stage as it goes. More machines = more videos at once (each takes one run; the claim is atomic).
//   node scripts/blockyWorlds/studioWorker/worker.mjs            the loop (the container's command)
//   node ... worker.mjs --check                                  which secrets are set (names only) + a read-only DB ping
//   node ... worker.mjs --once                                   take at most one run, then exit
//   node ... worker.mjs --smoke                                  imports every module + the Blender engine's free checks
//                                                                (the image build runs it): no key, no call
//   node ... worker.mjs --check-blender                          the Blender engine end to end in this image: the free
//                                                                checks + ONE paid still (<= $0.05); never takes a run
// It says hello every ~30 s (blocky_worlds_workers): blocky-worlds-api refuses a start (nothing charged) without one.
// It does not take a run while paid calls are off or the emergency cap is reached (the run waits; the sweeper fails and
// refunds it after maxWaitMin if nobody can take it).
// SIGTERM (a deploy, a stop): stops taking runs; a run in progress is failed and refunded at once (WORKER_RESTART), so
// deploy the worker while it is idle (the launch doc says how to check). A studio-lane job (voice / finish) too.
// Zyvo connector jobs run in the STUDIO LANE (studioLane.mjs): a child process at nice 19 beside the video loop, so a
// full video never waits behind a finish.
import fs from "node:fs";
import { decide } from "../../../supabase/functions/_shared/blockyWorlds/guard.js";
import { makeStudioRuns } from "../../../supabase/functions/_shared/blockyWorlds/studioRuns.js";
import { STUDIO } from "../../../supabase/functions/_shared/blockyWorlds/studio.js";
import { describeConfig, keysFromEnv, loadConfig } from "./config.mjs";
import { restDb, restStorage } from "./rest.mjs";
import { runStudioRun } from "./runner.mjs";

const argv = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (m) => console.log(`[studio-worker ${new Date().toISOString().slice(11, 19)}] ${m}`);

if (argv.includes("--smoke")) {
  // every module the loop can load, imported once (the Docker build fails on a missing file); no key is read
  keysFromEnv();
  await import("./steps.mjs");
  await import("./studioJobs.mjs");
  await import("./studioLane.mjs");
  await import("../blenderKit/workerSteps.mjs");
  await import("../blenderKit/director.mjs");
  await import("../blenderKit/notes.mjs");
  say(`smoke ok: steps, runner, config (engine ${STUDIO.endpoint}, model ${STUDIO.model}, ${STUDIO.rounds} fix round)`);
  // THE BLENDER ENGINE (free checks): python3 + PIL, the kit, shotcheck / kitmap / contact, ffmpeg: a miss FAILS the build
  const { localChecks, report } = await import("./blenderCheck.mjs");
  if (!report(localChecks(), (m) => say(`blender ${m}`))) { say("smoke FAILED: the Blender engine cannot run in this image"); process.exit(1); }
  // THE THREE.JS ENGINE (owner-only option): its steps import, and one still renders in this image's Chromium; a miss
  // FAILS the build (nothing is deployed)
  if (process.env.THREEJS_SMOKE !== "0") {
    await import("../../threejsEngine/switch/workerSteps.mjs");
    const { spawnSync } = await import("node:child_process");
    const r = spawnSync(process.execPath, ["scripts/threejsEngine/switch/smoke.mjs"], { encoding: "utf8", timeout: 240000 });
    if (r.status !== 0) { say(`smoke FAILED: the Three.js engine cannot render in this image: ${(r.stderr || r.stdout).slice(-400)}`); process.exit(1); }
    say(`threejs ${r.stdout.trim().split("\n").pop()}`);
  }
  process.exit(0);
}
if (argv.includes("--check-blender")) {
  // the dry check of the Blender engine inside the built image: the free checks + ONE paid still (a few cents, refused
  // over $0.05). It never touches the run queue (no claim, no hello)
  const { localChecks, gpuStill, report } = await import("./blenderCheck.mjs");
  const items = localChecks();
  let still = { ok: false, detail: "skipped: a free check failed", usd: 0 };
  if (items.every((i) => i.ok)) {
    try { still = await gpuStill({ log: (m) => say(m) }); } catch (e) { still = { ok: false, detail: String(e?.message ?? e).slice(0, 300), usd: 0 }; }
  }
  items.push({ name: `one still on the Blender endpoint (cost $${Number(still.usd ?? 0).toFixed(4)})`, ok: still.ok, detail: still.detail });
  const ok = report(items, (m) => say(m));
  say(ok ? "check-blender: ALL PASS" : "check-blender: FAILED");
  process.exit(ok ? 0 : 1);
}
if (argv.includes("--check")) {
  for (const [k, v] of Object.entries(describeConfig())) say(`${k}: ${v}`);
  let cfg;
  try { cfg = loadConfig(); } catch (e) { say(`NOT READY: ${e.message}`); process.exit(1); }
  const db = restDb({ url: cfg.supabaseUrl, key: cfg.serviceKey });
  const g = await db.gateState();
  const d = decide(g.settings, g.counts, 0, { kind: "studio" });
  say(`database: ${g.settings ? "reachable" : "NOT reachable"}; paid calls ${g.settings?.paid_calls === false ? "OFF" : "on"}; spent 24 h $${Number(g.counts?.spent_24h ?? 0).toFixed(2)} of $${g.settings?.daily_cap_usd ?? "?"}; would take runs: ${d.ok ? "yes" : `no (${d.reason})`}`);
  process.exit(0);
}

const cfg = loadConfig();
keysFromEnv();
const { makeSteps } = await import("./steps.mjs");
const { ledger } = await import("../studio/ledger.mjs");
const db = restDb({ url: cfg.supabaseUrl, key: cfg.serviceKey });
const storage = restStorage({ url: cfg.supabaseUrl, key: cfg.serviceKey });
const { restStudio } = await import("./studioJobs.mjs");
const { startLane } = await import("./studioLane.mjs");
const studioDb = restStudio({ url: cfg.supabaseUrl, key: cfg.serviceKey });
let studioSweptAt = 0;
const { geminiGate } = await import("./geminiGate.mjs");
const steps = makeSteps({ anthropicKey: cfg.anthropicKey, elevenKey: cfg.elevenKey, geminiKey: cfg.geminiKey,
  geminiFor: geminiGate({ supabaseUrl: cfg.supabaseUrl, serviceKey: cfg.serviceKey, geminiKey: cfg.geminiKey }) });
// the Blender kit engine (blenderKit/workerSteps.mjs): OFF by default, owner-only. Used for a run only when
// BLOCKY_WORLDS_RENDER_ENGINE=blender AND the run's user is in BLOCKY_WORLDS_BLENDER_OWNER_IDS; everyone else keeps Studio
const { makeBlenderSteps, pickSteps } = await import("../blenderKit/workerSteps.mjs");
const blenderSteps = makeBlenderSteps({ base: steps, anthropicKey: cfg.anthropicKey, cfg: STUDIO });
// THE THREE.JS ENGINE (scripts/threejsEngine/switch/workerSteps.mjs): OWNER ONLY. A run uses it only when its user is in
// BLOCKY_WORLDS_THREEJS_OWNER_IDS; every other run gets exactly pickSteps' choice below. A load error keeps it off.
let threejsSteps = null, stepsForRun = null;
try {
  const T = await import("../../threejsEngine/switch/workerSteps.mjs");
  threejsSteps = T.makeThreejsSteps({ base: steps, anthropicKey: cfg.anthropicKey, elevenKey: cfg.elevenKey, cfg: STUDIO, ...(process.env.THREEJS_FINAL_ON === "local" ? { finalOn: "local" } : {}) });   // (local test mode: the laptop GPU)
  stepsForRun = T.stepsForRun;
  if (T.threejsOwners().length) say(`Three.js engine ON for ${T.threejsOwners().length} owner id(s) only`);
} catch (e) { say(`Three.js engine not loaded (everyone keeps today's engine): ${e?.message ?? e}`); }
if (String(process.env.BLOCKY_WORLDS_RENDER_ENGINE ?? "").trim().toLowerCase() === "blender") say(process.env.BLOCKY_WORLDS_BLENDER_ACCESS === "everyone" ? "Blender kit engine ON for all users" : `Blender kit engine ON for ${String(process.env.BLOCKY_WORLDS_BLENDER_OWNER_IDS ?? "").split(",").filter((s) => s.trim()).length} owner id(s); every other run stays on Studio`);
fs.mkdirSync(cfg.workDir, { recursive: true });

const control = { stop: null };
let current = null, currentStudio = null, lane = null, stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  say(`${signal}: no new runs${current ? `; run ${current.id} is failed and refunded (WORKER_RESTART)` : ""}`);
  if (current) {
    control.stop = { code: "WORKER_RESTART", message: `the worker was stopped (${signal}) while making it` };
    // (owner 2026-11-28) a review visit is never failed by a restart: the review goes back to waiting (its last pack)
    if (current.render?.engine === "threejs" && current.render?.review) await db.updateRun(current.id, { status: "plan", worker_id: null, studio_stage: "review", render: { engine: "threejs", review: { ...current.render.review, paused: true, resume: false, active: false, at: new Date().toISOString(), broke: `worker restart (${signal})` } } }).catch((e) => say(`review re-pause failed: ${e?.message ?? e}`));
    else await makeStudioRuns({ db, log: say }).failRun(current, "WORKER_RESTART", control.stop.message, { worker: cfg.workerId }).catch((e) => say(`fail write: ${e?.message ?? e} (the sweeper refunds it)`));
  }
  if (currentStudio) {
    // a voice / finish in progress: its lane is stopped, the job failed and refunded now (never left for the sweep)
    lane?.kill();
    await studioDb.update(currentStudio.id, { status: "failed", stage: "failed", error_code: "WORKER_RESTART", error_message: "Our studio restarted while making it. Your credits were given back.", finished_at: new Date().toISOString() }, cfg.workerId).catch(() => {});
    await studioDb.refund(currentStudio.id, "worker_restart").catch((e) => say(`studio refund: ${e?.message ?? e} (the sweep refunds it)`));
  }
  await db.workerGone(cfg.workerId);
  setTimeout(() => process.exit(0), 1500);
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

say(`worker ${cfg.workerId} (version ${cfg.version}) up; polling every ${cfg.pollSec} s`);
// THE THREE.JS RENDER PODS (owner-only): one of ours left running by a run that died between its steps (over 40 min old)
// is terminated at start-up and after every run; never fatal
// (owner 2026-11-28) THE LOW-BALANCE WARNING: the RunPod balance at start-up and after every run; under $3 -> an alert the
// sweeper mails to the owner + threejs-live/_status/balances.json, which the owner's chat shows. (Anthropic has no balance
// API: a "credit balance is too low" answer is alerted when it happens, see the runner.)
const LOW_USD = Number(process.env.RUNPOD_LOW_USD ?? 20);   // (owner 2026-11-29: the RunPod low-balance alert at $20)
async function checkBalances(where) {
  try {
    if (!threejsSteps) return;
    const C = await import("../../threejsEngine/pod/client.mjs"), rp = await C.podBalance();
    const body = { runpod: rp, low: rp != null && rp < LOW_USD, at: new Date().toISOString(), where };
    await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/blocky-worlds-renders/threejs-live/_status/balances.json`, { method: "POST", headers: { Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", "x-upsert": "true" }, body: JSON.stringify(body) }).catch(() => {});
    say(`balances (${where}): RunPod $${rp == null ? "?" : rp.toFixed(2)}${body.low ? " LOW" : ""}`);
    if (body.low) await db.alert?.("runpod_low_balance", `RunPod balance is low: $${rp.toFixed(2)}`, `The RunPod account has $${rp.toFixed(2)} left (under $${LOW_USD}). In This Town videos need a GPU pod from RunPod: top it up before orders fail.`).catch(() => {});
  } catch (e) { say(`balance check skipped: ${e?.message ?? e}`); }
}
checkBalances("start-up");
// (owner 2026-12-02) ORDER HEALTH (health.mjs): the checks the API reads before charging, the 3-in-a-row outage switch
const HEALTH = await import("./health.mjs").catch((e) => { say(`health checks not loaded: ${e?.message ?? e}`); return null; });
const healthNow = async () => { try { if (!HEALTH || !threejsSteps) return; const C = await import("../../threejsEngine/pod/client.mjs"); await HEALTH.healthCheck({ anthropicKey: cfg.anthropicKey, elevenKey: cfg.elevenKey, podBalance: C.podBalance, bundleUrl: () => C.bundleUrl(), say }); } catch (e) { say(`health check skipped: ${e?.message ?? e}`); } };
const sweepPods = () => threejsSteps?.sweepPods?.({ maxMin: 40, log: say }).then((n) => n && say(`render pods swept: ${n}`)).catch((e) => say(`render pod sweep skipped: ${e?.message ?? e}`));
sweepPods();
let hello = 0, idleNote = 0;
// IDLE BACKOFF (owner 2026-12-16, API calls): each poll is 4 requests (settings + guard + 2 claims), every 10 s on every
// worker made ~390k of the project's ~1.3M daily API requests. While nothing waits the wait grows 10 -> 15 -> 23 -> 30 s
// (IDLE_MAX_SEC); any claimed run or studio job resets it. The gate (paid switch + emergency cap) is read at most once a
// minute while idle: runner.mjs reads it again before every paid step, so a run is never started on a stale "open".
const IDLE_MAX_SEC = Math.max(cfg.pollSec, Number(process.env.BLOCKY_WORLDS_IDLE_MAX_SEC) || 30), GATE_TTL_MS = 60_000;
let idleSec = cfg.pollSec, gate = null, gateAt = 0;
const RUN_LANE = (process.argv.includes("--lane") ? process.argv[process.argv.indexOf("--lane") + 1] : process.env.BLOCKY_WORLDS_RUN_LANE ?? "all").toLowerCase();
if (RUN_LANE !== "all") say(`lane: ${RUN_LANE} (this machine takes free previews only)`);
while (!stopping) {
  try {
    if (Date.now() - hello > STUDIO.heartbeatSec * 1000) { await db.workerSeen(cfg.workerId, { version: cfg.version, busyRun: null }); hello = Date.now(); }
    // the paid switch and the emergency cap: closed -> take nothing (the run waits in line)
    if (!gate || Date.now() - gateAt > GATE_TTL_MS) { gate = await db.gateState(); gateAt = Date.now(); }
    const d = decide(gate.settings, gate.counts, 0, { kind: "studio" });
    if (!d.ok) { if (Date.now() - idleNote > 600000) { say(`not taking runs: ${d.reason}`); idleNote = Date.now(); } gate = null; await sleep(60000); continue; }
    // (owner 2026-11-29) a preview-lane machine (--lane preview) takes free previews only, so one never waits behind a video
    const run = RUN_LANE === "preview" ? await db.claimPreview(cfg.workerId) : await db.claim(cfg.workerId);
    // (owner 2026-12-17: the free preview is off, the preview workers polled every 5 s for nothing) the same idle backoff
    // as the video workers: 10 -> 15 -> 23 -> 30 s while nothing waits, back to 10 s after a run (the video workers
    // take previews too, so a preview never waits longer than one idle poll)
    if (!run && RUN_LANE === "preview") { await sleep(idleSec * 1000); idleSec = Math.min(IDLE_MAX_SEC, Math.round(idleSec * 1.5)); continue; }
    if (!run) {
      // THE ZYVO CONNECTOR (studioJobs.mjs): a voice or a finish when no video run waits (video runs always first;
      // a video that arrives while a finish runs is taken at the next poll, the finish carries on in its lane)
      if (Date.now() - studioSweptAt > 300_000) {
        studioSweptAt = Date.now();
        const n = await studioDb.sweep(); if (n) say(`studio jobs: ${n} stuck job(s) failed and refunded`);
        const old = await studioDb.oldRecordings().catch(() => []);
        if (old.length) { await studioDb.remove(old.map((p) => p.recording?.path).filter(Boolean)); for (const p of old) await studioDb.saveProject(p.id, p.user_id, { recording: null }).catch(() => {}); say(`studio: ${old.length} recording(s) older than 7 days deleted`); }
      }
      // the studio lane (studioLane.mjs): a voice / finish in its own low-priority process; this loop goes straight
      // back to polling for video runs, so a video never waits behind a finish (one lane job at a time)
      if (!lane) {
        const job = await studioDb.claim(cfg.workerId).catch((e) => { say(`studio claim: ${e?.message ?? e}`); return null; });
        if (job) {
          say(`took studio job ${job.id} (${job.kind}) into the studio lane`);
          currentStudio = job;
          lane = startLane(job, { workerId: cfg.workerId, workDir: cfg.workDir, log: say });
          idleSec = cfg.pollSec;
          lane.promise.then(async (r) => {
            say(`studio job ${job.id}: ${r.ok ? "done" : `failed ${r.code}`} ($${(+r.usd || 0).toFixed(4)})`);
            // the lane died before it could write the job's end (a crash, not a refused finish): fail + refund now
            if (!r.ok && (r.code === "LANE_CRASH") && !stopping) {
              await studioDb.update(job.id, { status: "failed", stage: "failed", error_code: "FAILED", error_message: "It didn't work on our side. Your credits were given back.", finished_at: new Date().toISOString() }, cfg.workerId).catch(() => {});
              await studioDb.refund(job.id, "lane_crash").catch((e) => say(`studio refund: ${e?.message ?? e} (the sweep refunds it)`));
            }
          }).finally(() => { lane = null; currentStudio = null; });
        }
      }
      if (argv.includes("--once")) { if (lane) await lane.promise; break; }
      await healthNow();
      await sleep(idleSec * 1000);
      if (!lane) idleSec = Math.min(IDLE_MAX_SEC, Math.round(idleSec * 1.5));
      continue;
    }
    idleSec = cfg.pollSec; gate = null; // busy again: poll at the normal pace and read the gate fresh after this run
    current = run;
    say(`took run ${run.id} ("${String(run.title).slice(0, 60)}", ${run.length_sec} s)`);
    await db.workerSeen(cfg.workerId, { version: cfg.version, busyRun: run.id }).catch(() => {});
    // the hello keeps going during the run (the heartbeat on the run row is the runner's)
    const keep = setInterval(() => { db.workerSeen(cfg.workerId, { version: cfg.version, busyRun: run.id }).catch(() => {}); }, STUDIO.heartbeatSec * 1000);
    try {
      const existing = (x) => pickSteps(x, { studio: steps, blender: blenderSteps });
      const chosen = stepsForRun ? stepsForRun(run, { threejs: threejsSteps, existing }) : existing(run);
      // the engine flag on the owner's run (render.engine; the queue's `engine` column is never touched)
      if (chosen === threejsSteps) { say(`run ${run.id}: the Three.js engine (owner)`); await db.updateRun(run.id, { render: { ...(run.render ?? {}), engine: "threejs" } }).catch((e) => say(`engine flag not saved: ${e?.message ?? e}`)); }
      // (owner 2026-11-27) the runner's progress writes replace the whole render jsonb: on an owner's Three.js run every
      // render write keeps engine: "threejs" (a customer's run gets the plain db, unchanged)
      const reviewKeep = run.render?.review ? { ...run.render.review, paused: false, resume: false, active: true } : null;   // (the director review) the sweeper sees a review visit as a review
      // (owner 2026-11-29) the free preview's fields (and a full video's fromPreview) are kept on every write; the progress
      // carries the time left (etaSec) so the page can say "about 2 minutes left"
      const pvKeep = () => (run.render?.preview ? { preview: { ...run.render.preview, ...(threejsSteps?.previewInfo?.get?.(run.id) ?? {}) } } : {}), fromKeep = run.render?.fromPreview ? { fromPreview: run.render.fromPreview } : {};
      const ETA = { preview: { queued: 190, voice: 170, plan: 140, directing: 110, previews: 70, checking: 60, fixing: 55, rendering: 45, finishing: 10 }, full: { queued: 1260, voice: 1200, plan: 1100, directing: 950, previews: 420, checking: 300, fixing: 260, rendering: 380, finishing: 60 } };
      const etaOf = (stage) => { const t = (run.render?.preview ? ETA.preview : ETA.full)[stage]; return t == null ? null : Math.round(t * (run.render?.preview ? 1 : Math.max(1, (Number(run.length_sec) || 60) / 60))); };
      const runDb = chosen === threejsSteps ? { ...db, updateRun: (id, patch, guard) => db.updateRun(id, patch?.render ? { ...patch, render: { ...patch.render, engine: "threejs", ...(reviewKeep && !patch.render.review ? { review: reviewKeep } : {}), ...(patch.render.preview ? {} : pvKeep()), ...fromKeep, ...(patch.render.progress ? { progress: { ...patch.render.progress, ...(etaOf(patch.render.progress.stage) != null ? { etaSec: etaOf(patch.render.progress.stage) } : {}) } } : {}) } } : patch, guard) } : db;
      const r = await runStudioRun(run, { db: runDb, steps: chosen, storage, makeLedger: ledger, workerId: cfg.workerId, workDir: cfg.workDir, control, keepWork: cfg.keepWork });
      say(`run ${run.id}: ${r.ok ? "done" : `failed ${r.code}`} ($${r.costUsd})`);
      if (HEALTH && !r.paused) await HEALTH.afterOrder({ run, result: r, db, say }).catch(() => {});
    } finally { clearInterval(keep); current = null; hello = 0; sweepPods(); checkBalances("after a run"); }
    if (argv.includes("--once")) break;
  } catch (e) {
    say(`loop error (retrying in 30 s): ${e?.message ?? e}`);
    await sleep(30000);
  }
}
if (!stopping) { await db.workerGone(cfg.workerId); process.exit(0); }

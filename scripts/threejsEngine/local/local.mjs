// LOCAL TEST MODE: one command to start, one to stop (owner 2026-11-29).
//   node scripts/threejsEngine/local/local.mjs start   -> the local server (127.0.0.1:8787) + the local worker, in the background
//   node scripts/threejsEngine/local/local.mjs stop    -> both stopped
//   node scripts/threejsEngine/local/local.mjs status  -> running?, the local orders and what each really cost
// The worker is the real studio worker (scripts/blockyWorlds/studioWorker/worker.mjs) with the CURRENT local code, pointed
// at the local server (its database and storage), drawing on the laptop GPU; the real AI and voice keys are used and logged.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LR = path.join(ROOT, "reference/blocky-worlds/threejs/local_runs"), PIDS = path.join(LR, "pids.json"), PORT = 8787;
const OWNER = process.env.LOCAL_OWNER_ID || "a8ad2f35-6ad4-4071-bdae-4555afd13f51";
const ENV = Object.fromEntries(fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const pids = () => { try { return JSON.parse(fs.readFileSync(PIDS, "utf8")); } catch { return {}; } };
const cmd = process.argv[2] ?? "status";

if (cmd === "start") {
  const p0 = pids(); if ([p0.server, p0.worker].some((x) => x && alive(x))) { console.log("local test mode is already running (stop it first)"); process.exit(0); }
  fs.mkdirSync(LR, { recursive: true });
  const cfg = { ownerId: OWNER, key: `local-${crypto.randomBytes(12).toString("hex")}`, port: PORT, at: new Date().toISOString() };
  fs.writeFileSync(path.join(LR, "config.json"), JSON.stringify(cfg, null, 1));
  const out = (n) => fs.openSync(path.join(LR, `${n}.log`), "a");
  // (owner 2026-11-29) no console windows: every node process of local test mode loads hideWindows.cjs, which starts all
  // their child programs (the stills' browser, python, ffmpeg) hidden
  const HIDE = `--require "${path.join(ROOT, "scripts/threejsEngine/local/hideWindows.cjs").split(path.sep).join("/")}"`, NODE_OPTIONS = [process.env.NODE_OPTIONS, HIDE].filter(Boolean).join(" ");
  const server = spawn(process.execPath, [path.join(ROOT, "scripts/threejsEngine/local/localServer.mjs")], { cwd: ROOT, env: { ...process.env, NODE_OPTIONS }, detached: true, stdio: ["ignore", out("server"), out("server")], windowsHide: true });
  const workEnv = { ...process.env, NODE_OPTIONS, SUPABASE_URL: `http://127.0.0.1:${PORT}`, SUPABASE_SERVICE_ROLE_KEY: cfg.key, ANTHROPIC_API_KEY: ENV.ANTHROPIC_API_KEY, ELEVENLABS_API_KEY: ENV.ELEVENLABS_API_KEY ?? ENV.ELEVENLABS_KEY, RUNPOD_API_KEY: ENV.RUNPOD_API_KEY ?? "local-unused",
    BLOCKY_WORLDS_THREEJS_OWNER_IDS: OWNER, BLOCKY_WORLDS_BLENDER_OWNER_IDS: OWNER, THREEJS_FINAL_ON: "local", THREEJS_LOCAL_CACHE: path.join(LR, "cache"), BLOCKY_WORLDS_WORK_DIR: path.join(LR, "work"), BLOCKY_WORLDS_POLL_SEC: "5", BLOCKY_WORLDS_KEEP_WORK: "1", BLOCKY_WORLDS_WORKER_VERSION: "local", FLY_MACHINE_ID: "laptop", THREEJS_STAGER: process.argv.includes("--no-stager") ? "0" : "1", ...(process.argv.includes("--cache-only") ? { THREEJS_LOCAL_CACHE_ONLY: "1" } : {}) };
  // (a moment for the server to listen before the worker's first poll)
  setTimeout(() => {
    const worker = spawn(process.execPath, [path.join(ROOT, "scripts/blockyWorlds/studioWorker/worker.mjs")], { cwd: ROOT, env: workEnv, detached: true, stdio: ["ignore", out("worker"), out("worker")], windowsHide: true });
    fs.writeFileSync(PIDS, JSON.stringify({ server: server.pid, worker: worker.pid, at: cfg.at }, null, 1));
    server.unref(); worker.unref();
    console.log(`local test mode ON\n  API:    http://127.0.0.1:${PORT}/functions/v1/blocky-worlds-api\n  worker: the laptop GPU, polling every 5 s\n  logs:   ${path.join(LR, "server.log")}, ${path.join(LR, "worker.log")}\n  costs:  ${path.join(LR, "costs.jsonl")}`);
    process.exit(0);
  }, 1200);
} else if (cmd === "stop") {
  const p = pids(); let n = 0;
  for (const k of ["worker", "server"]) if (p[k] && alive(p[k])) { spawnSync("taskkill", ["/PID", String(p[k]), "/T", "/F"], { stdio: "ignore" }); n++; }
  fs.rmSync(PIDS, { force: true });
  console.log(n ? `local test mode OFF (${n} process(es) stopped)` : "local test mode was not running");
} else {
  const p = pids(), on = [p.server, p.worker].map((x) => !!x && alive(x));
  console.log(`server ${on[0] ? "running" : "stopped"}, worker ${on[1] ? "running" : "stopped"}`);
  try { const db = JSON.parse(fs.readFileSync(path.join(LR, "db.json"), "utf8")); for (const r of db.runs.slice(-10)) console.log(`  ${r.id.slice(0, 8)} ${r.status.padEnd(7)} $${Number(r.cost_usd ?? 0).toFixed(3)}  ${r.title}`); } catch { console.log("  no local orders yet"); }
}

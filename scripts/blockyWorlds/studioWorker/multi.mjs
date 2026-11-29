// SEVERAL VIDEOS PER MACHINE (owner 2026-11-29: "Fly cost: maximum $40 a month ... several videos per machine, a worker
// mostly waits on the AI and the GPU"). One machine runs SLOTS_VIDEO ordinary workers (they take every run) and
// SLOTS_PREVIEW preview-lane workers (free 10-second previews only). Each is its own `worker.mjs` process with its own
// worker id, so nothing inside a run is shared between them; the claims are atomic in the database as between machines.
// A worker that dies is started again after 10 s. SIGTERM / SIGINT (a deploy, a scale-down) go to every worker, and this
// process waits for them all (each one pauses its review or fails + refunds its run, as before), then exits.
//   BLOCKY_WORLDS_SLOTS_VIDEO (default 4), BLOCKY_WORLDS_SLOTS_PREVIEW (default 2)
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKER = path.join(HERE, "worker.mjs");
const n = (v, d) => { const x = Number(v); return Number.isInteger(x) && x >= 0 && x <= 8 ? x : d; };
const VIDEO = n(process.env.BLOCKY_WORLDS_SLOTS_VIDEO, 4), PREVIEW = n(process.env.BLOCKY_WORLDS_SLOTS_PREVIEW, 2);
const say = (m) => console.log(`[multi ${new Date().toISOString().slice(11, 19)}] ${m}`);

const slots = [
  ...Array.from({ length: VIDEO }, (_, i) => ({ name: `v${i + 1}`, args: [] })),
  ...Array.from({ length: PREVIEW }, (_, i) => ({ name: `p${i + 1}`, args: ["--lane", "preview"] })),
];
let stopping = false;

function start(slot) {
  if (stopping) return;
  const child = spawn(process.execPath, [WORKER, ...slot.args], { stdio: ["ignore", "pipe", "pipe"], env: process.env });
  slot.child = child;
  // every line carries its slot, so the machine's log says which worker wrote it
  const pipe = (from, to) => { let buf = ""; from.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { to.write(`${slot.name} ${buf.slice(0, i)}\n`); buf = buf.slice(i + 1); } }); from.on("end", () => { if (buf) to.write(`${slot.name} ${buf}\n`); }); };
  pipe(child.stdout, process.stdout); pipe(child.stderr, process.stderr);
  child.on("exit", (code, sig) => {
    slot.child = null;
    if (stopping) return;
    say(`${slot.name} exited (${sig ?? code}): started again in 10 s`);
    setTimeout(() => start(slot), 10_000);
  });
}

function stopAll(signal) {
  if (stopping) return;
  stopping = true;
  const live = slots.filter((s) => s.child);
  say(`${signal}: stopping ${live.length} worker(s)`);
  for (const s of live) s.child.kill(signal);
  const check = setInterval(() => { if (!slots.some((s) => s.child)) { clearInterval(check); say("all workers stopped"); process.exit(0); } }, 250);
  setTimeout(() => process.exit(0), 28_000);   // fly.toml kill_timeout is 30 s
}
process.on("SIGTERM", () => stopAll("SIGTERM"));
process.on("SIGINT", () => stopAll("SIGINT"));

say(`${VIDEO} video worker(s) + ${PREVIEW} preview worker(s) on this machine`);
// started a little apart, so the start-up checks (balances, pod sweep) don't all land at once
slots.forEach((s, i) => setTimeout(() => start(s), i * 1500));

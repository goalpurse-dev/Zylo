// LOCAL TEST on this laptop (owner 2026-11-29), one command:   npm run dev:local   ->  http://localhost:5173/maestro
//   - the site in "localtest" mode on port 5173 with a LOCAL TEST badge on every page. ONE local site only (owner): a
//     normal dev server already on 5173 is stopped first (a node process only; anything else on 5173 stops this command
//     instead). Its own Vite cache (node_modules/.vite-localtest), so switching back to `npm run dev` is clean.
//   - Maestro's own servers from THIS folder, so their changes are testable before any deploy:
//       maestro-api   http://127.0.0.1:8801   (the chat: plans with the Director in the same process)
//       director-api  http://127.0.0.1:8802   (the Director page)
//       clipping      http://127.0.0.1:8803   (Clipping Studio: renders on this laptop, scripts/clipping/localServer.mjs)
//     They use the real project database (your real chats and plans) and the real Claude key from .env.local (the same
//     paid calls as using the live site; never printed). The owner-only gate is the same as live.
//   - In This Town orders go ONLY to the engine chat's local test API (http://127.0.0.1:8787, its own worker; runs live in
//     files on the laptop, never the live database, no credits). When it isn't running, the Generate card says so; an
//     order is never sent to the live engine from this mode.
// Stop everything with Ctrl+C.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
const need = { SUPABASE_URL: env.SUPABASE_URL || env.VITE_SUPABASE_URL, SUPABASE_ANON_KEY: env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY };
const missing = Object.entries(need).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) { console.error(`missing in .env.local: ${missing.join(", ")}`); process.exit(1); }
const win = process.platform === "win32", kids = [];
const run = (name, cmd, args, extra = {}) => {
  const p = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...extra }, stdio: ["ignore", "pipe", "pipe"], shell: win });
  const tag = (d) => String(d).split(/\r?\n/).filter(Boolean).forEach((l) => console.log(`[${name}] ${l}`));
  p.stdout.on("data", tag); p.stderr.on("data", tag);
  p.on("exit", (c) => { console.log(`[${name}] stopped (${c})`); });
  kids.push(p);
  return p;
};
const fn = (name, port) => run(name, win ? "npx.cmd" : "npx", ["-y", "deno@2.9.6", "run", "--allow-net", "--allow-env", "--allow-read", "--allow-sys", "--node-modules-dir=none", "--no-check", path.join(ROOT, "scripts/dev/serveOn.ts")],
  { ...need, STUDIO_V2_ACCESS: env.STUDIO_V2_ACCESS ?? "owner", OPENAI_API_KEY: env.OPENAI_API_KEY ?? "", PORT: String(port), ENTRY: pathToFileURL(path.join(ROOT, `supabase/functions/${name}/index.ts`)).href, DENO_NO_UPDATE_CHECK: "1" });

// ONE local site: whatever node server listens on 5173 (the normal `npm run dev`) is stopped first
const SITE_PORT = 5173;
function pidsOn(port) {
  if (win) {
    const out = spawnSync("netstat", ["-ano"], { encoding: "utf8" }).stdout ?? "";
    return [...new Set(out.split(/\r?\n/).filter((l) => /LISTENING/i.test(l) && new RegExp(`:${port}\\s`).test(l)).map((l) => l.trim().split(/\s+/).at(-1)).filter((p) => /^\d+$/.test(p) && p !== "0"))];
  }
  return (spawnSync("lsof", ["-ti", `tcp:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" }).stdout ?? "").split(/\s+/).filter(Boolean);
}
const nameOf = (pid) => (win ? (spawnSync("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"], { encoding: "utf8" }).stdout ?? "").split(",")[0].replace(/"/g, "").trim() : (spawnSync("ps", ["-p", pid, "-o", "comm="], { encoding: "utf8" }).stdout ?? "").trim());
for (const pid of pidsOn(SITE_PORT)) {
  const name = nameOf(pid);
  if (!/^node(\.exe)?$/i.test(name)) { console.error(`LOCAL TEST: port ${SITE_PORT} is used by ${name || "another program"} (pid ${pid}), not a dev server: close it and run this again.`); process.exit(1); }
  console.log(`LOCAL TEST: stopping the dev server already on ${SITE_PORT} (node, pid ${pid}): one local site only`);
  if (win) spawnSync("taskkill", ["/PID", pid, "/T", "/F"]); else process.kill(Number(pid), "SIGTERM");
}
for (let i = 0; i < 20 && pidsOn(SITE_PORT).length; i++) spawnSync(process.execPath, ["-e", "setTimeout(()=>{},250)"]);
if (pidsOn(SITE_PORT).length) { console.error(`LOCAL TEST: port ${SITE_PORT} is still busy: close the other dev server and run this again.`); process.exit(1); }

console.log(`LOCAL TEST: starting Maestro (8801), the Director (8802) and the site (${SITE_PORT})...`);
fn("maestro-api", 8801);
fn("director-api", 8802);
// (owner 2026-12-07) Clipping Studio: its local test API renders on this laptop (files in artifacts/clipping/local, no credits)
run("clipping", "node", [path.join(ROOT, "scripts/clipping/localServer.mjs")], { ANTHROPIC_API_KEY: need.ANTHROPIC_API_KEY });
run("site", win ? "npx.cmd" : "npx", ["vite", "--mode", "localtest", "--port", String(SITE_PORT), "--strictPort"], { ZYVO_VITE_CACHE: "node_modules/.vite-localtest", VITE_LOCAL_TEST: "1", VITE_LOCAL_MAESTRO_API: "http://127.0.0.1:8801", VITE_LOCAL_DIRECTOR_API: "http://127.0.0.1:8802", VITE_LOCAL_CLIPPING_API: "http://127.0.0.1:8803", VITE_LOCAL_WORLDS_API: "http://127.0.0.1:8787/functions/v1/blocky-worlds-api" });
// the engine chat's local test API: say plainly whether it is there
setTimeout(async () => {
  let up = false;
  try { up = (await fetch("http://127.0.0.1:8787/functions/v1/blocky-worlds-api", { method: "OPTIONS", signal: AbortSignal.timeout(1500) })).ok; } catch { /* not running */ }
  console.log(up ? "LOCAL TEST: the engine's local test API is up (127.0.0.1:8787): In This Town orders go there."
    : "LOCAL TEST: the engine's local test API (127.0.0.1:8787) is NOT running yet: In This Town orders will say so (nothing goes to the live engine).");
  console.log(`LOCAL TEST: open http://localhost:${SITE_PORT}/maestro`);
}, 6000);
const stop = () => { for (const p of kids) try { p.kill(); } catch { /* gone */ } process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);

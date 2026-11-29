// LOCAL TEST on this laptop (owner 2026-11-29), one command:   npm run dev:local   ->  http://localhost:5174/maestro
//   - the site in "localtest" mode on port 5174 (its own Vite cache, so it never clashes with the normal dev server
//     on 5173), with a LOCAL TEST badge on every page
//   - Maestro's own servers from THIS folder, so their changes are testable before any deploy:
//       maestro-api   http://127.0.0.1:8801   (the chat: plans with the Director in the same process)
//       director-api  http://127.0.0.1:8802   (the Director page)
//     They use the real project database (your real chats and plans) and the real Claude key from .env.local (the same
//     paid calls as using the live site; never printed). The owner-only gate is the same as live.
//   - In This Town orders go ONLY to the engine chat's local test API (http://127.0.0.1:8787, its own worker; runs live in
//     files on the laptop, never the live database, no credits). When it isn't running, the Generate card says so; an
//     order is never sent to the live engine from this mode.
// Stop everything with Ctrl+C.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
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

console.log("LOCAL TEST: starting Maestro (8801), the Director (8802) and the site (5174)...");
fn("maestro-api", 8801);
fn("director-api", 8802);
run("site", win ? "npx.cmd" : "npx", ["vite", "--mode", "localtest", "--port", "5174", "--strictPort"], { ZYVO_VITE_CACHE: "node_modules/.vite-localtest", VITE_LOCAL_TEST: "1", VITE_LOCAL_MAESTRO_API: "http://127.0.0.1:8801", VITE_LOCAL_DIRECTOR_API: "http://127.0.0.1:8802", VITE_LOCAL_WORLDS_API: "http://127.0.0.1:8787/functions/v1/blocky-worlds-api" });
// the engine chat's local test API: say plainly whether it is there
setTimeout(async () => {
  let up = false;
  try { up = (await fetch("http://127.0.0.1:8787/functions/v1/blocky-worlds-api", { method: "OPTIONS", signal: AbortSignal.timeout(1500) })).ok; } catch { /* not running */ }
  console.log(up ? "LOCAL TEST: the engine's local test API is up (127.0.0.1:8787): In This Town orders go there."
    : "LOCAL TEST: the engine's local test API (127.0.0.1:8787) is NOT running yet: In This Town orders will say so (nothing goes to the live engine).");
  console.log("LOCAL TEST: open http://localhost:5174/maestro");
}, 6000);
const stop = () => { for (const p of kids) try { p.kill(); } catch { /* gone */ } process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);

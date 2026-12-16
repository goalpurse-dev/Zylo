// Sets the Cloudflare R2 secrets from .env.local WITHOUT printing them (owner 2026-12-16, storage cleanup step 4).
//   node scripts/storage/r2Secrets.mjs fly        Fly app zyvo-clipping: R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT
//                                                 (staged: they go live with the next `flyctl deploy`)
//   node scripts/storage/r2Secrets.mjs supabase   Supabase: one secret R2_S3_URL = https://<key id>:<secret>@<endpoint host>
//                                                 (one secret, not three: the project is at its secret limit)
// ORDER: Fly secrets -> Fly worker deploy -> Supabase. The Supabase secret switches Clipping uploads to R2, and only the new
// worker can read those. Values travel through stdin / a temp file that is deleted right away; nothing is logged.
// flyctl: FLYCTL env, else ~/.fly/bin/flyctl.exe, else flyctl on PATH.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const env = Object.fromEntries(
  fs.readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]),
);
const need = ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_ENDPOINT"];
const missing = need.filter((k) => !env[k]);
if (missing.length) { console.error(`missing in .env.local: ${missing.join(", ")}`); process.exit(1); }
if (!/^https:\/\/[^/]+\.r2\.cloudflarestorage\.com\/?$/.test(env.R2_ENDPOINT)) { console.error("R2_ENDPOINT is not https://<account>.r2.cloudflarestorage.com"); process.exit(1); }

const mode = process.argv[2];
const win = process.platform === "win32";
if (mode === "fly") {
  const home = path.join(os.homedir(), ".fly", "bin", win ? "flyctl.exe" : "flyctl");
  const fly = process.env.FLYCTL || (fs.existsSync(home) ? home : "flyctl");
  const r = spawnSync(fly, ["secrets", "import", "-a", "zyvo-clipping", "--stage"], {
    input: need.map((k) => `${k}=${env[k]}`).join("\n") + "\n", stdio: ["pipe", "inherit", "inherit"], windowsHide: true,
  });
  if (r.error) { console.error(`flyctl did not run: ${r.error.message}`); process.exit(1); }
  console.log(r.status === 0 ? "Fly: 3 R2 secrets staged on zyvo-clipping (live with the next deploy)" : `Fly: failed (exit ${r.status})`);
  process.exit(r.status ?? 1);
} else if (mode === "supabase") {
  const u = new URL(env.R2_ENDPOINT);
  const url = `https://${encodeURIComponent(env.R2_ACCESS_KEY_ID)}:${encodeURIComponent(env.R2_SECRET_ACCESS_KEY)}@${u.host}`;
  const tmp = path.join(os.tmpdir(), `zyvo-r2-${process.pid}.env`);
  fs.writeFileSync(tmp, `R2_S3_URL=${url}\n`, { mode: 0o600 });
  try {
    const r = spawnSync(win ? "npx.cmd" : "npx", ["supabase", "secrets", "set", "--env-file", tmp, "--project-ref", "ilpiwoxubnevmxxikyvx", "--yes"], {
      encoding: "utf8", shell: win, windowsHide: true,
    });
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.split(env.R2_SECRET_ACCESS_KEY).join("***").split(env.R2_ACCESS_KEY_ID).join("***");
    if (r.status !== 0) { console.error(`Supabase: failed (exit ${r.status})\n${out.slice(-600)}`); process.exit(1); }
    console.log("Supabase: R2_S3_URL set");
  } finally { fs.rmSync(tmp, { force: true }); }
} else {
  console.error("usage: node scripts/storage/r2Secrets.mjs fly|supabase");
  process.exit(1);
}

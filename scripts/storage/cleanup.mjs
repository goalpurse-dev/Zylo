// Runs the daily storage cleanup (supabase/functions/_shared/storageCleanup) from this laptop: the same rules and code
// as the storage-cleanup function. Reads go through `supabase db query --read-only`; deletes through the Storage API and
// R2. It cannot write rows from here, so "expired" marks are left to the migration's backfill (it marks rows whose files
// are gone) and to the daily function.
//   node scripts/storage/cleanup.mjs           dry run (nothing deleted)
//   node scripts/storage/cleanup.mjs --go      delete
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { runCleanup } from "../../supabase/functions/_shared/storageCleanup/run.js";
import { r2Config } from "../../supabase/functions/_shared/clipping/r2.js";

const env = Object.fromEntries(
  fs.readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]),
);
const go = process.argv.includes("--go");
// --list <file>: write every picked file as one JSON line (bucket/store, path, rule, user, age days, size)
const listAt = process.argv.indexOf("--list");
const list = listAt > 0 ? fs.createWriteStream(process.argv[listAt + 1]) : null;
const lit = (v) => (typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const tmp = path.join(os.tmpdir(), `zyvo-cleanup-${process.pid}.sql`);
function query(text, params = []) {
  if (!/^\s*(with|select)\b/i.test(text) || /\bupdate\b/i.test(text)) throw new Error("read-only here: no row writes from the laptop");
  fs.writeFileSync(tmp, text.replace(/\$(\d+)/g, (_, n) => lit(params[Number(n) - 1])));
  const out = execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["supabase", "db", "query", "--linked", "--read-only", "-f", tmp],
    { encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"], shell: process.platform === "win32", windowsHide: true });
  const j = JSON.parse(out.slice(out.indexOf("{")));
  if (!j.rows) throw new Error(JSON.stringify(j.error ?? j).slice(0, 300));
  return j.rows;
}
const sum = await runCleanup({
  query: async (t, p) => query(t, p),
  storage: createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }),
  r2: r2Config((k) => env[k]),
  dry: !go,
  deadline: Date.now() + 3 * 3600_000,
  onPick: list ? (it) => list.write(JSON.stringify({ store: it.store, bucket: it.bucket ?? null, name: it.name, rule: it.rule.id, user: it.userId ?? null, days: +((Date.now() - it.t) / 86_400_000).toFixed(1), size: it.size }) + "\n") : null,
});
list?.end();
fs.rmSync(tmp, { force: true });
console.log(JSON.stringify({ ...sum, gb: +(sum.bytes / 1e9).toFixed(2), byRule: Object.fromEntries(Object.entries(sum.byRule).map(([k, v]) => [k, { files: v.files, gb: +(v.bytes / 1e9).toFixed(2) }])) }, null, 1));

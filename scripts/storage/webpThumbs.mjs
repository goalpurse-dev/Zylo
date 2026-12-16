// BACKFILL: a 480 px WebP thumbnail ("<file>.thumb.webp") for files made before thumbnails were made at creation
// (owner 2026-12-16; supabase/functions/_shared/webpThumb/core.js). ffmpeg (libwebp) on this laptop does the work.
//   node scripts/storage/webpThumbs.mjs                 dry: how many idea covers have no thumbnail yet, and their GB
//   node scripts/storage/webpThumbs.mjs --go            make + upload them (idea covers: Long Form's idea-grid pictures)
//   --all       every Image Gen output and Long Form scene, not only the idea covers     --limit N   at most N files
// Reads storage.objects through `supabase db query --read-only`; uploads with the service role. Never touches originals.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { THUMB_WIDTH, THUMB_QUALITY, thumbPath, wantsThumb } from "../../supabase/functions/_shared/webpThumb/core.js";

const IDEA_TOOL_KEY = "image:flux2.klein9bkv"; // src/lib/longFormIdeaThumbnails.ts THUMBNAIL_IMAGE_TOOL_KEY
const env = Object.fromEntries(
  fs.readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]),
);
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const go = process.argv.includes("--go"), all = process.argv.includes("--all"), limit = Math.max(1, Number(arg("--limit")) || 100000);
const win = process.platform === "win32";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zyvo-thumbs-"));

function query(sql) {
  const f = path.join(tmp, "q.sql");
  fs.writeFileSync(f, sql);
  const out = execFileSync(win ? "npx.cmd" : "npx", ["supabase", "db", "query", "--linked", "--read-only", "-f", f],
    { encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"], shell: win, windowsHide: true });
  const j = JSON.parse(out.slice(out.indexOf("{")));
  if (!j.rows) throw new Error(JSON.stringify(j.error ?? j).slice(0, 300));
  return j.rows;
}

const which = all
  ? `o.name ~ '^(runware/images|long-form/scenes)/.+\\.(png|jpe?g|webp)$'`
  : `o.name ~ '^runware/images/[0-9a-f-]{36}\\.(png|jpe?g|webp)$'
     and exists (select 1 from public.jobs j where j.id::text = substring(o.name from '^runware/images/([0-9a-f-]{36})') and j.tool_key = '${IDEA_TOOL_KEY}')`;
const rows = query(`select o.name, coalesce((o.metadata->>'size')::bigint, 0) as size, o.metadata->>'mimetype' as mime
  from storage.objects o where o.bucket_id = 'generated' and ${which}
    and not exists (select 1 from storage.objects t where t.bucket_id = 'generated' and t.name = o.name || '.thumb.webp')
  order by o.created_at desc limit ${limit}`).filter((r) => wantsThumb("generated", r.name));
const gb = rows.reduce((s, r) => s + Number(r.size), 0) / 1e9;
console.log(`${rows.length} ${all ? "files" : "idea covers"} without a thumbnail (${gb.toFixed(2)} GB of originals)${go ? "" : " [dry: add --go]"}`);
if (!go) { fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0); }

const sb = createClient(env.SUPABASE_URL ?? env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let made = 0, bytesIn = 0, bytesOut = 0, failed = 0;
for (const r of rows) {
  try {
    const { data, error } = await sb.storage.from("generated").download(r.name);
    if (error) throw new Error(error.message);
    const src = path.join(tmp, "in" + path.extname(r.name)), out = path.join(tmp, "out.webp");
    fs.writeFileSync(src, Buffer.from(await data.arrayBuffer()));
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", src, "-vf", `scale='min(${THUMB_WIDTH},iw)':-2`, "-c:v", "libwebp", "-quality", String(THUMB_QUALITY), "-frames:v", "1", out], { windowsHide: true });
    const webp = fs.readFileSync(out);
    const up = await sb.storage.from("generated").upload(thumbPath(r.name), webp, { contentType: "image/webp", cacheControl: "31536000", upsert: true });
    if (up.error) throw new Error(up.error.message);
    made++; bytesIn += Number(r.size); bytesOut += webp.length;
    if (made % 50 === 0) console.log(`  ${made}/${rows.length}`);
  } catch (e) {
    failed++;
    console.log(`  failed ${r.name}: ${String(e?.message ?? e).slice(0, 160)}`);
    if (failed > 25) { console.log("too many failures, stopping"); break; }
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`made ${made} thumbnails: ${(bytesIn / 1e6).toFixed(1)} MB of originals -> ${(bytesOut / 1e6).toFixed(2)} MB of WebP; ${failed} failed`);

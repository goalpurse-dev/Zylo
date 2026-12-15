// One-off storage cleanup: deletes the files in a JSON list through the Supabase Storage API
// (storage.from(bucket).remove(), batches of 100, in list order = oldest first).
// Never touches storage.objects rows directly. Refuses any path with the owner's id in it.
//
//   node scripts/storage/deleteList.mjs <list.json> [--dry]
// list.json = output of `supabase db query --read-only` with rows {bucket, name, size, created}.
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const OWNER = "a8ad2f35-6ad4-4071-bdae-4555afd13f51";
const env = Object.fromEntries(
  fs.readFileSync(new URL("../../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const [file, flag] = process.argv.slice(2);
const dry = flag === "--dry";
const raw = fs.readFileSync(file, "utf8");
const rows = JSON.parse(raw.slice(raw.indexOf("{"))).rows;
const sb = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

if (rows.some((r) => r.name.includes(OWNER))) throw new Error("list contains owner files: refusing");

let done = 0, bytes = 0, failed = 0;
for (let i = 0; i < rows.length; ) {
  // batch = up to 100 consecutive rows from the same bucket (keeps oldest-first order)
  const bucket = rows[i].bucket;
  const batch = [];
  while (i < rows.length && rows[i].bucket === bucket && batch.length < 100) batch.push(rows[i++]);
  if (dry) { done += batch.length; bytes += batch.reduce((s, r) => s + Number(r.size), 0); continue; }
  const { data, error } = await sb.storage.from(bucket).remove(batch.map((r) => r.name));
  if (error) {
    failed += batch.length;
    console.log(`ERR ${bucket} @${i}: ${error.message}`);
    if (failed > 2000) throw new Error("too many failures, stopping");
    continue;
  }
  const gone = new Set((data || []).map((d) => d.name));
  for (const r of batch) if (gone.has(r.name)) { done++; bytes += Number(r.size); }
  if ((i / 100) % 20 < 1) console.log(`${i}/${rows.length} files, ${(bytes / 1e9).toFixed(2)} GB deleted, last ${batch.at(-1).created.slice(0, 10)}`);
}
console.log(`DONE ${dry ? "(dry) " : ""}deleted ${done} files, ${(bytes / 1e9).toFixed(2)} GB, failed ${failed}`);

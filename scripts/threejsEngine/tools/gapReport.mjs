// THE WEEK'S TOP-10 GAPS (owner 2026-11-27): every refused or weak In This Town order logged what was missing
// (port/gaps.mjs; the worker uploads threejs-gaps/<YYYY-MM-DD>/<runId>.json to the private renders bucket). This reads the
// last N days and ranks the gaps by how many orders had them.
//   node scripts/threejsEngine/tools/gapReport.mjs [--days 7] [--local <folder of run folders>]
import fs from "node:fs";
import path from "node:path";
import { gapsOf } from "../port/gaps.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const DAYS = Number(arg("days", 7)), LOCAL = arg("local", null);
const records = [];
if (LOCAL) {
  for (const d of fs.readdirSync(LOCAL)) { const D = path.join(LOCAL, d); if (fs.existsSync(path.join(D, "objects.json"))) records.push({ run: d, ...gapsOf(D) }); }
} else {
  const env = Object.fromEntries(fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
  const url = process.env.SUPABASE_URL ?? env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY, H = { Authorization: `Bearer ${key}`, apikey: key };
  for (let k = 0; k < DAYS; k++) {
    const day = new Date(Date.now() - k * 864e5).toISOString().slice(0, 10);
    const list = await (await fetch(`${url}/storage/v1/object/list/blocky-worlds-renders`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ prefix: `threejs-gaps/${day}/`, limit: 1000 }) })).json();
    for (const f of Array.isArray(list) ? list : []) { const r = await fetch(`${url}/storage/v1/object/blocky-worlds-renders/threejs-gaps/${day}/${f.name}`, { headers: H }); if (r.ok) records.push(await r.json()); }
  }
}
const count = new Map();
for (const r of records) for (const g of r.gaps ?? []) { const k = `${g.kind}: ${g.what}`; const c = count.get(k) ?? { n: 0, why: g.why, runs: [] }; c.n++; c.runs.push(r.run ?? r.runId); count.set(k, c); }
const top = [...count.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 10);
console.log(`${records.length} order(s) with gaps, ${count.size} different gaps. Top 10:`);
top.forEach(([k, c], i) => console.log(`${String(i + 1).padStart(2)}. ${k}  (${c.n} order${c.n > 1 ? "s" : ""})  e.g. ${String(c.why).slice(0, 90)}`));

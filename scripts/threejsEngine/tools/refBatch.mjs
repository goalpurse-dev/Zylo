// the night's reference step (owner 2026-11-28): order the reference videos by how well their (free) transcripts match
// what the 20 topics needed and the engine lacked (the gap log of passes A and B + the topics' things the capability file
// does not have), the chalk-line video first; then run the /reference skill on each, one at a time, exactly as written.
// Stops at 20 videos or $8; a video whose run fails is skipped (no retry).
//   node refBatch.mjs [--max 20] [--usd 8] [--dry]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const MAX = Number(arg("max", 20)), USD = Number(arg("usd", 8)), DRY = process.argv.includes("--dry");
const TJ = "C:/Users/Public/Zylo-threejs/reference/blocky-worlds/threejs", VID = "C:/Users/Public/Zylo/reference/blocky-worlds/videos", DL = "C:/Users/Huhta/Downloads";
const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const STOPW = new Set(["narrator", "town", "towns", "neighbour", "neighbours", "neighbor", "little", "huge", "head", "classmate", "classmates", "people", "everyone", "house", "home", "night", "story", "thing", "things", "the", "and", "with", "for", "his", "her", "our", "you", "your", "old", "new", "big", "one", "all", "but", "not", "was", "are"]);
const toks = (s) => String(s ?? "").toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOPW.has(w)).map((w) => (/ies$/.test(w) ? w.slice(0, -1) : w.replace(/(ings?|ed|es|s)$/, ""))).filter((w) => w.length > 2);
// what was needed and missing: the gap log's parts / things + the topics' named things the engine cannot draw
const cap = J(`${TJ}/capabilities.json`, { things: {} }), want = new Map(), bump = (w, k) => want.set(w, (want.get(w) ?? 0) + k);
const { gapsOf } = await import(pathToFileURL("C:/Users/Public/Zylo-threejs/scripts/threejsEngine/port/gaps.mjs").href);
for (const pass of ["t20_a", "t20_b"]) { const P = `${TJ}/orders/${pass}`; if (!fs.existsSync(P)) continue; for (const s of fs.readdirSync(P)) { const D = `${P}/${s}`; if (!fs.existsSync(`${D}/objects.json`)) continue;
  for (const g of gapsOf(D).gaps) if (["part", "thing", "action"].includes(g.kind)) for (const w of toks(g.what)) bump(w, 3);
  for (const o of J(`${D}/objects.json`, [])) for (const w of toks(o.name)) if (!cap.things[w]) bump(w, 1); } }
// the videos in the owner's order: the chalk-line one, the reference folder, then the Downloads snaptiks (one per id)
const CHALK = "snaptik_7698966230471953677_v3";
const seen = new Set(), list = [];
for (const [dir, re] of [[VID, /\.mp4$/i], [DL, /^snaptik_.*\.mp4$/i]]) for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => re.test(x)).sort() : []) { const id = (f.match(/snaptik_(\d+)/) ?? [null, f])[1]; if (seen.has(id)) continue; seen.add(id); list.push({ file: `${dir}/${f}`, id: f.replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]+/gi, "_").slice(0, 60), folder: dir === VID ? 0 : 1 }); }
for (const v of list) { const M = J(`${TJ}/references/${v.id}/measure.json`); v.measured = !!M; v.score = (M?.shots ?? []).reduce((a, s) => a + toks(s.line).reduce((b, w) => b + (want.get(w) ?? 0), 0), 0); }
list.sort((a, b) => (b.id === CHALK) - (a.id === CHALK) || a.folder - b.folder || b.score - a.score);
console.log(`top wanted words: ${[...want.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([w, n]) => `${w} ${n}`).join(", ")}`);
console.log(list.slice(0, MAX).map((v, i) => `${i + 1}. ${v.id} (score ${v.score}${v.measured ? "" : ", not measured yet"})`).join("\n"));
if (DRY) process.exit(0);
let spent = 0, done = 0; const log = [];
for (const v of list) {
  if (done >= MAX || spent >= USD - 0.3) break;
  const t0 = Date.now(), r = spawnSync(process.execPath, ["C:/Users/Public/Zylo/.claude/skills/reference/scripts/run.mjs", v.file], { encoding: "utf8", timeout: 25 * 60000, maxBuffer: 1 << 26 });
  const st = J(`${TJ}/references/${v.id}/state.json`, { cost: 0 }), B = J(`${TJ}/references/${v.id}/build.json`, { added: [], skipped: [] });
  spent += Number(st.cost) || 0; done++;
  const ok = r.status === 0 && fs.existsSync(`${TJ}/references/${v.id}/report.md`);
  log.push({ video: v.id, ok, cost: +(Number(st.cost) || 0).toFixed(3), minutes: +((Date.now() - t0) / 60000).toFixed(1), added: B.added.map((a) => `${a.type}:${a.id}`), skipped: B.skipped.length, error: ok ? null : String(r.stderr || r.error || "").slice(-200) });
  fs.writeFileSync(`${TJ}/references/night_batch.json`, JSON.stringify({ spent: +spent.toFixed(3), done, log }, null, 1));
  console.log(`${done}. ${v.id}: ${ok ? `${B.added.length} added, ${B.skipped.length} skipped` : "FAILED (skipped)"} $${(Number(st.cost) || 0).toFixed(3)} (total $${spent.toFixed(2)})`);
}
console.log(`done: ${done} videos, $${spent.toFixed(2)}`);

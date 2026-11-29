// LOCAL TEST MODE: seed the reuse cache from a run made before (its pack: the voice, the fitted lines, the plan), so a local
// order of the SAME script reuses them and costs almost nothing (owner 2026-11-29, point 4).
//   node scripts/threejsEngine/local/seedCache.mjs <unpacked review pack folder> <run row json: { title, lines, length_sec }>
// The keys are the worker's own (switch/workerSteps.mjs cacheKey): the voice by the ordered lines, the plan by the fitted lines.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LC = path.join(ROOT, "reference/blocky-worlds/threejs/local_runs/cache");
const [packDir, rowFile] = process.argv.slice(2);
const { STUDIO } = await import(pathToFileURL(path.join(ROOT, "supabase/functions/_shared/blockyWorlds/studio.js")).href);
const { sanitizeScript } = await import(pathToFileURL(path.join(ROOT, "supabase/functions/_shared/blockyWorlds/studio.js")).href);
const cacheKey = (parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 20);
const row = JSON.parse(fs.readFileSync(rowFile, "utf8")), want = Math.min(120, Math.max(60, Number(row.length_sec) || 60));
const script = sanitizeScript ? sanitizeScript({ title: row.title, lines: row.lines }) : { title: row.title, lines: row.lines };
const ordered = (script.lines ?? row.lines).map((l) => String(l.text ?? l).trim());
const fitted = JSON.parse(fs.readFileSync(path.join(packDir, "script-fitted.json"), "utf8"));
const vkey = cacheKey(["voice", script.title ?? row.title ?? "", ordered, want, STUDIO.narrator ?? null]);
const pkey = cacheKey(["plan", script.title ?? row.title ?? "", fitted.map((l) => String(l.text ?? l).trim())]);
const VC = path.join(LC, "voice", vkey), PC = path.join(LC, "plan", pkey);
fs.mkdirSync(path.join(VC, "files"), { recursive: true });
for (const f of ["voice", "voice-record.json", "script-fitted.json", "mix.m4a"]) if (fs.existsSync(path.join(packDir, f))) fs.cpSync(path.join(packDir, f), path.join(VC, "files", f), { recursive: true });
const v = JSON.parse(fs.readFileSync(path.join(packDir, "voice-result.json"), "utf8"));
fs.writeFileSync(path.join(VC, "v.json"), JSON.stringify({ lines: fitted, v: { ...v, wav: String(v.wav ?? "voice/voice.wav").replace(/^.*?(voice[\\/])/, "$1") } }));
const E = path.join(packDir, "threejs-review");
fs.mkdirSync(PC, { recursive: true });
for (const f of ["plan.json", "objects.json", "rows.json", "rows_planner.json", "script.json", "checks.json", "built_props.json", "built_monsters.json", "built_places.json", "dress_prims.json", "dressed.json", "places"]) if (fs.existsSync(path.join(E, f))) fs.cpSync(path.join(E, f), path.join(PC, f), { recursive: true });
console.log(JSON.stringify({ voice: vkey, plan: pkey, orderedLines: ordered.length, fittedLines: fitted.length, sanitize: !!sanitizeScript }));

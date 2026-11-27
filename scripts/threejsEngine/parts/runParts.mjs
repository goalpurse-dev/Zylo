// PARTS LIBRARY, step 2 runner: every pack in the manifest through convertParts.py, 6 Blenders at a time (free, local)
//   node runParts.mjs <blender.exe> [pack,pack]
import fs from "node:fs";
import { spawn } from "node:child_process";
const [BL, ONLY] = process.argv.slice(2);
const P = "C:/Users/Public/Zylo-threejs/reference/blocky-worlds/threejs/parts";
const HERE = "C:/Users/Public/Zylo-threejs/scripts/threejsEngine/parts";
const items = JSON.parse(fs.readFileSync(`${P}/manifest.json`, "utf8")).items;
const n = {}; for (const x of items) n[x.pack] = (n[x.pack] ?? 0) + 1;
let packs = Object.keys(n).sort((a, b) => n[b] - n[a]);
if (ONLY) packs = packs.filter((p) => ONLY.split(",").includes(p));
fs.mkdirSync(`${P}/_log`, { recursive: true });
const t0 = Date.now(); let i = 0, done = 0;
function next() {
  if (i >= packs.length) return null;
  const pk = packs[i++];
  return new Promise((res) => {
    const log = fs.createWriteStream(`${P}/_log/${pk}.txt`);
    const c = spawn(BL, ["-b", "--factory-startup", "-P", `${HERE}/convertParts.py`, "--", `${P}/manifest.json`, pk, P, `${P}/palette.json`]);
    c.stdout.pipe(log); c.stderr.pipe(log);
    c.on("close", (code) => { done++; console.log(`${done}/${packs.length} ${pk} (${n[pk]}) exit ${code} ${((Date.now() - t0) / 1000).toFixed(0)} s`); res(); });
  }).then(next);
}
await Promise.all(Array.from({ length: 6 }, next));
console.log("ALL DONE", ((Date.now() - t0) / 1000).toFixed(0), "s");

// FREE: a still of every tested camera of every exported v2 place in Three.js (the narrator on the camera's first people
// spot, a second person on its second), one sheet per place in reference/blocky-worlds/threejs/v2places/_sheets.
//   node scripts/threejsEngine/port/placeSheets.mjs [ids...] [--time night]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
const D = path.join(ROOT, "reference", "blocky-worlds", "threejs", "v2places"), OUT = path.join(D, "_sheets");
const argv = process.argv.slice(2), time = argv.includes("--time") ? argv[argv.indexOf("--time") + 1] : "day";
const ids = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--time");
const list = ids.length ? ids : Object.keys(JSON.parse(fs.readFileSync(path.join(D, "_index.json"), "utf8")).places);
const C = "/reference/blocky-worlds/threejs/cast", faceTo = (a, p) => (Math.atan2(p[0] - a[0], -(p[1] - a[1])) * 180) / Math.PI;
fs.mkdirSync(OUT, { recursive: true });
const report = {};
for (const id of list) {
  const P = JSON.parse(fs.readFileSync(path.join(D, `${id}.json`), "utf8"));
  const t = (P.times ?? ["day"]).includes(time) ? time : (P.times ?? ["day"])[0];
  const cams = Object.entries(P.cameras);
  const shots = cams.map(([k, c], i) => {
    const sp = (c.people ?? []).slice(0, 2).map((s) => P.spots?.[s]?.at).filter(Boolean);
    return { t0: i, t1: i + 1, size: c.shot, light: t === "night" ? "night" : "lit", cam: { loc: c.loc, tgt: c.tgt, lens: c.lens, move: "locked" },
      actors: sp.map((at, j) => ({ id: j ? "mom" : "me", at, rot: faceTo(at, c.loc), clips: [[0, "idle"]], faces: [[0, "happy"]], gestures: [] })) };
  });
  const job = { width: 540, height: 960, fps: 30, duration: cams.length, assets: { me: { glb: `${C}/me.glb`, meta: `${C}/me.json` }, mom: { glb: `${C}/mom.glb`, meta: `${C}/mom.json` } },
    set: { kind: "place", payload: `/reference/blocky-worlds/threejs/v2places/${id}.json`, time: t }, shots, words: [], captions: false };
  const d = path.join(OUT, id); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "job.json"), JSON.stringify(job));
  const r = spawnSync("node", [path.join(ROOT, "scripts/threejsEngine/render/run.mjs"), "--job", path.join(d, "job.json"), "--out", d, "--stills", shots.map((s) => (s.t0 + 0.5).toFixed(2)).join(","), "--check"], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status) { report[id] = { error: (r.stderr || r.stdout).slice(-300) }; console.log(id, "RENDER FAILED", report[id].error); continue; }
  const st = JSON.parse(fs.readFileSync(path.join(d, "stills.json"), "utf8"));
  report[id] = { time: t, cams: cams.length, bad: st.map((x, i) => [cams[i][0], [...(x.checks?.inside ?? []).map(() => "inside"), ...(x.checks?.blocked ?? []).map(() => "blocked"), ...(x.checks?.cut ?? [])]]).filter(([, b]) => b.length).map(([k, b]) => `${k}: ${b.join(",")}`) };
  const n = st.length, cols = Math.min(9, n);
  spawnSync("ffmpeg", ["-v", "error", "-y", ...st.flatMap((x) => ["-i", x.file]), "-filter_complex", `${st.map((_, i) => `[${i}:v]scale=180:320,drawtext=fontfile=scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf:text='${cams[i][0]}':x=4:y=4:fontsize=13:fontcolor=yellow:borderw=2[v${i}]`).join(";")};${st.map((_, i) => `[v${i}]`).join("")}xstack=inputs=${n}:layout=${st.map((_, i) => `${(i % cols) * 180}_${Math.floor(i / cols) * 320}`).join("|")}${n === 1 ? "" : ""}`, path.join(OUT, `${id}.jpg`)], { cwd: ROOT });
  console.log(`${id} (${t}): ${cams.length} cams; problems: ${report[id].bad.join(" | ") || "none"}`);
}
fs.writeFileSync(path.join(OUT, `_report_${time}.json`), JSON.stringify(report, null, 1));

// FREE: a still of every camera of every menu set (people on the camera's spots, the Shadow on its creature spot), to
// catch broken cameras before the planner may use them. One contact sheet per set in orders/_menu_test.
//   node scripts/threejsEngine/order/menuTest.mjs [set ids...]
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { SETS, ROOT } from "./menu.mjs";
import { segmentJobs } from "./compile.mjs";

const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", "_menu_test");
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SETS);
const W = [{ word: "test", start: 0, end: 0.3 }];
const faceTo = (at, p) => (Math.atan2(p[0] - at[0], -(p[1] - at[1])) * 180) / Math.PI;
for (const id of ids) {
  const S = SETS[id], time = S.times.includes("night") ? "night" : S.times[0];
  const shots = Object.entries(S.cameras).map(([k, c], i) => {
    const who = ["me", "mom"], actors = c.people.slice(0, 2).map((sp, j) => ({ id: who[j], at: S.spots[sp].at, rot: faceTo(S.spots[sp].at, c.loc), clips: [[0, "idle"]], faces: [[0, "scared"]], gestures: [] }));
    if (c.creature && S.creature_spots[c.creature] && !S.indoor) actors.push({ id: "shadow", at: S.creature_spots[c.creature].at, rot: faceTo(S.creature_spots[c.creature].at, c.loc), clips: [[0, /roof/.test(c.creature) ? "sit" : "idle"]], faces: [[0, "shadow_stare"]], gestures: [] });
    return { name: k, set: id, time, t0: i, t1: i + 1, size: c.shot, light: time === "night" ? "night" : "lit", words: "", visual: k, cam: { loc: c.loc, tgt: c.tgt, lens: c.lens, move: "locked" }, actors };
  });
  const [seg] = segmentJobs(shots, { W, captions: false });
  const d = path.join(OUT, id);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "job.json"), JSON.stringify(seg.job));
  const ts = shots.map((s) => (s.t0 + 0.5).toFixed(2)).join(",");
  const r = spawnSync("node", [path.join(ROOT, "scripts", "threejsEngine", "render", "run.mjs"), "--job", path.join(d, "job.json"), "--out", d, "--stills", ts, "--check"], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status) { console.log(`${id}: RENDER FAILED ${(r.stderr || r.stdout).slice(-400)}`); continue; }
  const st = JSON.parse(fs.readFileSync(path.join(d, "stills.json"), "utf8"));
  const bad = st.map((x, i) => [shots[i].name, [...(x.checks?.inside ?? []).map(() => "inside"), ...(x.checks?.blocked ?? []).map((b) => `blocked ${b}`), ...(x.checks?.cut ?? [])]]).filter(([, b]) => b.length);
  spawnSync("ffmpeg", ["-v", "error", "-y", ...st.flatMap((x) => ["-i", x.file]), "-filter_complex", `${st.map((_, i) => `[${i}:v]scale=216:384,drawtext=fontfile=scripts/threejsEngine/page/fonts/ArchivoBlack-Regular.ttf:text='${shots[i].name}':x=6:y=6:fontsize=20:fontcolor=yellow:borderw=2[v${i}]`).join(";")};${st.map((_, i) => `[v${i}]`).join("")}hstack=inputs=${st.length}`, path.join(OUT, `${id}.jpg`)], { cwd: ROOT });
  console.log(`${id} (${time}): ${shots.length} cameras; problems: ${bad.map(([k, b]) => `${k}: ${b.join(", ")}`).join(" | ") || "none"}`);
}

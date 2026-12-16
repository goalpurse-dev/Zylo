// FREE: the moving openers of every town (street_fly, drone_fly), 3 stills each (start / middle / end of a 1.5 s shot),
// one sheet in reference/blocky-worlds/threejs/v2places/_sheets/openers.jpg; camera-inside-geometry checked.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { withReveals } from "./revealCams.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
const D = path.join(ROOT, "reference", "blocky-worlds", "threejs", "v2places"), OUT = path.join(D, "_sheets", "openers");
fs.mkdirSync(OUT, { recursive: true });
const tiles = [];
for (const id of ["old_town", "bright_city", "suburb", "megacity"]) {
  const P = withReveals(JSON.parse(fs.readFileSync(path.join(D, `${id}.json`), "utf8")));
  const f = path.join(OUT, `${id}.json`); fs.writeFileSync(f, JSON.stringify(P));
  const shots = ["street_fly", "drone_fly"].map((k, i) => ({ t0: i * 1.5, t1: i * 1.5 + 1.5, size: "wide", light: "lit", cam: { ...P.cameras[k], move: "locked" }, actors: [] }));
  const job = { width: 540, height: 960, fps: 30, duration: 3, set: { kind: "place", payload: "/" + path.relative(ROOT, f).split(path.sep).join("/"), time: "day" }, shots, words: [], captions: false };
  const d = path.join(OUT, id); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "job.json"), JSON.stringify(job));
  const ts = [0.02, 0.75, 1.48, 1.52, 2.25, 2.98];
  const r = spawnSync("node", [path.join(ROOT, "scripts/threejsEngine/render/run.mjs"), "--job", path.join(d, "job.json"), "--out", d, "--stills", ts.join(","), "--check"], { encoding: "utf8" });
  if (r.status) { console.log(id, "FAIL", (r.stderr || r.stdout).slice(-300)); continue; }
  const st = JSON.parse(fs.readFileSync(path.join(d, "stills.json"), "utf8"));
  console.log(id, st.map((x, k) => `${k < 3 ? "street" : "drone"}@${ts[k]}: ${x.checks?.inside?.length ? "INSIDE " + x.checks.inside.join(",") : "ok"}`).join(" | "));
  for (const x of st) tiles.push(x.file);
}
spawnSync("ffmpeg", ["-v", "error", "-y", ...tiles.flatMap((f) => ["-i", f]), "-filter_complex", tiles.map((_, i) => `[${i}:v]scale=150:266[v${i}]`).join(";") + ";" + tiles.map((_, i) => `[v${i}]`).join("") + `xstack=inputs=${tiles.length}:layout=${tiles.map((_, i) => `${(i % 6) * 150}_${Math.floor(i / 6) * 266}`).join("|")}`, path.join(D, "_sheets", "openers.jpg")]);

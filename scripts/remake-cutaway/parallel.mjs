// Films the remake in N slices at once (each its own Chrome), then joins them and adds the sound ($0, local).
//   node parallel.mjs <episode dir> <out.mp4> [slices=5]
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [dirArg, outPath, nArg] = process.argv.slice(2);
const dir = path.resolve(dirArg), B = path.join(dir, "build"), N = Number(nArg ?? 5);
const tl = JSON.parse(fs.readFileSync(path.join(B, "timeline.json"), "utf8"));
const end = tl.scenes.at(-1).start + tl.scenes.at(-1).dur;
// slice edges on whole frames so the joined film has every frame exactly once
const fps = Number(process.env.FILM_FPS ?? 30);
const frames = Math.round(end * fps), edges = Array.from({ length: N + 1 }, (_, i) => Math.round((frames * i) / N) / fps);
const parts = path.join(B, process.env.FILM_PARTS ?? "parts");
fs.mkdirSync(parts, { recursive: true });
// the clip frames are cut once, before the slices start (otherwise every slice would cut them at the same time)
execFileSync("node", [path.join(HERE, "film.mjs"), dir, path.join(B, "warm"), "0"], { env: { ...process.env, PREPARE_ONLY: "1" }, stdio: "inherit" });
const t0 = Date.now();
const reused = new Set((process.env.FILM_REUSE_SLICES ?? "").split(",").filter(Boolean).map(Number));
await Promise.all(edges.slice(0, -1).map((from, i) => new Promise((ok, bad) => {
  const file = path.join(parts, `p${i}.mp4`);
  if (reused.has(i) && fs.existsSync(file)) return ok();
  const p = spawn("node", [path.join(HERE, "film.mjs"), dir, file, String(from), String(edges[i + 1])], { env: { ...process.env, NOAUDIO: "1" }, stdio: ["ignore", "ignore", "inherit"] });
  p.on("close", (c) => {
    if (c !== 0) return bad(new Error(`slice ${i} failed`));
    console.log(`Rendered slice ${i + 1} of ${N}`);
    ok();
  });
})));
fs.writeFileSync(path.join(parts, "list.txt"), edges.slice(0, -1).map((_, i) => `file 'p${i}.mp4'`).join("\n"));
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(parts, "list.txt"), "-i", path.join(B, "audio.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", outPath]);
console.log(`${outPath}: ${N} slices in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

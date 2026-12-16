// Films a remake timeline ($0, local Chrome): node film.mjs <timeline.json> <out.mp4> [from] [to]
// The timeline: { clips: { name: "<path to an mp4>" }, scenes: [{ type, start, dur, headline, ... }] } (scenes.js has the
// types). Each clip is first cut into numbered JPGs (cached next to the timeline in build/frames/<name>/), so a frame of
// any clip at any time is an <img>, and every frame of the film is exact.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync, spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FPS = 30;
const [tlPath, outPath, fromArg, toArg] = process.argv.slice(2);
if (!tlPath || !outPath) { console.log("usage: node film.mjs <timeline.json> <out.mp4> [from] [to]"); process.exit(1); }
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8"));
const base = path.dirname(path.resolve(tlPath));
const build = path.join(base, "build", "frames");

// clips -> frame folders (15 fps is plenty for a card; a "full" clip gets 30 fps and full height)
const fullClips = new Set(tl.scenes.filter((s) => s.type === "full").map((s) => s.clip));
const clips = {};
for (const [name, src] of Object.entries(tl.clips)) {
  const full = fullClips.has(name), fps = full ? 30 : 15, dir = path.join(build, `${name}${full ? "_full" : ""}`);
  const abs = path.resolve(base, src);
  if (!fs.existsSync(path.join(dir, "00001.jpg"))) {
    fs.mkdirSync(dir, { recursive: true });
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", abs, "-vf", `fps=${fps},scale=${full ? "-2:1000" : "-2:640"}`, "-q:v", "3", path.join(dir, "%05d.jpg")]);
    if (r.status !== 0) throw new Error(`frames of ${name}: ${r.stderr}`);
  }
  clips[name] = { dir: dir.replaceAll("\\", "/"), fps, count: fs.readdirSync(dir).filter((f) => f.endsWith(".jpg")).length };
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const f = u.pathname === "/file" ? u.searchParams.get("p") : path.join(HERE, u.pathname === "/" ? "remake.html" : u.pathname);
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const type = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml" }[path.extname(f).toLowerCase()] ?? "application/octet-stream";
  res.writeHead(200, { "Content-Type": type, "Cache-Control": "max-age=3600" });
  fs.createReadStream(f).pipe(res);
}).listen(0);
const port = server.address().port;

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT ?? "C:/Users/Public/Zylo/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("pageerror", (e) => console.log("page error:", e.message));
await page.goto(`http://localhost:${port}/remake.html`);
await page.waitForFunction(() => window.scenesLoaded === true);
await page.evaluate((t) => window.load(t), { ...tl, clips });

const end = tl.scenes.reduce((m, s) => Math.max(m, s.start + s.dur), 0);
const from = Number(fromArg ?? 0), to = Math.min(end, Number(toArg ?? end));
const n = Math.round((to - from) * FPS);
fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium", "-r", String(FPS), outPath], { stdio: ["pipe", "inherit", "inherit"] });
const stageEl = await page.$("#stage");
const t0 = Date.now();
for (let i = 0; i < n; i++) {
  await page.evaluate((t) => window.renderAt(t), from + i / FPS);
  const buf = await stageEl.screenshot({ type: "jpeg", quality: 92 });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  if (i % 60 === 0) process.stdout.write(`\r${(from + i / FPS).toFixed(1)}s / ${to.toFixed(1)}s`);
}
ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await browser.close();
server.close();
console.log(`\n${outPath}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

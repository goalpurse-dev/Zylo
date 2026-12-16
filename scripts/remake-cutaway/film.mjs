// Films the remake ($0, local Chrome): node film.mjs <episode dir> <out.mp4> [from] [to]
// Reads build/timeline.json + build/audio.wav (build.mjs). Clips are cut into numbered JPGs once (full size, 30 fps,
// cached in build/frames/<name>/), each frame of the film is a lossless PNG of the page, x264 CRF 14, AAC 256k.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync, spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FPS = Number(process.env.FILM_FPS ?? 30);
const CLIP_FPS = 30;
const [dirArg, outPath, fromArg, toArg] = process.argv.slice(2);
if (!dirArg || !outPath) { console.log("usage: node film.mjs <episode dir> <out.mp4> [from] [to]"); process.exit(1); }
const dir = path.resolve(dirArg), B = path.join(dir, "build");
const tl = JSON.parse(fs.readFileSync(path.join(B, "timeline.json"), "utf8"));

const clips = {};
for (const [name, c] of Object.entries(tl.clips)) {
  const src = typeof c === "string" ? c : c.src, secs = typeof c === "string" ? tl.clipSeconds ?? 60 : c.seconds;
  const fdir = path.join(B, "frames", name);
  if (!fs.existsSync(path.join(fdir, "00001.jpg"))) {
    fs.mkdirSync(fdir, { recursive: true });
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-t", String(secs), "-i", src, "-vf", `fps=${CLIP_FPS}`, "-q:v", "2", path.join(fdir, "%05d.jpg")]);
    if (r.status !== 0) throw new Error(`frames of ${name}: ${r.stderr}`);
  }
  // a few source clips carry single black frames (they flashed in the film): each becomes a copy of the frame before it
  const list = fs.readdirSync(fdir).filter((f) => f.endsWith(".jpg")).sort();
  const sizes = list.map((f) => fs.statSync(path.join(fdir, f)).size), med = [...sizes].sort((a, b) => a - b)[sizes.length >> 1];
  // (raw: a clip whose plain frames are real, like the grey blocks of the Blender build-up, keeps every frame)
  if (!c.raw) for (let i = 1; i < list.length; i++) if (sizes[i] < med * 0.3) { fs.copyFileSync(path.join(fdir, list[i - 1]), path.join(fdir, list[i])); sizes[i] = sizes[i - 1]; }
  clips[name] = { dir: fdir.replaceAll("\\", "/"), fps: CLIP_FPS, count: list.length };
}
if (process.env.PREPARE_ONLY) process.exit(0);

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
const page = await browser.newPage({ viewport: { width: tl.W ?? 1920, height: tl.H ?? 1080 }, deviceScaleFactor: Number(process.env.FILM_SCALE ?? 1) });
if (process.env.FILM_LOCAL_FONTS) await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
page.on("pageerror", (e) => console.log("page error:", e.message));
await page.goto(`http://localhost:${port}/remake.html`);
if (process.env.FILM_LOCAL_FONTS) await page.addStyleTag({ content: `
  @font-face { font-family: Inter; src: local("Segoe UI Black"); font-weight: 800 1000; }
  @font-face { font-family: Inter; src: local("Segoe UI"); font-weight: 100 799; }
` });
await page.waitForFunction(() => window.scenesLoaded === true);
await page.evaluate((t) => window.load(t), { ...tl, clips });

// STILLS=1.2,5,9 -> PNGs of those moments in <out> (a folder), for checking the look before a full film
if (process.env.STILLS) {
  fs.mkdirSync(outPath, { recursive: true });
  const stageEl = await page.$("#stage");
  for (const t of process.env.STILLS.split(",").map(Number)) {
    await page.evaluate((x) => window.renderAt(x), t);
    await stageEl.screenshot({ path: path.join(outPath, `t${t.toFixed(2).padStart(6, "0")}.png`) });
  }
  await browser.close(); server.close(); process.exit(0);
}
const end = tl.scenes.at(-1).start + tl.scenes.at(-1).dur;
const from = Number(fromArg ?? 0), to = Math.min(end, Number(toArg ?? end));
const n = Math.round((to - from) * FPS);
fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
const audio = path.join(B, "audio.wav"), withAudio = fs.existsSync(audio) && !process.env.NOAUDIO;
const args = ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-"];
if (withAudio) args.push("-ss", String(from), "-t", String(to - from), "-i", audio);
args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", process.env.FILM_CRF ?? "14", "-preset", process.env.FILM_PRESET ?? "slow", "-tune", "animation", "-r", String(FPS), "-movflags", "+faststart");
if (process.env.FILM_THREADS) args.push("-threads", process.env.FILM_THREADS);
if (withAudio) args.push("-c:a", "aac", "-b:a", "256k", "-shortest");
args.push(outPath);
const ff = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
const stageEl = await page.$("#stage");
const cdp = process.env.FILM_JPEG ? await page.context().newCDPSession(page) : null;
const t0 = Date.now();
for (let i = 0; i < n; i++) {
  await page.evaluate((t) => window.renderAt(t), from + i / FPS);
  const buf = cdp
    ? Buffer.from((await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 96 })).data, "base64")
    : await stageEl.screenshot({ type: "png" });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  if (i % 90 === 0) process.stdout.write(`\r${(from + i / FPS).toFixed(1)}s / ${to.toFixed(1)}s`);
}
ff.stdin.end();
const status = await new Promise((r) => ff.on("close", r));
await browser.close();
server.close();
if (status !== 0) throw new Error(`FFmpeg exited with status ${status}`);
console.log(`\n${outPath}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

// Renders the Clipping gameplay loops (scripts/clipping/loops/scenes.js) free on the laptop: headless Chrome on the GPU,
// one frame at a time (time-stepped, so it never drops frames), piped to ffmpeg.
//   node scripts/clipping/loops/render.mjs                      all three, 60 s, 1080x1920, 30 fps
//   node scripts/clipping/loops/render.mjs sand --stills 0,1,1.2,60   stills only (artifacts/clipping/loops/)
// Videos go to assets/clipping/gameplay/<id>.mp4 (the gameplay library; then run node scripts/clipping/gameplay.mjs).
// The loop check: frame 0 and the frame at 60 s must be the same picture (printed as "seam diff").
import http from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, "../../..");
const THREE_DIR = join(root, "scripts/blockyWorlds/engine/node_modules/three");
export const LOOPS = { sand: "kinetic-sand-cutting", marble: "marble-run", parkour: "blocky-parkour", fpv: "first-person-parkour", lava: "lava-cave-parkour", city: "city-runner", balls: "ball-drop" };
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const names = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const FPS = Number(opt("fps", 30)), SECONDS = Number(opt("seconds", 60)), stills = opt("stills", null);
const OUT = join(root, "assets/clipping/gameplay"), STILLS = join(root, "artifacts/clipping/loops");
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json" };

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = u.startsWith("/three/") ? join(THREE_DIR, u.slice(7)) : u.startsWith("/loops/") ? join(here, u.slice(7)) : null;
  if (!file || !file.startsWith(u.startsWith("/three/") ? THREE_DIR : here) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--use-angle=default", "--enable-webgl", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"] });

async function open(name) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on("pageerror", (e) => console.log(`${name} page error: ${e.message}`));
  page.on("console", (m) => { if (/^vox|error/i.test(m.text())) console.log(`${name}: ${m.text().slice(0, 300)}`); });
  await page.goto(`http://127.0.0.1:${port}/loops/page.html?scene=${name}`);
  await page.waitForFunction("window.ready === true || !!window.engineError", null, { timeout: 120000 });
  const err = await page.evaluate(() => window.engineError ?? null);
  if (err) throw new Error(`${name}: ${err}`);
  return page;
}
const grab = (page, t, q = 0.93) => page.evaluate(([t, q]) => { window.renderAt(t); return window.frameData(q); }, [t, q]).then((d) => Buffer.from(d.slice(d.indexOf(",") + 1), "base64"));

for (const name of names.length ? names : Object.keys(LOOPS)) {
  const page = await open(name);
  if (stills) {
    mkdirSync(STILLS, { recursive: true });
    for (const t of stills.split(",").map(Number)) writeFileSync(join(STILLS, `${name}-${t}.jpg`), await grab(page, t, 0.9));
    console.log(`${name}: stills in ${STILLS}`);
  } else {
    mkdirSync(OUT, { recursive: true });
    const out = join(OUT, `${LOOPS[name]}.mp4`), frames = Math.round(SECONDS * FPS), t0 = Date.now();
    const ff = spawn(process.env.FFMPEG ?? "ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-r", String(FPS), out], { stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
    const done = new Promise((ok, no) => ff.on("close", (c) => (c === 0 ? ok() : no(new Error(`ffmpeg ${c}`)))));
    for (let f = 0; f < frames; f++) {
      const buf = await grab(page, f / FPS);
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
      if (f % 300 === 0) console.log(`${name}: frame ${f}/${frames} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
    ff.stdin.end(); await done;
    const a = await grab(page, 0), b = await grab(page, SECONDS);
    console.log(`${name}: ${out} in ${((Date.now() - t0) / 1000).toFixed(0)} s · seam diff ${a.equals(b) ? "0 (identical frames)" : "frames differ"}`);
  }
  await page.close();
}
await browser.close();
server.close();

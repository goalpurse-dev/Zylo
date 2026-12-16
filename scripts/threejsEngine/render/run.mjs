// Three.js engine runner: headless Chromium (Playwright) renders a job's frames; ffmpeg encodes.
//   node scripts/threejsEngine/render/run.mjs --job <job.json> --out <dir> [--stills t1,t2,...] [--video] [--audio <wav>]
//     [--check] [--gpu swiftshader|d3d11|vulkan|egl]
// Stills: <out>/still_<t>.png. Video: <out>/video.mp4 (1080x1920 30 fps H.264, audio muxed as given) + frames.json
// (per frame: shot, caption, camera checks) + timing.json (load, render, encode seconds).
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg", ".wav": "audio/wav", ".ttf": "font/ttf" };

export function serve(root = ROOT) {
  return new Promise((res) => {
    const s = http.createServer((q, r) => {
      const p = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname));
      if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { "content-type": MIME[path.extname(p)] ?? "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(p).pipe(r);
    }).listen(0, "127.0.0.1", () => res({ server: s, url: `http://127.0.0.1:${s.address().port}` }));
  });
}

const GPU_ARGS = {
  d3d11: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
  vulkan: ["--use-angle=vulkan", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-features=Vulkan"],
  egl: ["--use-gl=angle", "--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"],
  swiftshader: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
};

const NV_EGL = "/usr/share/glvnd/egl_vendor.d/10_nvidia.json";
/** a browser on the GPU: "auto" tries EGL, EGL with only the NVIDIA vendor file, then Vulkan, and keeps the first whose
 * WebGL renderer is the NVIDIA GPU (the old Blocky worker's finding on RunPod: runpod/gpu.mjs) */
async function launch(gpu, log) {
  const tries = gpu === "auto" ? [["egl", {}], ["egl", { __EGL_VENDOR_LIBRARY_FILENAMES: NV_EGL }], ["vulkan", {}]] : [[gpu, {}]];
  for (const [g, env] of tries) {
    const b = await chromium.launch({ headless: true, channel: process.env.PW_CHANNEL || undefined, args: [...(GPU_ARGS[g] ?? []), "--disable-dev-shm-usage"], env: { ...process.env, ...env } }).catch((e) => { log(`launch ${g}: ${String(e.message).slice(0, 200)}`); return null; });
    if (!b) continue;
    if (gpu !== "auto") return b;
    const p = await b.newPage();
    const r = await p.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2"); const e = gl && gl.getExtension("WEBGL_debug_renderer_info"); return gl ? (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "no webgl2"; });
    await p.close();
    log(`gpu try ${g}${env.__EGL_VENDOR_LIBRARY_FILENAMES ? " (nvidia egl only)" : ""}: ${r}`);
    if (/nvidia|geforce|rtx|quadro|tesla|a[0-9]{2,4}/i.test(r) && !/swiftshader|llvmpipe/i.test(r)) return b;
    await b.close();
  }
  throw new Error("NO_GPU: no flag set gave WebGL on the GPU");
}

export async function openEngine(job, { gpu = process.env.THREEJS_GPU || (process.platform === "win32" ? "d3d11" : "egl"), log = console.log } = {}) {   // THREEJS_GPU=swiftshader on the CPU worker (stills)
  const { server, url } = await serve();
  const browser = await launch(gpu, log);
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") log(`[page ${m.type()}] ${m.text().slice(0, 300)}`); });
  page.on("pageerror", (e) => log(`[page error] ${e.message}`));
  await page.goto(`${url}/scripts/threejsEngine/page/index.html`);
  await page.waitForFunction(() => window.ENGINE_READY === true, null, { timeout: 30000 });
  const info = await page.evaluate((j) => window.ENGINE.load(j), job);
  return { page, browser, server, url, info, close: async () => { await browser.close(); server.close(); } };
}

const b64 = (d) => Buffer.from(d.slice(d.indexOf(",") + 1), "base64");

async function main() {
  const jobPath = arg("job"), OUT = path.resolve(arg("out", "."));
  fs.mkdirSync(OUT, { recursive: true });
  const job = JSON.parse(fs.readFileSync(jobPath, "utf8"));
  const T = { start: Date.now() };
  const E = await openEngine(job, { gpu: arg("gpu", undefined) ?? (process.platform === "win32" ? "d3d11" : "egl") });
  T.loadS = (Date.now() - T.start) / 1000;
  console.log(`engine up: ${JSON.stringify(E.info)} in ${T.loadS.toFixed(1)} s`);
  const timing = { loadS: T.loadS, renderer: E.info.renderer };
  if (has("stills")) {
    const ts = arg("stills").split(",").map(Number), rows = [];
    const t0 = Date.now();
    for (const t of ts) {
      const r = await E.page.evaluate(([t, c]) => window.ENGINE.frame(t, { check: c }), [t, has("check")]);
      const png = await E.page.evaluate(() => window.ENGINE.capture("png"));
      const f = path.join(OUT, `still_${t.toFixed(2)}.png`);
      fs.writeFileSync(f, b64(png));
      rows.push({ t, file: f, ...r });
    }
    timing.stillsS = (Date.now() - t0) / 1000;
    fs.writeFileSync(path.join(OUT, "stills.json"), JSON.stringify(rows, null, 1));
    console.log(`${ts.length} stills in ${timing.stillsS.toFixed(1)} s`);
  }
  if (has("video")) {
    const fps = job.fps ?? 30, dur = job.duration ?? job.shots.at(-1).t1, n = Math.round(dur * fps);
    const audio = arg("audio");
    const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
      ...(audio ? ["-i", audio] : []), "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(fps),
      ...(audio ? ["-c:a", "aac", "-b:a", "192k", "-shortest"] : []), "-movflags", "+faststart", path.join(OUT, "video.mp4")], { stdio: ["pipe", "inherit", "inherit"] });
    const frames = [], t0 = Date.now();
    for (let k = 0; k < n; k++) {
      const t = job.loop ? (k / fps) % job.loop : k / fps;   // loop: a longer render of the same story (cost tests)
      const [r, jpg] = await E.page.evaluate(([t, c]) => { const r = window.ENGINE.frame(t, { check: c }); return [r, window.ENGINE.capture("jpeg", 0.93)]; }, [t, has("check") && k % 5 === 0]);
      frames.push({ k, t: +t.toFixed(4), shot: r.shot, caption: r.caption?.text ?? null, checks: r.checks ?? null });
      if (!ff.stdin.write(b64(jpg))) await new Promise((res) => ff.stdin.once("drain", res));
      if (k % 60 === 0) process.stdout.write(`frame ${k}/${n} ${((Date.now() - t0) / 1000).toFixed(1)} s\n`);
    }
    timing.renderS = (Date.now() - t0) / 1000;
    ff.stdin.end();
    const te = Date.now();
    await new Promise((res) => ff.on("close", res));
    timing.encodeTailS = (Date.now() - te) / 1000;
    timing.frames = n; timing.msPerFrame = +((timing.renderS * 1000) / n).toFixed(1);
    fs.writeFileSync(path.join(OUT, "frames.json"), JSON.stringify(frames));
    console.log(`video: ${n} frames, ${timing.renderS.toFixed(1)} s render (${timing.msPerFrame} ms/frame), encode tail ${timing.encodeTailS.toFixed(1)} s`);
  }
  timing.totalS = (Date.now() - T.start) / 1000;
  fs.writeFileSync(path.join(OUT, "timing.json"), JSON.stringify(timing, null, 1));
  await E.close();
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });

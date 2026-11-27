// THE RENDER POD's job loop (owner 2026-11-27: "Fly should do no drawing at all"). Runs on ONE RunPod GPU pod per video
// and draws everything: the build stills, the stills, the repair rounds, the final. NO inbound connection: the worker on
// Fly (pod/client.mjs) and this pod talk through signed storage files only (the pattern of port/gpuRender.mjs):
//   SLOTS (env): a signed URL of slots.json = [{ job, res: [put x4] }] (job = a signed GET of job_<k>.json, "" until sent)
//   job_<k>.json = { kind: "stills" | "final", files: [signed GETs of tar.gz parts], dirs | segs + audio + out, want }
//   res parts    = the results as tar.gz, cut into <= 40 MB parts (the storage limit)
//   the log (PUT_LOG, every 10 s): "HEALTH {...}", "PROGRESS <k> <done>/<total>", "DONE <k> <parts>", "FAILED <k> ..."
//   node scripts/threejsEngine/pod/worker.mjs   (cwd = the repo layout)
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const ROOT = process.cwd(), LOG = path.join(ROOT, "out", "progress.log");
fs.mkdirSync(path.dirname(LOG), { recursive: true });
const log = (m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m}\n`; fs.appendFileSync(LOG, l); process.stdout.write(l); };
const safe = (p) => { const r = path.resolve(ROOT, String(p ?? "")); if (!r.startsWith(path.join(ROOT, "reference") + path.sep)) throw new Error(`path not allowed: ${p}`); return r; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (u) => { const r = await fetch(u); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; };
const put = async (u, b) => { const r = await fetch(u, { method: "PUT", body: b }); if (!r.ok) throw new Error(`upload HTTP ${r.status}`); };
const runNode = (args) => new Promise((resolve) => { const p = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, THREEJS_GPU: "auto" } }); let err = ""; p.stderr.on("data", (b) => { err = (err + b).slice(-4000); }); p.stdout.on("data", () => {}); p.on("close", (code) => resolve({ code, err })); });

// THE GPU CHECK: the WebGL renderer must be the NVIDIA GPU (never SwiftShader / llvmpipe)
async function health() {
  const h = { ok: false, gpu: null, software: true, ffmpeg: spawnSync("ffmpeg", ["-version"]).status === 0 };
  try {
    const { openEngine } = await import(path.join(ROOT, "scripts/threejsEngine/render/run.mjs"));
    const job = { width: 64, height: 64, fps: 30, duration: 1, assets: {}, things: {}, recipes: {}, monsters: {}, set: { kind: "studio", time: "day" }, words: [], captions: false, shots: [{ t0: 0, t1: 1, size: "wide", light: "lit", cam: { loc: [0, -6, 2], tgt: [0, 0, 1], lens: 30, move: "locked" }, actors: [], props: [], things: [], monsters: [] }] };
    const E = await openEngine(job, { gpu: "auto", log: () => {} });
    h.gpu = await E.page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2"); const e = gl?.getExtension("WEBGL_debug_renderer_info"); return gl ? (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "webgl2") : "none"; });
    await E.close();
    h.software = /swiftshader|llvmpipe|software/i.test(h.gpu) || !/nvidia|rtx|geforce|quadro|tesla/i.test(h.gpu);
  } catch (e) { h.gpu = `error: ${String(e.message).slice(0, 160)}`; }
  h.ok = !h.software && h.ffmpeg;
  return h;
}

async function unpack(urls) {
  for (const u of urls ?? []) {
    const b = await get(u); if (!b) throw new Error("a file part did not download");
    const tgz = path.join(ROOT, `.in_${Date.now()}.tgz`); fs.writeFileSync(tgz, b);
    for (const p of spawnSync("tar", ["tzf", tgz], { encoding: "utf8" }).stdout.split("\n").filter(Boolean)) if (!p.endsWith("/")) safe(p);
    const r = spawnSync("tar", ["xzf", tgz, "--no-same-owner", "-C", ROOT], { encoding: "utf8" }); fs.rmSync(tgz, { force: true });
    if (r.status !== 0) throw new Error(`unpack: ${r.stderr.slice(-200)}`);
  }
}
/** the results (repo paths) as tar.gz parts of <= 40 MB, uploaded to the slot's result URLs */
async function upload(k, rels, puts) {
  const list = path.join(ROOT, `.res_${k}.txt`), tgz = path.join(ROOT, `.res_${k}.tgz`);
  fs.writeFileSync(list, rels.filter((r) => fs.existsSync(path.join(ROOT, r))).join("\n"));
  spawnSync("tar", ["czf", tgz, "-C", ROOT, "-T", list]);
  const b = fs.readFileSync(tgz), MAX = 40 * 1024 * 1024, n = Math.max(1, Math.ceil(b.length / MAX));
  if (n > puts.length) throw new Error(`results too big (${(b.length / 1e6).toFixed(0)} MB)`);
  for (let i = 0; i < n; i++) await put(puts[i], b.subarray(i * MAX, (i + 1) * MAX));
  fs.rmSync(tgz, { force: true }); fs.rmSync(list, { force: true });
  return n;
}

async function work(k, J) {
  await unpack(J.files);
  if (J.kind === "files") return [];   // the files are unpacked: nothing to send back
  if (J.kind === "stills") {
    const out = [];
    for (const [i, d] of J.dirs.entries()) {
      const r = await runNode([path.join(ROOT, "scripts/threejsEngine/port/gateStills.mjs"), safe(d)]);
      if (r.code !== 0) fs.writeFileSync(path.join(safe(d), "gate_error.txt"), r.err);
      for (const f of fs.readdirSync(safe(d))) if (/^(still_\d+\.png|gate_out\.json|gate_error\.txt)$/.test(f)) out.push(`${d}/${f}`);
      log(`PROGRESS ${k} ${i + 1}/${J.dirs.length}`);
    }
    return out;
  }
  if (J.kind === "final") {
    const outs = [];
    for (const [i, s] of J.segs.entries()) {
      const o = path.join(safe(J.out), "pod_final", `seg${String(i + 1).padStart(2, "0")}`); fs.mkdirSync(o, { recursive: true });
      const r = await runNode([path.join(ROOT, "scripts/threejsEngine/render/run.mjs"), "--job", path.join(safe(s), "job.json"), "--out", o, "--video", "--gpu", "auto"]);
      if (r.code !== 0) throw new Error(`segment ${i + 1}: ${r.err.slice(-300)}`);
      outs.push(path.join(o, "video.mp4")); log(`PROGRESS ${k} ${i + 1}/${J.segs.length + 1}`);
    }
    const list = path.join(safe(J.out), "pod_final", "list.txt"); fs.writeFileSync(list, outs.map((f) => `file '${f}'`).join("\n"));
    const v = path.join(safe(J.out), "pod_final", "video_noaudio.mp4"), fin = path.join(safe(J.out), "video.mp4");
    let r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-map", "0:v", "-c", "copy", v], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`concat: ${r.stderr.slice(-300)}`);
    r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", v, ...(J.audio ? ["-i", safe(J.audio)] : []), "-c:v", "copy", ...(J.audio ? ["-c:a", "aac", "-b:a", "192k", "-shortest"] : []), "-movflags", "+faststart", fin], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`mix: ${r.stderr.slice(-300)}`);
    log(`PROGRESS ${k} ${J.segs.length + 1}/${J.segs.length + 1}`);
    return [`${J.out}/video.mp4`];
  }
  throw new Error(`unknown job kind ${J.kind}`);
}

const h = await health();
log(`HEALTH ${JSON.stringify(h)}`);
if (!h.ok) { log("not a working GPU: waiting to be terminated"); await sleep(3600000); process.exit(1); }
const slots = JSON.parse((await get(process.env.SLOTS)).toString());
for (let k = 0; k < slots.length; k++) {
  let J = null;
  // (a cache-busting parameter: the slot is overwritten in place, a cached "{}" must never be read again)
  for (;;) { const b = await get(`${slots[k].job}${slots[k].job.includes("?") ? "&" : "?"}cb=${Date.now()}`).catch(() => null); const t = b?.toString().trim(); if (t && t !== "{}") { try { J = JSON.parse(t); break; } catch { /* half written */ } } await sleep(1500); }
  if (J.kind === "stop") { log(`STOP ${k}`); break; }
  const t0 = Date.now();
  try { const out = await work(k, J); const n = await upload(k, out, slots[k].res); log(`DONE ${k} ${n} ${((Date.now() - t0) / 1000).toFixed(1)}`); }
  catch (e) { log(`FAILED ${k} ${String(e.message).replace(/\s+/g, " ").slice(0, 400)}`); }
}
log("job loop ended");
await sleep(3600000);

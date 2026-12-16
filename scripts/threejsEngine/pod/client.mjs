// THE RENDER POD, the worker's side (owner 2026-11-27): ONE RunPod GPU pod per video does all the drawing
// (pod/worker.mjs); the worker on Fly starts it early (while the voice and the plan are made), sends each job's few files,
// collects the stills / the video, and always terminates it. A pod that renders in software or never gets ready is
// replaced: at most 3 pods per video, then the run fails (and is refunded by the runner).
// NO inbound connection to the pod (RunPod's HTTP proxy never opened our port): everything goes through signed storage
// files, the pattern port/gpuRender.mjs proved: the boot (a bundle + run.sh), the log (every 10 s), job / result slots.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
export const POD_PREFIX = "zyvo-3js-";
export const PINS = { image: "mcr.microsoft.com/playwright:v1.63.0-noble", playwright: "1.63.0", three: "0.187.0" };
const GPUS = ["NVIDIA RTX A4000", "NVIDIA RTX A4500", "NVIDIA RTX 4000 Ada Generation", "NVIDIA RTX A5000", "NVIDIA GeForce RTX 3090", "NVIDIA GeForce RTX 4090", "NVIDIA L4", "NVIDIA RTX 2000 Ada Generation", "NVIDIA GeForce RTX 3080", "NVIDIA A40", "NVIDIA RTX A6000"];   // cheapest first; supply comes and goes
const SLOTS = 40, RES_PARTS = 4, PART_MAX = 40 * 1024 * 1024, MAX_HR = 0.5;   // MAX_HR: the first pass takes only pods up to this ($/h)
const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");
const tarPath = (p) => p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "/$1");   // Git's tar on the laptop; plain paths on Linux
const tar = (args) => execFileSync("tar", process.platform === "win32" ? args.map((a) => (/^[A-Za-z]:[\\/]/.test(a) ? tarPath(a) : a)) : args, { maxBuffer: 1 << 30 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function lib() {
  const m = await import(pathToFileURL(path.join(ROOT, "scripts/blockyWorlds/engine/runpod/client.mjs")).href);
  return { E: m.loadEnv(), storage: m.storage };
}
const gql = async (E, query, variables) => (await fetch(`https://api.runpod.io/graphql?api_key=${E.RUNPOD_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) })).json();

// ---- THE BASE BUNDLE (the renderer code + its packages + run.sh; the same for every video of this image): uploaded once
const BASE_FILES = ["scripts/threejsEngine/page", "scripts/threejsEngine/render", "scripts/threejsEngine/pod", "scripts/threejsEngine/port/gateStills.mjs", "scripts/threejsEngine/package.json",
  "scripts/threejsEngine/node_modules/three/package.json", "scripts/threejsEngine/node_modules/three/build", "scripts/threejsEngine/node_modules/three/examples/jsm",
  "scripts/threejsEngine/node_modules/playwright", "scripts/threejsEngine/node_modules/playwright-core"];
// the pod's boot script (in the bundle): the log every 10 s, the GPU vendor files, ffmpeg, then the job loop
const RUN_SH = `#!/bin/bash
cd /w; mkdir -p out
log() { echo "[$(date +%H:%M:%S)] $*" >> out/progress.log; }
( while true; do node -e 'fetch(process.env.PUT_LOG,{method:"PUT",body:require("fs").readFileSync("out/progress.log")}).catch(()=>{})' 2>/dev/null; sleep 10; done ) &
log "boot"; nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader >> out/progress.log 2>&1 || log "no nvidia-smi"
(apt-get update -qq && apt-get install -y -qq --no-install-recommends ffmpeg) > out/apt.log 2>&1; log "ffmpeg $(ffmpeg -version 2>/dev/null | head -1 | cut -c1-30)"
mkdir -p /usr/share/glvnd/egl_vendor.d /etc/vulkan/icd.d
echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libEGL_nvidia.so.0"}}' > /usr/share/glvnd/egl_vendor.d/10_nvidia.json
echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libGLX_nvidia.so.0","api_version":"1.3"}}' > /etc/vulkan/icd.d/nvidia_icd.json
node scripts/threejsEngine/pod/worker.mjs >> out/progress.log 2>&1 || log "job loop exited $?"
sleep 3600
`;
let BASE = null;
async function baseBundle(log) {
  // (2026-12-02: 43 paid orders failed with "BOOT FAILED tar xzf /w/w.tgz") the bundle's download link is signed for 6 h and
  // was kept for the worker's whole life: from 6 h after a deploy every pod downloaded an expired link. Re-signed every hour.
  if (BASE && Date.now() - BASE.at < 60 * 60_000) return BASE;
  if (BASE) { try { const { E, storage } = await lib(); const u = await storage(E, `blocky-worlds-test/threejs-pod-base/${BASE.ver}`).signGet("base.tgz", 6 * 3600); if (u) { BASE = { ...BASE, url: u, at: Date.now() }; return BASE; } } catch { /* made again below */ } BASE = null; }
  const { E, storage } = await lib();
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "zyvo-3js-base-")), tgz = path.join(T, "base.tgz");
  fs.writeFileSync(path.join(T, "run.sh"), RUN_SH);
  tar(["czf", tgz, "-C", ROOT, ...BASE_FILES.filter((f) => fs.existsSync(path.join(ROOT, f))), "-C", T, "run.sh"]);
  const b = fs.readFileSync(tgz), ver = crypto.createHash("sha256").update(b).digest("hex").slice(0, 16);
  const st = storage(E, `blocky-worlds-test/threejs-pod-base/${ver}`);
  let url = await st.signGet("base.tgz", 6 * 3600).catch(() => null);
  if (!url) { await st.put("base.tgz", b, "application/gzip"); url = await st.signGet("base.tgz", 6 * 3600); log(`render pod: base bundle ${ver} uploaded (${(b.length / 1e6).toFixed(1)} MB)`); }
  fs.rmSync(T, { recursive: true, force: true });
  BASE = { url, ver, bytes: b.length, at: Date.now() };
  return BASE;
}
// the start command: exactly the boot of the render test that worked (download the bundle, unpack, run.sh)
const BOOT = `const fs=require("fs"),cp=require("child_process");fs.mkdirSync("/w",{recursive:true});fetch(process.env.TGZ).then(r=>r.arrayBuffer()).then(b=>{fs.writeFileSync("/w/w.tgz",Buffer.from(b));cp.execSync("tar xzf /w/w.tgz --no-same-owner -C /w");cp.execSync("bash /w/run.sh",{stdio:"inherit"})}).catch(e=>{fetch(process.env.PUT_LOG,{method:"PUT",body:"BOOT FAILED "+e.message})})`;

/** the pod's storage: its log, its job slots (placeholders, signed for reading) and its result slots (signed uploads) */
async function mailbox(label) {
  const { E, storage } = await lib();
  const prefix = `blocky-worlds-test/threejs-pod/${label}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  const st = storage(E, prefix);
  const PUT_LOG = await st.signPut("progress.log");
  const slots = await Promise.all(Array.from({ length: SLOTS }, async (_, k) => {
    await st.put(`job_${k}.json`, Buffer.from("{}"), "application/json");
    return { job: await st.signGet(`job_${k}.json`, 6 * 3600), res: await Promise.all(Array.from({ length: RES_PARTS }, (_, i) => st.signPut(`res_${k}_${i}.bin`))) };
  }));
  await st.put("slots.json", Buffer.from(JSON.stringify(slots)), "application/json");
  return { st, prefix, PUT_LOG, SLOTS_URL: await st.signGet("slots.json", 6 * 3600), next: 0, sent: new Set(), seen: 0, lines: [] };
}

// THE POD'S STATE IN A FILE: the planner and the renderer run as their own processes; each opens the pod from this file,
// uses the next job slot and records what it sent (the steps run one after another: one writer at a time)
/** (owner 2026-11-29, the warm GPU handed between machines) is this pod still running? */
export async function podAlive(id) { try { const { E } = await lib(); const r = await gql(E, `query($input: PodFilter) { pod(input: $input) { id desiredStatus runtime { uptimeInSeconds } } }`, { input: { podId: id } }); const p = r?.data?.pod; return !!p && p.desiredStatus === "RUNNING" && p.runtime != null; } catch { return false; } }
export function savePod(pod, file = pod.file) {
  if (!file) return;
  fs.writeFileSync(file, JSON.stringify({ id: pod.id, costPerHr: pod.costPerHr, gpu: pod.gpu, createdAt: pod.createdAt, readyS: pod.readyS, prefix: pod.box.prefix, next: pod.box.next, sent: [...pod.box.sent], seen: pod.box.seen }));
  pod.file = file;
}
export async function openPod(file) {
  const s = JSON.parse(fs.readFileSync(file, "utf8")), { E, storage } = await lib();
  return { id: s.id, costPerHr: s.costPerHr, gpu: s.gpu, createdAt: s.createdAt, readyS: s.readyS, file, box: { st: storage(E, s.prefix), prefix: s.prefix, next: s.next, sent: new Set(s.sent ?? []), seen: s.seen ?? 0, lines: [] } };
}
/** the pod's log since the last read (new lines kept on pod.box.lines) */
async function readLog(pod, log = null) {
  const lg = (await pod.box.st.get("progress.log").catch(() => null))?.toString() ?? "";
  if (lg.length <= pod.box.seen) return [];
  const fresh = lg.slice(pod.box.seen).split("\n").filter(Boolean); pod.box.seen = lg.length; pod.box.lines.push(...fresh);
  if (log) for (const l of fresh) if (!/^\[\S+\] PROGRESS /.test(l)) log(`render pod ${pod.id}: ${l.slice(0, 200)}`);
  return fresh;
}

/** the RunPod account's balance in USD (null when it can't be read) */
/** the GPU engine bundle's current download link (the health check fetches it) */
export async function bundleUrl(log = () => {}) { return (await baseBundle(log)).url; }
export async function podBalance() { try { const { E } = await lib(); const r = await gql(E, "query { myself { clientBalance } }", {}); const b = r?.data?.myself?.clientBalance; return typeof b === "number" ? b : null; } catch { return null; } }
/** ONE pod for this video: at most `tries` pods (a software renderer or no health in waitSec = the next one) */
export async function startPod({ log = console.log, tries = 3, waitSec = 180, label = "run" } = {}) {   // (owner 2026-11-28) 3 minutes, then the next pod
  const { E } = await lib(), base = await baseBundle(log), problems = [];
  let gi = 0, lowBalance = false, failedUsd = 0;   // (the pods that never started: their cost is carried, booked as failed starts)
  for (let attempt = 1; attempt <= tries; attempt++) {
    const box = await mailbox(label);
    let pod = null;
    // two passes over the cards (cheapest first): the first takes only pods up to MAX_HR, the second any (supply comes
    // and goes: a 4090 at $0.89/h made one test video cost $0.21 instead of $0.03)
    for (; gi < GPUS.length * 4 && !pod; gi++) {
      const gpuTypeId = GPUS[Math.floor(gi / 2) % GPUS.length], cloudType = gi % 2 ? "SECURE" : "COMMUNITY", cheapPass = gi < GPUS.length * 2;
      const r = await gql(E, `mutation($input: PodFindAndDeployOnDemandInput) { podFindAndDeployOnDemand(input: $input) { id costPerHr machine { gpuDisplayName } } }`, {
        input: { cloudType, gpuCount: 1, volumeInGb: 0, containerDiskInGb: 30, minVcpuCount: 4, minMemoryInGb: 15, gpuTypeId, name: `${POD_PREFIX}${label}`.slice(0, 60), imageName: PINS.image,
          dockerArgs: "node -e eval(process.env.BOOT)", env: [{ key: "BOOT", value: BOOT }, { key: "TGZ", value: base.url }, { key: "PUT_LOG", value: box.PUT_LOG }, { key: "SLOTS", value: box.SLOTS_URL }, { key: "NVIDIA_DRIVER_CAPABILITIES", value: "all" }] } });
      const p = r?.data?.podFindAndDeployOnDemand;
      if (p?.id && cheapPass && Number(p.costPerHr) > MAX_HR) { log(`render pod: ${gpuTypeId} / ${cloudType} at $${p.costPerHr}/h is over $${MAX_HR}/h: released, a cheaper one first`); await gql(E, `mutation($input: PodTerminateInput!) { podTerminate(input: $input) }`, { input: { podId: p.id } }).catch(() => {}); continue; }
      if (p?.id) pod = { id: p.id, costPerHr: p.costPerHr, gpu: p.machine?.gpuDisplayName ?? gpuTypeId, gpuTypeId, cloudType, createdAt: Date.now(), attempt, box };
      else { if (/balance is too low|add funds/i.test(JSON.stringify(r?.errors ?? ""))) lowBalance = true; if (!cheapPass) log(`render pod: ${gpuTypeId} / ${cloudType}: ${JSON.stringify(r?.errors ?? r).slice(0, 160)}`); }
    }
    // (owner 2026-11-28, runs 41514aad + f176ea76) RunPod's own answer, said plainly: an empty account is not "no GPU free"
    if (!pod) { problems.push(lowBalance ? "the GPU service (RunPod) account is out of credit: its balance is too low to rent a pod" : "no GPU pod available"); break; }
    log(`render pod ${attempt}/${tries}: ${pod.id} ${pod.gpu} (${pod.cloudType}) at $${pod.costPerHr}/h`);
    const t0 = Date.now(); let h = null;
    while (!h && (Date.now() - t0) / 1000 < waitSec) {
      await sleep(5000);
      for (const l of await readLog(pod, log)) { const m = l.match(/HEALTH (\{.*\})/); if (m) { try { h = JSON.parse(m[1]); } catch { /* */ } } if (/BOOT FAILED/.test(l)) h = { ok: false, gpu: l }; }
    }
    pod.health = h; pod.readyS = (Date.now() - pod.createdAt) / 1000;
    if (h?.ok) { log(`render pod ready in ${pod.readyS.toFixed(0)} s: ${h.gpu}`); pod.failedStartsUsd = +failedUsd.toFixed(5); return pod; }
    const why = !h ? `not ready in ${waitSec} s` : h.software ? `software rendering (${h.gpu})` : `not working (${JSON.stringify(h).slice(0, 140)})`;
    problems.push(`pod ${attempt}: ${why}`); log(`render pod ${pod.id}: ${why}: a new pod`);
    failedUsd += Number(await terminate(pod, log)) || 0;
  }
  throw Object.assign(new Error(`no working GPU pod: ${problems.join("; ")}`), { code: "RENDER_FAILED", podTries: problems, failedUsd: +failedUsd.toFixed(5) });
}

export async function terminate(pod, log = console.log) {
  if (!pod?.id || pod.gone) return pod?.costUsd ?? 0;
  const { E } = await lib();
  await gql(E, `mutation($input: PodTerminateInput!) { podTerminate(input: $input) }`, { input: { podId: pod.id } }).catch(() => {});
  pod.gone = true; pod.wallS = (Date.now() - pod.createdAt) / 1000; pod.costUsd = +((pod.wallS / 3600) * (pod.costPerHr ?? 0)).toFixed(4);
  log(`render pod ${pod.id} terminated after ${pod.wallS.toFixed(0)} s ($${pod.costUsd})`);
  await pod.box?.st.cleanup().catch(() => {});
  return pod.costUsd;
}

/** our pods (name prefix) older than maxMin and not in keep: terminated (a run that died between its steps) */
export async function sweep({ maxMin = 40, keep = [], log = console.log } = {}) {
  const { E } = await lib();
  const r = await gql(E, `query { myself { pods { id name runtime { uptimeInSeconds } } } }`);
  let n = 0;
  for (const p of r?.data?.myself?.pods ?? []) {
    const up = p.runtime?.uptimeInSeconds;
    if (String(p.name ?? "").startsWith(POD_PREFIX) && !keep.includes(p.id) && (up == null || up / 60 > maxMin)) { await terminate({ id: p.id, createdAt: Date.now(), costPerHr: 0 }, log); n++; }
  }
  return n;
}

// ---- jobs
/** the repo files a job loads: its assets, things, place payload, the parts its recipes and its place use */
function filesOfJob(job) {
  const out = new Set(), add = (u) => { if (u) out.add(String(u).replace(/^\//, "")); };
  for (const a of Object.values(job.assets ?? {})) { add(a.glb); add(a.meta); }
  for (const t of Object.values(job.things ?? {})) add(t.glb);
  const parts = (prims) => { for (const q of prims ?? []) if (q.t === "part" && q.id) add(`reference/blocky-worlds/threejs/parts/glb/${q.id}.glb`); };
  for (const r of Object.values(job.recipes ?? {})) parts(r?.prims);
  if (job.set?.payload) { add(job.set.payload); try { parts(JSON.parse(fs.readFileSync(path.join(ROOT, job.set.payload.replace(/^\//, "")), "utf8")).prims); } catch { /* the pod reports a missing file */ } }
  return [...out];
}
/** the files the pod does not have yet, as tar.gz parts of <= 40 MB in storage -> their signed URLs */
async function filesFor(pod, k, rels, { always = [] } = {}) {
  const want = [...new Set(rels)].filter((p) => fs.existsSync(path.join(ROOT, p)) && (always.includes(p) || !pod.box.sent.has(p)));
  const groups = []; let cur = [], size = 0;
  for (const p of want) { const n = fs.statSync(path.join(ROOT, p)).size; if (cur.length && size + n > PART_MAX * 0.9) { groups.push(cur); cur = []; size = 0; } cur.push(p); size += n; }
  if (cur.length) groups.push(cur);
  const urls = [], T = fs.mkdtempSync(path.join(os.tmpdir(), "zyvo-3js-send-"));
  try {
    for (const [i, g] of groups.entries()) {
      const lst = path.join(T, `l${i}.txt`), tgz = path.join(T, `f${i}.tgz`); fs.writeFileSync(lst, g.join("\n"));
      tar(["czf", tgz, "-C", ROOT, "-T", lst]);
      await pod.box.st.put(`in_${k}_${i}.tgz`, fs.readFileSync(tgz), "application/gzip");
      urls.push(await pod.box.st.signGet(`in_${k}_${i}.tgz`, 6 * 3600));
    }
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
  for (const p of want) pod.box.sent.add(p);
  savePod(pod);
  return urls;
}
/** a job into the pod's next slot (its files sent first); -> the slot number. The pod runs its jobs in slot order. */
async function submitJob(pod, job, rels, { always = [] } = {}) {
  if (pod.box.next >= SLOTS) throw new Error("the pod has no free job slot");
  const k = pod.box.next++; savePod(pod);
  const files = await filesFor(pod, k, rels, { always });
  await pod.box.st.put(`job_${k}.json`, Buffer.from(JSON.stringify({ ...job, files })), "application/json");
  return k;
}
/** the pod's answer for slot k (every log line is kept, so several waits can share the log) */
async function waitJob(pod, k, kind, { onProgress = null, limitSec = 900 } = {}) {
  const t0 = Date.now();
  for (;;) {
    await sleep(2500);
    await readLog(pod);
    for (const l of pod.box.lines) {
      const p = l.match(new RegExp(`PROGRESS ${k} (\\d+)/(\\d+)`)); if (p) onProgress?.(Number(p[1]), Number(p[2]));
      const d = l.match(new RegExp(`DONE ${k} (\\d+)`)); if (d) return { k, parts: Number(d[1]), seconds: (Date.now() - t0) / 1000 };
      const f = l.match(new RegExp(`FAILED ${k} (.*)$`)); if (f) throw new Error(`pod job ${kind}: ${f[1]}`);
    }
    if ((Date.now() - t0) / 1000 > limitSec) throw new Error(`pod job ${kind}: over ${limitSec} s`);
  }
}
async function runJob(pod, job, rels, { onProgress = null, limitSec = 900, always = [] } = {}) {
  const k = await submitJob(pod, job, rels, { always });
  return waitJob(pod, k, job.kind, { onProgress, limitSec });
}
/** files the pod will need, sent while the planner works (the cast: 67 MB): queued now, never waited for here (the pod
 * runs its jobs in order, so every later job finds them); -> the slot's promise (errors only logged) */
export async function preload(pod, rels, log = () => {}) {
  const t0 = Date.now(), k = await submitJob(pod, { kind: "files" }, rels);
  const done = waitJob(pod, k, "files", { limitSec: 900 }).then((r) => { log(`render pod: ${rels.length} files preloaded in ${((Date.now() - t0) / 1000).toFixed(0)} s`); return r; }).catch((e) => log(`render pod: preload skipped (${e.message})`));
  return { k, done };   // (an object, not a promise: the caller goes on once the files are up)
}
async function results(pod, k, parts) {
  const bufs = [];
  for (let i = 0; i < parts; i++) { const b = await pod.box.st.get(`res_${k}_${i}.bin`); if (!b) throw new Error(`result part ${i} of job ${k} missing`); bufs.push(b); }
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "zyvo-3js-get-")), tgz = path.join(T, "r.tgz");
  try { fs.writeFileSync(tgz, Buffer.concat(bufs)); tar(["xzf", tgz, "-C", ROOT]); } finally { fs.rmSync(T, { recursive: true, force: true }); }
}

/** the stills of these job folders (each: job.json + gate.json) through the framing gate, on the pod */
export async function stills(pod, dirs, { onProgress = null, onDir = null } = {}) {
  // (owner 2026-11-27, the live feed) ONE pod job per group, all queued at once: each group's stills come back (and are
  // handed to onDir) the moment that group is done, not at the end of the round
  if (dirs.length > 1 || onDir) {
    const ks = [];
    for (const d of dirs) {
      const j = rel(path.join(d, "job.json")), g = rel(path.join(d, "gate.json")), job = JSON.parse(fs.readFileSync(path.join(d, "job.json"), "utf8"));
      const always = [j, g, ...(job.set?.payload && /\/orders\//.test(job.set.payload) ? [job.set.payload.replace(/^\//, "")] : [])];
      ks.push([d, await submitJob(pod, { kind: "stills", dirs: [rel(d)] }, [j, g, ...filesOfJob(job)], { always })]);
    }
    let done = 0;
    for (const [d, k] of ks) {
      const r = await waitJob(pod, k, "stills", {});
      await results(pod, r.k, r.parts);
      const f = path.join(d, "gate_out.json"); if (fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(JSON.parse(fs.readFileSync(f, "utf8")).map((x, i) => ({ ...x, png: path.join(d, `still_${i + 1}.png`) }))));
      done++; onProgress?.(done, ks.length); await onDir?.(d);
    }
    return { groups: ks.length };
  }
  const rels = [], always = [];
  for (const d of dirs) { const j = rel(path.join(d, "job.json")), g = rel(path.join(d, "gate.json")); rels.push(j, g); always.push(j, g); rels.push(...filesOfJob(JSON.parse(fs.readFileSync(path.join(d, "job.json"), "utf8")))); }
  // a re-planned place copy changes between rounds: always sent again
  for (const d of dirs) { const p = JSON.parse(fs.readFileSync(path.join(d, "job.json"), "utf8")).set?.payload; if (p && /\/orders\//.test(p)) always.push(p.replace(/^\//, "")); }
  const r = await runJob(pod, { kind: "stills", dirs: dirs.map(rel) }, rels, { onProgress, always });
  await results(pod, r.k, r.parts);
  // the pod's paths -> this machine's (the AI look reads the PNGs here)
  for (const d of dirs) { const f = path.join(d, "gate_out.json"); if (fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(JSON.parse(fs.readFileSync(f, "utf8")).map((x, i) => ({ ...x, png: path.join(d, `still_${i + 1}.png`) })))); }
  return r;
}

/** the final: the segment jobs (final/segNN/job.json) + the audio mix -> <out>/video.mp4, on the pod */
export async function final(pod, { segDirs, audio, out }, { onProgress = null } = {}) {
  const rels = [rel(audio)], always = [rel(audio)];
  for (const d of segDirs) { const j = rel(path.join(d, "job.json")); rels.push(j); always.push(j); rels.push(...filesOfJob(JSON.parse(fs.readFileSync(path.join(d, "job.json"), "utf8")))); }
  for (const d of segDirs) { const p = JSON.parse(fs.readFileSync(path.join(d, "job.json"), "utf8")).set?.payload; if (p && /\/orders\//.test(p)) always.push(p.replace(/^\//, "")); }
  const r = await runJob(pod, { kind: "final", segs: segDirs.map(rel), audio: rel(audio), out: rel(out) }, rels, { onProgress, limitSec: 1500, always });
  await results(pod, r.k, r.parts);
  if (!fs.existsSync(path.join(out, "video.mp4"))) throw new Error("the pod's video did not arrive");
  return r;
}

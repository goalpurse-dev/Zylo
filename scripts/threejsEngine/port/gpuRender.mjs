// F. THE PRODUCTION RENDER TEST on a RunPod GPU (owner 2026-11-26). One on-demand GPU pod from a PINNED public image
// (Playwright v1.63.0 = Chromium build pinned by Playwright; Node from the image; three.js from our package-lock; the
// caption font from the repo) renders a REAL finished order (its final segments + its audio) TWICE, checks that
// Chromium used the GPU (the WebGL renderer string must name the NVIDIA GPU, never SwiftShader), and compares the two
// renders frame by frame (ffmpeg framemd5). The pod writes its progress log every 20 s (the last test failed blind)
// and is ALWAYS terminated (hard cap 25 min). Nothing of ours is deployed; no endpoint or template is touched.
//   node scripts/threejsEngine/port/gpuRender.mjs --order <orders/v3_x dir> [--yes] [--gpu "NVIDIA RTX A4000"]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..", "..", "..");
const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const ORDER = path.resolve(arg("order"));
const { storage, loadEnv } = await import(pathToFileURL(path.join(ROOT, "scripts", "blockyWorlds", "engine", "runpod", "client.mjs")).href);
const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "gpu_render", path.basename(ORDER));
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const T = path.join(OUT, "_bundle"); fs.mkdirSync(T, { recursive: true });
const say = (m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m}`; console.log(l); fs.appendFileSync(path.join(OUT, "run.log"), l + "\n"); };
export const PINS = { image: "mcr.microsoft.com/playwright:v1.63.0-noble", playwright: "1.63.0", three: JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/threejsEngine/node_modules/three/package.json"), "utf8")).version, font: "ArchivoBlack-Regular.ttf (repo: scripts/threejsEngine/page/fonts)" };
const GPUS = arg("gpu") ? [arg("gpu")] : ["NVIDIA RTX A4000", "NVIDIA RTX A4500", "NVIDIA RTX 4000 Ada Generation", "NVIDIA RTX A5000", "NVIDIA GeForce RTX 3090"];
const CAP_MIN = 25, PASSES = Number(arg("passes", 2)) === 1 ? ["A"] : ["A", "B"], DELIVER = arg("deliver");
// ---- the bundle: the engine + the order's final segment jobs + every file they load (the repo layout kept)
const copy = (rel) => { const s = path.join(ROOT, rel), d = path.join(T, rel); if (!fs.existsSync(s)) return; fs.mkdirSync(path.dirname(d), { recursive: true }); fs.cpSync(s, d, { recursive: true }); };
for (const r of ["scripts/threejsEngine/page", "scripts/threejsEngine/render", "scripts/threejsEngine/package.json", "scripts/threejsEngine/node_modules/three/package.json", "scripts/threejsEngine/node_modules/three/build", "scripts/threejsEngine/node_modules/three/examples/jsm", "scripts/threejsEngine/node_modules/playwright", "scripts/threejsEngine/node_modules/playwright-core"]) copy(r);
const segDir = path.join(ORDER, "final"), segs = fs.readdirSync(segDir).filter((d) => d.startsWith("seg")).sort();
const need = new Set();
for (const s of segs) {
  const job = JSON.parse(fs.readFileSync(path.join(segDir, s, "job.json"), "utf8"));
  for (const a of Object.values(job.assets ?? {})) { need.add(a.glb); need.add(a.meta); }
  for (const t of Object.values(job.things ?? {})) need.add(t.glb);
  if (job.set?.payload) need.add(job.set.payload);
  const rel = path.relative(ROOT, path.join(segDir, s, "job.json")).split(path.sep).join("/");
  copy(rel);
}
for (const u of need) copy(u.replace(/^\//, ""));
const audioRel = path.relative(ROOT, path.join(ORDER, "voice", "audio_mix.wav")).split(path.sep).join("/"); copy(audioRel);
const segRels = segs.map((s) => path.relative(ROOT, path.join(segDir, s)).split(path.sep).join("/"));
fs.writeFileSync(path.join(T, "run.sh"), `#!/bin/bash
cd /w; mkdir -p out
log() { echo "[$(date +%H:%M:%S)] $*" >> out/progress.log; }
( while true; do node -e 'fetch(process.env.PUT_LOG,{method:"PUT",body:require("fs").readFileSync("out/progress.log")}).catch(()=>{})' 2>/dev/null; sleep 20; done ) &
log "boot"; nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader >> out/progress.log 2>&1 || log "no nvidia-smi"
(apt-get update -qq && apt-get install -y -qq --no-install-recommends ffmpeg) > out/apt.log 2>&1; log "ffmpeg $(ffmpeg -version 2>/dev/null | head -1 | cut -c1-40)"
mkdir -p /usr/share/glvnd/egl_vendor.d /etc/vulkan/icd.d
echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libEGL_nvidia.so.0"}}' > /usr/share/glvnd/egl_vendor.d/10_nvidia.json
echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libGLX_nvidia.so.0","api_version":"1.3"}}' > /etc/vulkan/icd.d/nvidia_icd.json
for P in ${PASSES.join(" ")}; do mkdir -p out/$P
  S=$(date +%s.%N); i=0
  for D in ${segRels.join(" ")}; do
    i=$((i+1)); node scripts/threejsEngine/render/run.mjs --job $D/job.json --out out/$P/seg$i --video --gpu auto > out/$P/seg$i.log 2>&1 || { mkdir -p out/$P; log "pass $P seg $i FAILED: $(tail -c 300 out/$P/seg$i.log)"; }
    [ $i -eq 1 ] && log "pass $P seg 1 renderer: $(grep -o '"renderer":"[^"]*"' out/$P/seg1.log | head -1)"
    ffmpeg -v error -y -i out/$P/seg$i/video.mp4 -map 0:v -f framemd5 out/$P/seg$i.md5 2>> out/progress.log || log "framemd5 seg $i failed"
  done
  E=$(date +%s.%N); echo "{\\"pass\\":\\"$P\\",\\"wallS\\":$(awk "BEGIN{print $E-$S}")}" >> out/walls.jsonl; log "pass $P done in $(awk "BEGIN{print $E-$S}") s"
  (cd out/$P && ls seg*/video.mp4 | sort -V | sed "s/^/file '/;s/$/'/") > out/$P/list.txt   # paths relative to the list's own folder
  ffmpeg -v error -y -f concat -safe 0 -i out/$P/list.txt -map 0:v -c copy out/$P/video_noaudio.mp4 2>> out/progress.log || log "concat $P failed"
  cat out/$P/seg*.md5 2>/dev/null | grep -v '^#' > out/$P/frames.md5
done
ffmpeg -v error -y -i out/A/video_noaudio.mp4 -i ${audioRel} -c:v copy -c:a aac -shortest out/video.mp4
[ -f out/B/frames.md5 ] && if cmp -s <(grep -v '^#' out/A/frames.md5) <(grep -v '^#' out/B/frames.md5); then log "IDENTICAL frames A = B"; else log "frames DIFFER: $(diff <(grep -v '^#' out/A/frames.md5) <(grep -v '^#' out/B/frames.md5) | grep -c '^<') lines"; fi || true
for f in out/A/seg*.md5; do g=out/B/$(basename $f); [ -f $g ] && { cmp -s <(grep -v '^#' $f) <(grep -v '^#' $g) && log "$(basename $f .md5): identical ($(grep -vc '^#' $f) frames)" || log "$(basename $f .md5): DIFFER"; }; done
tar czf results.tgz out/progress.log out/walls.jsonl out/video.mp4 out/A/frames.md5 out/B/frames.md5 out/A/*.md5 out/B/*.md5 out/A/*.log out/B/*.log out/A/seg1/timing.json out/B/seg1/timing.json 2>/dev/null
node -e 'const fs=require("fs");(async()=>{for(const [f,u] of [["results.tgz",process.env.PUT_RESULTS],["out/walls.jsonl",process.env.PUT_DONE]]){await fetch(u,{method:"PUT",headers:{"content-type":"application/octet-stream"},body:fs.readFileSync(f)})}})()'
log "uploaded"; node -e 'fetch(process.env.PUT_LOG,{method:"PUT",body:require("fs").readFileSync("out/progress.log")})'
sleep 600
`);
const tgz = path.join(OUT, "bundle.tgz");
execFileSync("tar", ["czf", tgz.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "/$1"), "-C", T.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "/$1"), "."]);
say(`bundle ${(fs.statSync(tgz).size / 1e6).toFixed(1)} MB: ${segs.length} segments of ${path.basename(ORDER)}; pins ${JSON.stringify(PINS)}`);
if (!has("yes")) { say("dry run: add --yes (paid, ~$0.05-0.15)"); process.exit(0); }
const env = loadEnv(), st = storage(env, `blocky-worlds-test/threejs-gpu-${Date.now().toString(36)}`);
await st.put("bundle.tgz", fs.readFileSync(tgz), "application/gzip");
const TGZ = await st.signGet("bundle.tgz", 7200), PUT_RESULTS = await st.signPut("results.tgz"), PUT_DONE = await st.signPut("done.json"), PUT_LOG = await st.signPut("progress.log");
const BOOT = `const fs=require("fs"),cp=require("child_process");fs.mkdirSync("/w",{recursive:true});fetch(process.env.TGZ).then(r=>r.arrayBuffer()).then(b=>{fs.writeFileSync("/w/w.tgz",Buffer.from(b));cp.execSync("tar xzf /w/w.tgz --no-same-owner -C /w");cp.execSync("bash /w/run.sh",{stdio:"inherit"})}).catch(e=>{fetch(process.env.PUT_LOG,{method:"PUT",body:"BOOT FAILED "+e.message})})`;
const gql = async (query, variables) => (await fetch(`https://api.runpod.io/graphql?api_key=${env.RUNPOD_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) })).json();
const report = { pins: PINS, order: path.basename(ORDER), segments: segs.length, startedAt: new Date().toISOString() };
let pod = null; const tCreate = Date.now();
try {
  for (const gpuTypeId of GPUS) {
    for (const cloudType of ["COMMUNITY", "SECURE"]) {
      const r = await gql(`mutation($input: PodFindAndDeployOnDemandInput) { podFindAndDeployOnDemand(input: $input) { id costPerHr machine { gpuDisplayName } } }`, {
        input: { cloudType, gpuCount: 1, volumeInGb: 0, containerDiskInGb: 30, minVcpuCount: 4, minMemoryInGb: 15, gpuTypeId, name: "zyvo-threejs-gpu-test", imageName: PINS.image,
          dockerArgs: "node -e eval(process.env.BOOT)", env: [{ key: "BOOT", value: BOOT }, { key: "TGZ", value: TGZ }, { key: "PUT_RESULTS", value: PUT_RESULTS }, { key: "PUT_DONE", value: PUT_DONE }, { key: "PUT_LOG", value: PUT_LOG }, { key: "NVIDIA_DRIVER_CAPABILITIES", value: "all" }] } });
      const p = r?.data?.podFindAndDeployOnDemand;
      if (p?.id) { pod = { ...p, gpuTypeId, cloudType }; break; }
      say(`${gpuTypeId} / ${cloudType}: ${JSON.stringify(r.errors ?? r).slice(0, 140)}`);
    }
    if (pod) break;
  }
  if (!pod) throw new Error("no GPU pod available");
  report.pod = pod;
  say(`pod ${pod.id}: ${pod.machine?.gpuDisplayName ?? pod.gpuTypeId} (${pod.cloudType}) at $${pod.costPerHr}/h`);
  let lastLog = "";
  for (;;) {
    await new Promise((s) => setTimeout(s, 20000));
    const min = (Date.now() - tCreate) / 60000;
    const lg = (await st.get("progress.log").catch(() => null))?.toString() ?? "";
    if (lg !== lastLog) { for (const l of lg.slice(lastLog.length).split("\n").filter(Boolean)) say(`pod: ${l}`); lastLog = lg; }
    if (/SwiftShader|swiftshader/.test(lg)) { say("SOFTWARE RENDERING (SwiftShader): stopping"); report.software = true; break; }
    if (/BOOT FAILED/.test(lg)) { say("boot failed: stopping"); break; }
    if (await st.get("done.json").catch(() => null)) { say(`results ready after ${min.toFixed(1)} min`); break; }
    if (min > CAP_MIN) { say(`over ${CAP_MIN} min: stopping`); report.timedOut = true; break; }
  }
  const res = await st.get("results.tgz").catch(() => null);
  if (res) { fs.writeFileSync(path.join(OUT, "results.tgz"), res); execFileSync("tar", ["xzf", "results.tgz"], { cwd: OUT }); }
  report.progress = lastLog;
} finally {
  if (pod) {
    const r = await gql(`mutation($input: PodTerminateInput!) { podTerminate(input: $input) }`, { input: { podId: pod.id } });
    report.podWallS = +((Date.now() - tCreate) / 1000).toFixed(1);
    report.podCostUsd = +((report.podWallS / 3600) * pod.costPerHr).toFixed(4);
    say(`pod ${pod.id} terminated (${JSON.stringify(r).slice(0, 60)}); ${report.podWallS} s at $${pod.costPerHr}/h = $${report.podCostUsd}`);
  }
  await st.cleanup().catch(() => {});
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
  // the switch: the finished mp4 + the pod's cost handed to the worker step
  if (DELIVER && fs.existsSync(path.join(OUT, "out", "video.mp4"))) { fs.copyFileSync(path.join(OUT, "out", "video.mp4"), DELIVER); fs.writeFileSync(path.join(path.dirname(DELIVER), "gpu_final.json"), JSON.stringify({ podCostUsd: report.podCostUsd, podWallS: report.podWallS, gpu: report.pod?.machine?.gpuDisplayName })); }
}

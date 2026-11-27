// STEP 7 (owner 2026-11-25): THE RUNPOD GPU TEST of the Three.js engine. One on-demand GPU pod (public Playwright image:
// Chrome + Node; nothing of ours deployed, no endpoint or template touched) renders clip15_v2 and a real 60 s job (the
// same story looped), uploads the results to the private test folder, and is ALWAYS terminated (hard cap 25 min).
//   node scripts/threejsEngine/runpod/podTest.mjs [--yes] [--gpu "NVIDIA RTX A4000"]
// Writes reference/blocky-worlds/threejs/runpod/{report.json, clip15/, clip60/}.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const { storage, loadEnv } = await import(pathToFileURL(path.join(ROOT, "scripts", "blockyWorlds", "engine", "runpod", "client.mjs")).href);
const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "runpod");
const T = path.join(OUT, "_bundle");
fs.rmSync(T, { recursive: true, force: true });
fs.mkdirSync(T, { recursive: true });
const say = (m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m}`; console.log(l); fs.appendFileSync(path.join(OUT, "run.log"), l + "\n"); };
const IMAGE = "mcr.microsoft.com/playwright:v1.63.0-noble";
const GPUS = arg("gpu") ? [arg("gpu")] : ["NVIDIA RTX A4000", "NVIDIA RTX A4500", "NVIDIA RTX 4000 Ada Generation", "NVIDIA RTX A5000", "NVIDIA GeForce RTX 3090"];
const CAP_MIN = 25;

// ---- the bundle (the repo layout kept: the page's import map and the runner's paths stay true)
const copy = (rel) => { const s = path.join(ROOT, rel), d = path.join(T, rel); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.cpSync(s, d, { recursive: true }); };
for (const r of ["scripts/threejsEngine/page", "scripts/threejsEngine/render", "scripts/threejsEngine/package.json", "scripts/threejsEngine/node_modules/three/package.json", "scripts/threejsEngine/node_modules/three/build",
  "scripts/threejsEngine/node_modules/three/examples/jsm", "scripts/threejsEngine/node_modules/playwright", "scripts/threejsEngine/node_modules/playwright-core",
  "reference/blocky-worlds/threejs/cast/me.glb", "reference/blocky-worlds/threejs/cast/me.json", "reference/blocky-worlds/threejs/clip15_v2/job.json", "reference/blocky-worlds/threejs/clip15_v2/audio_mix.wav"]) copy(r);
// the 60 s job: the same story looped (job.loop), the audio looped to 60 s
const C15 = "reference/blocky-worlds/threejs/clip15_v2", C60 = "reference/blocky-worlds/threejs/clip60";
const j = JSON.parse(fs.readFileSync(path.join(ROOT, C15, "job.json"), "utf8"));
fs.mkdirSync(path.join(T, C60), { recursive: true });
fs.writeFileSync(path.join(T, C60, "job.json"), JSON.stringify({ ...j, loop: j.duration, duration: 60 }));
execFileSync("ffmpeg", ["-v", "error", "-y", "-stream_loop", "5", "-i", path.join(ROOT, C15, "audio_mix.wav"), "-t", "60", path.join(T, C60, "audio60.wav")]);
fs.writeFileSync(path.join(T, "run.sh"), `#!/bin/bash
cd /w
mkdir -p out
T0=$(date +%s.%N)
nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader > out/gpu.txt 2>&1 || echo "no nvidia-smi" > out/gpu.txt
(apt-get update -qq && apt-get install -y -qq --no-install-recommends ffmpeg) > out/apt.log 2>&1
mkdir -p /usr/share/glvnd/egl_vendor.d /etc/vulkan/icd.d
echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libEGL_nvidia.so.0"}}' > /usr/share/glvnd/egl_vendor.d/10_nvidia.json
echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libGLX_nvidia.so.0","api_version":"1.3"}}' > /etc/vulkan/icd.d/nvidia_icd.json
T1=$(date +%s.%N)
for J in clip15_v2:audio_mix.wav:clip15 clip60:audio60.wav:clip60; do
  IFS=: read D A O <<< "$J"
  S=$(date +%s.%N)
  PW_CHANNEL=chromium node scripts/threejsEngine/render/run.mjs --job reference/blocky-worlds/threejs/$D/job.json --out out/$O --video --audio reference/blocky-worlds/threejs/$D/$A --gpu auto > out/$O.log 2>&1 || PW_CHANNEL= node scripts/threejsEngine/render/run.mjs --job reference/blocky-worlds/threejs/$D/job.json --out out/$O --video --audio reference/blocky-worlds/threejs/$D/$A --gpu auto >> out/$O.log 2>&1
  E=$(date +%s.%N)
  echo "{\\"job\\":\\"$O\\",\\"wallS\\":$(awk "BEGIN{print $E-$S}")}" >> out/walls.jsonl
done
T2=$(date +%s.%N)
echo "{\\"setupS\\":$(awk "BEGIN{print $T1-$T0}"),\\"rendersS\\":$(awk "BEGIN{print $T2-$T1}")}" > out/times.json
tar czf results.tgz out
node -e 'const fs=require("fs");(async()=>{for(const [f,u] of [["results.tgz",process.env.PUT_RESULTS],["out/times.json",process.env.PUT_DONE]]){const r=await fetch(u,{method:"PUT",headers:{"content-type":"application/octet-stream","x-upsert":"true"},body:fs.readFileSync(f)});console.log(f,r.status)}})()'
sleep 900
`);
const tgz = path.join(OUT, "bundle.tgz");
execFileSync("tar", ["czf", tgz.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "/$1"), "-C", T.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "/$1"), "."], { shell: false });
say(`bundle ${(fs.statSync(tgz).size / 1e6).toFixed(1)} MB; image ${IMAGE}; GPUs ${GPUS.join(" / ")}; cap ${CAP_MIN} min`);
if (!has("yes")) { say("dry run: add --yes to start the pod (paid, ~$0.05-0.15)"); process.exit(0); }

// ---- storage + the pod
const env = loadEnv(), st = storage(env, `blocky-worlds-test/threejs-pod-${Date.now().toString(36)}`);
await st.put("bundle.tgz", fs.readFileSync(tgz), "application/gzip");
const TGZ = await st.signGet("bundle.tgz", 7200), PUT_RESULTS = await st.signPut("results.tgz"), PUT_DONE = await st.signPut("done.json");
const BOOT = `const fs=require("fs"),cp=require("child_process");fs.mkdirSync("/w",{recursive:true});fetch(process.env.TGZ).then(r=>r.arrayBuffer()).then(b=>{fs.writeFileSync("/w/w.tgz",Buffer.from(b));cp.execSync("tar xzf /w/w.tgz -C /w && bash /w/run.sh",{stdio:"inherit"})}).catch(e=>{console.error(e);setTimeout(()=>{},900000)})`;
const gql = async (query, variables) => {
  const r = await fetch(`https://api.runpod.io/graphql?api_key=${env.RUNPOD_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) });
  return r.json();
};
const report = { image: IMAGE, startedAt: new Date().toISOString() };
let pod = null;
const tCreate = Date.now();
try {
  for (const gpuTypeId of GPUS) {
    for (const cloudType of ["COMMUNITY", "SECURE"]) {
      const r = await gql(`mutation($input: PodFindAndDeployOnDemandInput) { podFindAndDeployOnDemand(input: $input) { id costPerHr machine { gpuDisplayName } } }`, {
        input: { cloudType, gpuCount: 1, volumeInGb: 0, containerDiskInGb: 30, minVcpuCount: 4, minMemoryInGb: 15, gpuTypeId, name: "zyvo-threejs-test", imageName: IMAGE,
          dockerArgs: "node -e eval(process.env.BOOT)", env: [{ key: "BOOT", value: BOOT }, { key: "TGZ", value: TGZ }, { key: "PUT_RESULTS", value: PUT_RESULTS }, { key: "PUT_DONE", value: PUT_DONE }, { key: "NVIDIA_DRIVER_CAPABILITIES", value: "all" }] },
      });
      const p = r?.data?.podFindAndDeployOnDemand;
      if (p?.id) { pod = { ...p, gpuTypeId, cloudType }; break; }
      say(`${gpuTypeId} / ${cloudType}: ${JSON.stringify(r.errors ?? r).slice(0, 160)}`);
    }
    if (pod) break;
  }
  if (!pod) throw new Error("no GPU pod available");
  report.pod = pod;
  say(`pod ${pod.id}: ${pod.machine?.gpuDisplayName ?? pod.gpuTypeId} (${pod.cloudType}) at $${pod.costPerHr}/h`);
  // wait for the results (poll the small done file), hard cap
  for (;;) {
    await new Promise((s) => setTimeout(s, 15000));
    const done = await st.get("done.json").catch(() => null);
    const min = (Date.now() - tCreate) / 60000;
    if (done) { report.podTimes = JSON.parse(done.toString()); say(`results ready after ${min.toFixed(1)} min`); break; }
    if (min > CAP_MIN) { say(`over ${CAP_MIN} min: stopping`); report.timedOut = true; break; }
    if (Math.round(min * 4) % 8 === 0) say(`waiting (${min.toFixed(1)} min)`);
  }
  const res = await st.get("results.tgz");
  if (res) {
    fs.writeFileSync(path.join(OUT, "results.tgz"), res);
    execFileSync("tar", ["xzf", "results.tgz"], { cwd: OUT });
  }
} finally {
  if (pod) {
    const r = await gql(`mutation($input: PodTerminateInput!) { podTerminate(input: $input) }`, { input: { podId: pod.id } });
    report.terminatedAt = new Date().toISOString();
    report.podWallS = +((Date.now() - tCreate) / 1000).toFixed(1);
    report.podCostUsd = +((report.podWallS / 3600) * pod.costPerHr).toFixed(4);
    say(`pod ${pod.id} terminated (${JSON.stringify(r).slice(0, 80)}); ${report.podWallS} s at $${pod.costPerHr}/h = $${report.podCostUsd}`);
  }
  await st.cleanup().catch(() => {});
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
}

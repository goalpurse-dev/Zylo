// Reattach to a pod test whose runner was stopped: find its storage folder (blocky-worlds-test/threejs-pod-*), wait for
// the results (cap: --cap minutes from the pod's start), download them, ALWAYS terminate the pod, clean the folder.
//   node scripts/threejsEngine/runpod/reattach.mjs --pod <id> --started <ISO time> --rate <$/h> [--cap 25]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const argv = process.argv.slice(2), arg = (k, d = null) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const { storage, loadEnv } = await import(pathToFileURL(path.join(ROOT, "scripts", "blockyWorlds", "engine", "runpod", "client.mjs")).href);
const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "runpod");
const say = (m) => { const l = `[${new Date().toISOString().slice(11, 19)}] ${m}`; console.log(l); fs.appendFileSync(path.join(OUT, "run.log"), l + "\n"); };
const env = loadEnv(), POD = arg("pod"), START = new Date(arg("started")).getTime(), RATE = Number(arg("rate")), CAP = Number(arg("cap", 25));
const gql = async (query, variables) => (await fetch(`https://api.runpod.io/graphql?api_key=${env.RUNPOD_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) })).json();
// the folder: list blocky-worlds-test/ and keep the newest threejs-pod-*
const list = await (await fetch(`${env.SUPABASE_URL}/storage/v1/object/list/generated`, { method: "POST", headers: { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ prefix: "blocky-worlds-test/", limit: 1000 }) })).json();
const dirs = (Array.isArray(list) ? list : []).map((f) => f.name).filter((n) => n.startsWith("threejs-pod-")).sort();
const report = { pod: POD, ratePerH: RATE, startedAt: new Date(START).toISOString(), folders: dirs };
const st = dirs.length ? storage(env, `blocky-worlds-test/${dirs.at(-1)}`) : null;
try {
  if (!st) throw new Error("no threejs-pod-* folder found");
  say(`reattached: pod ${POD}, folder ${dirs.at(-1)}`);
  const ps = await gql(`query($input: PodFilter) { pod(input: $input) { id desiredStatus runtime { uptimeInSeconds } } }`, { input: { podId: POD } });
  say(`pod status: ${JSON.stringify(ps?.data?.pod ?? ps.errors).slice(0, 200)}`);
  for (;;) {
    const done = await st.get("done.json").catch(() => null);
    const min = (Date.now() - START) / 60000;
    if (done) { report.podTimes = JSON.parse(done.toString()); say(`results ready, ${min.toFixed(1)} min after the pod started`); break; }
    if (min > CAP) { say(`over ${CAP} min: stopping`); report.timedOut = true; break; }
    say(`waiting (${min.toFixed(1)} min)`);
    await new Promise((s) => setTimeout(s, 20000));
  }
  const res = await st.get("results.tgz");
  if (res) { fs.writeFileSync(path.join(OUT, "results.tgz"), res); execFileSync("tar", ["xzf", "results.tgz"], { cwd: OUT }); say(`results: ${(res.length / 1e6).toFixed(1)} MB`); }
} catch (e) {
  say(`problem: ${String(e.message ?? e).slice(0, 200)}`);
} finally {
  const r = await gql(`mutation($input: PodTerminateInput!) { podTerminate(input: $input) }`, { input: { podId: POD } });
  report.terminatedAt = new Date().toISOString();
  report.podWallS = +((Date.now() - START) / 1000).toFixed(1);
  report.podCostUsd = +((report.podWallS / 3600) * RATE).toFixed(4);
  say(`pod ${POD} terminated (${JSON.stringify(r).slice(0, 80)}); ${report.podWallS} s at $${RATE}/h = $${report.podCostUsd}`);
  if (st) await st.cleanup().catch(() => {});
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
}

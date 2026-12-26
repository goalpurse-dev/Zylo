// Puts the Gemini voices live on a worker, from the last commit (other chats edit the working folder).
//   node scripts/voice/deploy.mjs town|cutaway [--dry]
// town:    the In This Town worker (zyvo-blocky-studio): keys staged, image built, a wait until no video is being made
//          (at most 20 minutes, else it stops and the live worker is untouched), then the swap.
// cutaway: a thin layer on the image that is live today: only the voice files change, nothing else unreleased ships.
// The way back is printed first. Keys go from .env.local to Fly / RunPod directly and are never printed.
// --dry stages and checks the files: no key is sent, nothing is built or deployed.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { waitUntilQuiet } from "../creator-hub/quiet.mjs";

const what = process.argv[2], dry = process.argv.includes("--dry");
if (!["town", "cutaway"].includes(what)) { console.error("usage: node scripts/voice/deploy.mjs town|cutaway [--dry]"); process.exit(1); }
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const fly = join(homedir(), ".fly/bin/fly.exe");
const work = mkdtempSync(join(tmpdir(), "zyvo-voice-deploy-"));
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
process.loadEnvFile(join(root, ".env.local"));
const need = (...names) => { const miss = names.filter((n) => !process.env[n]); if (miss.length) throw new Error(`missing in .env.local: ${miss.join(", ")}`); };

/** the videos the In This Town workers are making now (a paused review holds no worker) */
async function making() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const since = encodeURIComponent(new Date(Date.now() - 5 * 60_000).toISOString());
  const r = await fetch(`${url}/rest/v1/blocky_worlds_runs?select=id&engine=eq.studio&status=not.in.(done,failed)&worker_id=not.is.null&heartbeat_at=gte.${since}`, { headers: { apikey: key, authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`could not check for videos being made (${r.status})`);
  return r.json();
}

async function town(commit) {
  need("GEMINI_API_KEY", "OPENAI_API_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  const app = "zyvo-blocky-studio", ctx = join(work, "ctx"), data = process.env.THREEJS_DATA_DIR ?? resolve(root, "../Zylo-snapshot/reference/blocky-worlds/threejs");
  execFileSync(process.execPath, [join(root, "scripts/blockyWorlds/studioWorker/buildContext.mjs"), "--ref", "HEAD", "--out", ctx], { cwd: root, stdio: "inherit", env: { ...process.env, THREEJS_DATA_DIR: data } });
  if (!existsSync(join(ctx, "Dockerfile"))) throw new Error("the worker's files are not complete (see above)");
  if (!existsSync(join(ctx, "app/scripts/blockyWorlds/studio/narrate.mjs"))) throw new Error("the last commit does not have the voice fix");
  if (dry) return console.log("Dry run: staged and checked, nothing sent, built or deployed.");
  const image = JSON.parse(execFileSync(fly, ["releases", "--app", app, "--image", "--json"], { encoding: "utf8" })).find((r) => /complete|succeeded/i.test(r.Status ?? ""))?.ImageRef;
  if (!image) throw new Error("today's image was not found, so there would be no way back");
  console.log(`\nUNDO, keep these lines:\n  only the voice:  & "$HOME\\.fly\\bin\\fly.exe" secrets set GEMINI_TTS_ACCESS=owner --app ${app}\n  the whole worker: & "$HOME\\.fly\\bin\\fly.exe" deploy --app ${app} --image ${image} --yes --config "${join(root, "scripts/blockyWorlds/studioWorker/fly.toml")}"\n`);
  const label = `voice-${commit}-${Date.now()}`;
  execFileSync(fly, ["deploy", "--app", app, "--build-only", "--push", "--image-label", label, "--remote-only"], { cwd: ctx, stdio: "inherit" });
  if (!(await waitUntilQuiet(making))) throw new Error("videos were still being made after 20 minutes. The live worker is untouched. Run the same command again later");
  // staged: they start to count with the deploy below (setting them live would restart the workers one more time)
  const line = (k, v) => `${k}=${v}\n`;
  execFileSync(fly, ["secrets", "import", "--stage", "--app", app], { input: line("GEMINI_API_KEY", process.env.GEMINI_API_KEY) + line("OPENAI_API_KEY", process.env.OPENAI_API_KEY) + line("GEMINI_TTS_ACCESS", "all"), stdio: ["pipe", "inherit", "inherit"] });
  execFileSync(fly, ["deploy", "--app", app, "--image", `registry.fly.io/${app}:${label}`, "--yes"], { cwd: ctx, stdio: "inherit" });
  console.log("Deployed: In This Town speaks with Gemini for everyone, ElevenLabs is the backup.");
}

/** the live image's own videoJob.mjs + the one line that hands the job's voice to m2/voice.mjs */
export function withVoiceLine(source) {
  const anchor = /^(export async function runJob\b[^\n]*\{|[^\n]*const version = job\.endCard === false[^\n]*)$/m;
  const m = source.match(/^[^\n]*const version = job\.endCard === false[^\n]*$/m) ?? source.match(anchor);
  if (!m) throw new Error("the live image's videoJob.mjs is not the one expected");
  return source.replace(m[0], () => `  if (job.voice?.provider === "gemini") process.env.CUTAWAY_VOICE = JSON.stringify(job.voice); else delete process.env.CUTAWAY_VOICE;\n${m[0]}`);
}

async function cutaway(commit) {
  need("GEMINI_API_KEY", "ELEVENLABS_KEY", "ANTHROPIC_API_KEY", "RUNPOD_API_KEY", "FLY_CUTAWAY_STAGING_TOKEN");
  // the image live today and the commit it was built from (HANDOFF_CUTAWAY.md, checked on RunPod 2026-12-26)
  const app = "zyvo-cutaway-render-staging", liveCommit = "0a01f604", live = `registry.fly.io/${app}@sha256:564f720a5c6405935bba40b402d0cff8577d6760733b3cd9d82f6777e5a86444`;
  const ctx = join(work, "ctx"), P = "scripts/cutaway/proto3d", put = (f, text) => { const p = join(ctx, "wt", f); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text.replace(/\r\n/g, "\n")); };
  put(`${P}/m2/voice.mjs`, git("show", `HEAD:${P}/m2/voice.mjs`));
  put(`${P}/m3/videoJob.mjs`, withVoiceLine(git("show", `${liveCommit}:${P}/m3/videoJob.mjs`)));
  for (const f of ["provider.js", "voiceConfig.js"]) put(`supabase/functions/_shared/voice/${f}`, git("show", `HEAD:supabase/functions/_shared/voice/${f}`));
  for (const f of [`${P}/m2/voice.mjs`, `${P}/m3/videoJob.mjs`]) execFileSync(process.execPath, ["--check", join(ctx, "wt", f)]);
  // the import runs in the build: a missing file fails the build, never a customer's video
  writeFileSync(join(ctx, "Dockerfile"), `FROM ${live}\nCOPY wt /app/wt\nRUN cd /app/wt/${P} && node --input-type=module -e "await import('/app/wt/${P}/m2/voice.mjs')"\n`);
  cpSync(join(root, P, "m3/fly.staging.toml"), join(ctx, "fly.toml"));
  if (dry) return console.log("Dry run: staged and checked, nothing sent, built or deployed.");
  console.log(`\nUNDO, keep this line:\n  node ${P}/m3/runpodSetup.mjs --prod --env-keys --image ${live}\n`);
  const label = `voice-${commit}-${Date.now()}`;
  execFileSync(fly, ["deploy", "--app", app, "--build-only", "--push", "--image-label", label, "--remote-only"], { cwd: ctx, stdio: "inherit" });
  const r = await fetch(`https://registry.fly.io/v2/${app}/manifests/${label}`, { method: "HEAD", headers: { Authorization: `Basic ${Buffer.from(`x:${process.env.FLY_CUTAWAY_STAGING_TOKEN}`).toString("base64")}`, Accept: "application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json" } });
  const digest = r.headers.get("docker-content-digest");
  if (!r.ok || !/^sha256:[0-9a-f]{64}$/.test(digest ?? "")) throw new Error(`the new image's address was not found (${r.status})`);
  execFileSync(process.execPath, [join(root, P, "m3/runpodSetup.mjs"), "--prod", "--env-keys", "--image", `registry.fly.io/${app}@${digest}`], { cwd: join(root, P), stdio: "inherit" });
  console.log("Deployed: the Cutaway worker can speak with Gemini. It does so once the Supabase switch is on.");
}

try {
  const commit = git("rev-parse", "--short", "HEAD").trim();
  console.log(`Commit ${commit}`);
  await (what === "town" ? town(commit) : cutaway(commit));
} catch (e) {
  console.error(`\nSTOPPED, nothing was deployed unless a deploy error is shown above: ${e.message}`);
  process.exitCode = 1;
} finally { rmSync(work, { recursive: true, force: true }); }

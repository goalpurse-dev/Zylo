// Deploys one of the three workers that make the creator hub's previews, from the last commit (never from the working
// folder, which other chats edit).   node scripts/creator-hub/deploy-worker.mjs scary|nightmare|clipping [--dry]
// Order: the undo command, the build (the live worker keeps working), a wait until no video is being made on it (at most
// 20 minutes, else it stops and the live worker is untouched), then the swap to the new image.
// --dry does the undo line, the staging and one look at the videos; it builds nothing and deploys nothing.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beingMade, waitUntilQuiet } from "./quiet.mjs";

const APPS = { scary: ["horror-template", "zyvo-scary-stories"], nightmare: ["nightmare-wheel", "zyvo-nightmare-wheel"], clipping: ["clipping", "zyvo-clipping"] };
const PATHS = ["scripts/horror-template", "scripts/nightmare-wheel", "scripts/clipping", "scripts/creator-hub", "supabase/functions/_shared", "render-worker/assets", "assets/nightmare-wheel", "public/clipping"];
const worker = process.argv[2], [folder, app] = APPS[worker] ?? [], dry = process.argv.includes("--dry");
if (!app) { console.error("usage: node scripts/creator-hub/deploy-worker.mjs scary|nightmare|clipping [--dry]"); process.exit(1); }
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const fly = join(homedir(), ".fly/bin/fly.exe"); // not .fly/pinned/flyctl.exe: Windows blocks that one
const work = mkdtempSync(join(tmpdir(), "zyvo-hub-deploy-")), copy = join(work, "copy"), stage = join(work, "stage");
try {
  if (existsSync(join(root, ".env.local"))) process.loadEnvFile(join(root, ".env.local"));
  const db = { url: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  if (!db.url || !db.key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are missing in .env.local, so videos being made can't be checked");
  const check = () => beingMade(worker, db);

  // 1. the way back, before anything else
  const releases = JSON.parse(execFileSync(fly, ["releases", "--app", app, "--image", "--json"], { encoding: "utf8" }));
  const image = releases.find((r) => /complete|succeeded/i.test(r.Status ?? ""))?.ImageRef;
  if (!image) throw new Error("today's image was not found, so there would be no way back");
  console.log(`UNDO, keep this line (it does not wait for videos being made):\n& "$HOME\\.fly\\bin\\fly.exe" deploy --app ${app} --image ${image} --ha=false --yes --config "${join(root, "scripts", folder, "worker", "fly.toml")}"\n`);
  const now = await check();
  console.log(now.length ? `Being made or in the queue right now: ${now.length}.` : "No video is being made right now.");

  // 2. the files of the last commit
  const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  console.log(`Copying commit ${commit} ...`);
  execFileSync("git", ["archive", "--format=tar", "-o", join(work, "copy.tar"), "HEAD", ...PATHS], { cwd: root });
  mkdirSync(copy);
  execFileSync("tar", ["-xf", "../copy.tar"], { cwd: copy });
  const models = process.env.ZYVO_KOKORO_DIR ?? resolve(root, "../Zylo-threejs/reference/blocky-worlds/threejs/tts");
  execFileSync(process.execPath, [join(copy, "scripts", folder, "worker/stage.mjs"), stage], { stdio: "inherit", env: { ...process.env, ZYVO_KOKORO_DIR: models } });

  if (dry) console.log("Dry run: staged and checked, nothing built, nothing deployed.");
  else {
    // 3. the build takes minutes: the live worker keeps making videos meanwhile
    const label = `hub-${commit}-${Date.now()}`;
    execFileSync(fly, ["deploy", "--app", app, "--build-only", "--push", "--image-label", label, "--remote-only", "--depot=false"], { cwd: stage, stdio: "inherit" });
    // 4. the swap, only when nothing is being made
    if (!(await waitUntilQuiet(check))) throw new Error("videos were still being made after 20 minutes. The live worker is untouched. Run the same command again later (quietest: 01:00-02:00)");
    console.log("No video is being made: swapping now.");
    execFileSync(fly, ["deploy", "--app", app, "--image", `registry.fly.io/${app}:${label}`, "--ha=false", "--yes"], { cwd: stage, stdio: "inherit" });
    const late = await check().catch(() => []);
    console.log(late.length ? `Deployed. ${late.length} video(s) came in during the swap: check that they finish (if not, their credits go back).` : "Deployed. No video came in during the swap.");
  }
} catch (e) {
  console.error(`\nSTOPPED, nothing was deployed unless a deploy error is shown above: ${e.message}`);
  process.exitCode = 1;
} finally { rmSync(work, { recursive: true, force: true }); }

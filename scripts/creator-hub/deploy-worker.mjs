// Deploys one of the three workers that make the creator hub's previews, from the last commit (never from the working
// folder, which other chats edit).   node scripts/creator-hub/deploy-worker.mjs scary|nightmare|clipping [--dry]
// It prints the undo command (today's image) before it deploys. --dry stages everything and deploys nothing.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const APPS = { scary: ["horror-template", "zyvo-scary-stories"], nightmare: ["nightmare-wheel", "zyvo-nightmare-wheel"], clipping: ["clipping", "zyvo-clipping"] };
const PATHS = ["scripts/horror-template", "scripts/nightmare-wheel", "scripts/clipping", "scripts/creator-hub", "supabase/functions/_shared", "render-worker/assets", "assets/nightmare-wheel", "public/clipping"];
const [folder, app] = APPS[process.argv[2]] ?? [], dry = process.argv.includes("--dry");
if (!app) { console.error("usage: node scripts/creator-hub/deploy-worker.mjs scary|nightmare|clipping [--dry]"); process.exit(1); }
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const fly = join(homedir(), ".fly/pinned/flyctl.exe");
const work = mkdtempSync(join(tmpdir(), "zyvo-hub-deploy-")), copy = join(work, "copy"), stage = join(work, "stage");
try {
  console.log(`Copying commit ${execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim()} ...`);
  execFileSync("git", ["archive", "--format=tar", "-o", join(work, "copy.tar"), "HEAD", ...PATHS], { cwd: root });
  mkdirSync(copy);
  execFileSync("tar", ["-xf", "../copy.tar"], { cwd: copy });
  const models = process.env.ZYVO_KOKORO_DIR ?? resolve(root, "../Zylo-threejs/reference/blocky-worlds/threejs/tts");
  execFileSync(process.execPath, [join(copy, "scripts", folder, "worker/stage.mjs"), stage], { stdio: "inherit", env: { ...process.env, ZYVO_KOKORO_DIR: models } });
  if (dry) console.log("Dry run: staged, nothing deployed.");
  else {
    const releases = JSON.parse(execFileSync(fly, ["releases", "--app", app, "--image", "--json"], { encoding: "utf8" }));
    const image = releases.find((r) => /complete|succeeded/i.test(r.Status ?? ""))?.ImageRef;
    if (!image) throw new Error("today's image was not found, so there would be no way back: nothing deployed");
    console.log(`\nUNDO, keep this line:\n& "$HOME\\.fly\\pinned\\flyctl.exe" deploy --app ${app} --image ${image} --ha=false --yes --config "${join(root, "scripts", folder, "worker/fly.toml")}"\n`);
    execFileSync(fly, ["deploy", "--app", app, "--ha=false", "--remote-only", "--yes"], { cwd: stage, stdio: "inherit" });
  }
} finally { rmSync(work, { recursive: true, force: true }); }

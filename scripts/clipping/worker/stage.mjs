// Stages the Clipping Studio worker's build context (only what it needs) for `flyctl deploy` from there.
//   node scripts/clipping/worker/stage.mjs [stage dir]
// Gameplay clips are NOT in the image: they live in the private bucket clipping-gameplay (gameplay.mjs --upload).
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const stage = resolve(process.argv[2] ?? join(tmpdir(), "zyvo-clipping-stage"));
const skip = (p) => !/node_modules|[\/]worker[\/]stage|__pycache__/.test(p);
rmSync(stage, { recursive: true, force: true });
mkdirSync(join(stage, "app/scripts"), { recursive: true });
cpSync(join(root, "scripts/clipping"), join(stage, "app/scripts/clipping"), { recursive: true, filter: skip });
cpSync(join(root, "scripts/creator-hub"), join(stage, "app/scripts/creator-hub"), { recursive: true });
mkdirSync(join(stage, "app/supabase/functions/_shared"), { recursive: true });
cpSync(join(root, "supabase/functions/_shared/clipping"), join(stage, "app/supabase/functions/_shared/clipping"), { recursive: true });
// the voice settings the clipping config and geminiVoice.mjs import (without them the worker does not start)
cpSync(join(root, "supabase/functions/_shared/voice"), join(stage, "app/supabase/functions/_shared/voice"), { recursive: true });
mkdirSync(join(stage, "app/render-worker/assets/fonts"), { recursive: true });
// (Lilita One: the Pop words captions, the story default)
for (const f of ["Anton-Regular.ttf", "Inter-Variable.ttf", "LilitaOne-Regular.ttf"]) cpSync(join(root, "render-worker/assets/fonts", f), join(stage, "app/render-worker/assets/fonts", f));
mkdirSync(join(stage, "app/scripts/horror-template/assets"), { recursive: true });
cpSync(join(root, "scripts/horror-template/assets/made-with-zyvo.png"), join(stage, "app/scripts/horror-template/assets/made-with-zyvo.png"));
// the music library (synthesized: scripts/clipping/music.mjs)
mkdirSync(join(stage, "app/public/clipping"), { recursive: true });
cpSync(join(root, "public/clipping/music"), join(stage, "app/public/clipping/music"), { recursive: true });
cpSync(join(root, "public/clipping/card"), join(stage, "app/public/clipping/card"), { recursive: true, filter: (f) => !f.endsWith(".svg") }); // round 6: start-card avatars, awards, community icon
// (owner 2026-12-16) the Kokoro model files are NOT staged any more: the Dockerfile downloads them on Fly's builder
cpSync(join(here, "Dockerfile"), join(stage, "Dockerfile"));
cpSync(join(here, "fly.toml"), join(stage, "fly.toml"));
console.log(stage);

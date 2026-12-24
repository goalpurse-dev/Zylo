// Stages the worker's build context (only what the worker needs) into a scratch folder, for `flyctl deploy` from there.
//   node scripts/horror-template/worker/stage.mjs [stage dir]
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const stage = resolve(process.argv[2] ?? join(tmpdir(), 'zyvo-scary-stage'));
const models = resolve(process.env.ZYVO_KOKORO_DIR ?? join(root, '../Zylo-threejs/reference/blocky-worlds/threejs/tts'));
rmSync(stage, { recursive: true, force: true });
mkdirSync(join(stage, 'app/supabase/functions/_shared/director'), { recursive: true });
mkdirSync(join(stage, 'app/render-worker/assets/fonts'), { recursive: true });
cpSync(join(root, 'scripts/horror-template'), join(stage, 'app/scripts/horror-template'), {
  recursive: true,
  filter: (p) => !/node_modules|\.timeline\.json$/.test(p),
});
cpSync(join(root, 'scripts/creator-hub'), join(stage, 'app/scripts/creator-hub'), { recursive: true });
for (const f of ['scaryScenarios.js']) cpSync(join(root, 'supabase/functions/_shared/director', f), join(stage, 'app/supabase/functions/_shared/director', f));
cpSync(join(root, 'render-worker/assets/fonts/Anton-Regular.ttf'), join(stage, 'app/render-worker/assets/fonts/Anton-Regular.ttf'));
mkdirSync(join(stage, 'models'), { recursive: true });
for (const f of ['kokoro-v1.0.onnx', 'voices-v1.0.bin']) cpSync(join(models, f), join(stage, 'models', f));
cpSync(join(here, 'Dockerfile'), join(stage, 'Dockerfile'));
cpSync(join(here, 'fly.toml'), join(stage, 'fly.toml'));
console.log(stage);

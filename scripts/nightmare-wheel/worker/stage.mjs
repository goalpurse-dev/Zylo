// Stages the Nightmare Wheel worker's build context (only what it needs) for `flyctl deploy` from there.
//   node scripts/nightmare-wheel/worker/stage.mjs [stage dir]
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const stage = resolve(process.argv[2] ?? join(tmpdir(), 'zyvo-nightmare-wheel-stage'));
const models = resolve(process.env.ZYVO_KOKORO_DIR ?? join(root, '../Zylo-threejs/reference/blocky-worlds/threejs/tts'));
const skip = (p) => !/node_modules|[\\/]worker[\\/]stage|\.timeline\.json$|[\\/]artifacts[\\/]/.test(p);
rmSync(stage, { recursive: true, force: true });
mkdirSync(join(stage, 'app/scripts'), { recursive: true });
cpSync(join(root, 'scripts/nightmare-wheel'), join(stage, 'app/scripts/nightmare-wheel'), { recursive: true, filter: skip });
// the free voice (free-voice.mjs + kokoro.py) and its package.json (the writer resolves the Anthropic SDK from it)
cpSync(join(root, 'scripts/horror-template'), join(stage, 'app/scripts/horror-template'), { recursive: true, filter: (p) => skip(p) && !/[\\/]worker[\\/]|[\\/]writer[\\/]/.test(p) });
cpSync(join(root, 'scripts/creator-hub'), join(stage, 'app/scripts/creator-hub'), { recursive: true });
// one install for both folders: /app/scripts/node_modules
cpSync(join(root, 'scripts/horror-template/package.json'), join(stage, 'app/scripts/package.json'));
cpSync(join(root, 'scripts/horror-template/package-lock.json'), join(stage, 'app/scripts/package-lock.json'));
cpSync(join(root, 'assets/nightmare-wheel'), join(stage, 'app/assets/nightmare-wheel'), { recursive: true, filter: (p) => !/decisions\.json$/.test(p) });
mkdirSync(join(stage, 'app/render-worker/assets/fonts'), { recursive: true });
cpSync(join(root, 'render-worker/assets/fonts/Anton-Regular.ttf'), join(stage, 'app/render-worker/assets/fonts/Anton-Regular.ttf'));
mkdirSync(join(stage, 'models'), { recursive: true });
for (const f of ['kokoro-v1.0.onnx', 'voices-v1.0.bin']) cpSync(join(models, f), join(stage, 'models', f));
cpSync(join(here, 'Dockerfile'), join(stage, 'Dockerfile'));
cpSync(join(here, 'fly.toml'), join(stage, 'fly.toml'));
console.log(stage);

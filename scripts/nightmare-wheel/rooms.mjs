// NIGHTMARE WHEEL: one PNG per room with anchors, lanes and lights marked (+ "you" for scale).
//   node scripts/nightmare-wheel/rooms.mjs [id ...]  -> artifacts/nightmare-wheel/rooms/<id>.png
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage, canvasPng } from './browser.mjs';
import { buildRoom, buildCharacter, ASSETS } from './build.mjs';
import { applyDressing } from './rooms/dressing.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../artifacts/nightmare-wheel/rooms');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['bedroom', 'bathroom', 'lakeside'];
await mkdir(out, { recursive: true });
await buildCharacter('you');
const you = JSON.parse(await readFile(join(ASSETS, 'characters/you/rig.json'), 'utf8'));
const { page, close } = await openPage({ module: 'page.js' });
try {
  for (const id of ids) {
    const room = applyDressing(await buildRoom(id), process.env.NW_SEED ?? 'preview');
    await page.evaluate(([r, rigs]) => window.drawRoomPreview(r, rigs), [room, { you }]);
    const file = join(out, `${id}.png`);
    await writeFile(file, await canvasPng(page));
    console.log(file);
  }
} finally { await close(); }

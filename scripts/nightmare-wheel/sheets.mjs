// NIGHTMARE WHEEL: renders the turnaround / expression / pose sheet PNG of each character.
//   node scripts/nightmare-wheel/sheets.mjs [id ...]   -> artifacts/nightmare-wheel/sheets/<id>.png
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage, canvasPng } from './browser.mjs';
import { buildCharacter, ASSETS } from './build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../artifacts/nightmare-wheel/sheets');

// the 6+ key actions shown per character (name, view)
export const SHEET_POSES = {
  you: [['sit', 'side'], ['hold_phone', 'q3'], ['hold_flashlight', 'side'], ['cover_eyes', 'front'], ['react_scared', 'front'], ['trip_fall', 'side'], ['peek', 'front'], ['back_away', 'side'], ['move', 'side'], ['run', 'side'], ['scream', 'front'], ['lie', 'side']],
};

const ids = process.argv.slice(2);
await mkdir(out, { recursive: true });
const { page, close } = await openPage({ module: 'sheet-page.js' });
try {
  for (const id of ids) {
    await buildCharacter(id);
    const rig = JSON.parse(await readFile(join(ASSETS, 'characters', id, 'rig.json'), 'utf8'));
    const poses = (rig.sheetPoses ?? SHEET_POSES[id] ?? [['reveal'], ['signature_ability'], ['attack'], ['grab', 'side'], ['hurt'], ['victory']]).map(([name, view, at]) => ({ name, view, at }));
    await page.evaluate(([r, p]) => window.drawSheet(r, p), [rig, poses]);
    const file = join(out, `${id}.png`);
    await writeFile(file, await canvasPng(page));
    console.log(file);
  }
} finally { await close(); }

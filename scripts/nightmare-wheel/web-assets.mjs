// NIGHTMARE WHEEL: the website's pictures, free (no AI): every roster card (the hook's own drawCard) and every room
// thumbnail, as webp, plus the picker data (names, power, fame, weakness and power tags) for the template page.
//   node scripts/nightmare-wheel/web-assets.mjs   -> public/styles/nightmare-wheel/{cards,rooms}/<id>.webp
//                                                   + src/data/nightmareWheelCast.json
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage, canvasPng } from './browser.mjs';
import { buildRoom, buildCharacter, ASSETS } from './build.mjs';
import { applyDressing } from './rooms/dressing.mjs';
import { ROSTER } from './hook.js';
import { ROOM_IDS } from './writer.mjs';
import { MATCHUPS } from './matchups.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = join(root, 'public/styles/nightmare-wheel');
await mkdir(join(out, 'cards'), { recursive: true });
await mkdir(join(out, 'rooms'), { recursive: true });

const webp = async (png, file, q = 82) => {
  const tmp = file.replace(/\.webp$/, '.tmp.png');
  await writeFile(tmp, png);
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', tmp, '-c:v', 'libwebp', '-quality', String(q), file]);
  await rm(tmp, { force: true });
  if (r.status !== 0) throw new Error(r.stderr.toString());
};

const { page, close } = await openPage({ module: 'web-page.js', width: 640, height: 640 });
const cast = { nightmares: [], saviors: [], rooms: [] };
try {
  for (const side of ['nightmares', 'saviors']) {
    for (const card of ROSTER[side]) {
      await buildCharacter(card.id);
      const rig = JSON.parse(await readFile(join(ASSETS, 'characters', card.id, 'rig.json'), 'utf8'));
      await page.evaluate(([c, s, r]) => window.webCard(c, s, r), [card, side, { [card.id]: rig }]);
      await webp(await canvasPng(page), join(out, 'cards', `${card.id}.webp`));
      const lore = rig.lore ?? {};
      cast[side].push({ ...card, weak: lore.weak_tags ?? [], powers: lore.power_tags ?? [], rule: lore.rule ?? '', weakness: lore.weakness ?? '', card: `/styles/nightmare-wheel/cards/${card.id}.webp` });
      console.log('card', card.id);
    }
  }
  for (const id of ROOM_IDS) {
    const room = applyDressing(await buildRoom(id), 'preview');
    await page.evaluate(([r]) => window.webRoom(r, 480), [room]);
    await webp(await canvasPng(page), join(out, 'rooms', `${id}.webp`), 75);
    cast.rooms.push({ id, name: room.name, thumb: `/styles/nightmare-wheel/rooms/${id}.webp` });
    console.log('room', id);
  }
} finally { await close(); }
cast.matchups = MATCHUPS;
await writeFile(join(root, 'src/data/nightmareWheelCast.json'), JSON.stringify(cast, null, 1));
console.log('done');

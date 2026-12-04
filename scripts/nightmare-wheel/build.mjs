// NIGHTMARE WHEEL: builds every character module (characters/<id>.mjs) into
//   assets/nightmare-wheel/characters/<id>/rig.json  (the whole rig: views, limits, swaps, motion, actions, lore, card)
//   assets/nightmare-wheel/characters/<id>/svg/<view>/<part>.svg  (each cut-out piece, colours resolved)
// and every room module (rooms/<id>.mjs) into assets/nightmare-wheel/rooms/<id>/room.json.
//   node scripts/nightmare-wheel/build.mjs [id ...]
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bipedClips, REQUIRED } from './actions.js';
import { fillOf } from './rig.js';
import { quadClips } from './characters/quad.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const ASSETS = resolve(here, '../../assets/nightmare-wheel');
const only = process.argv.slice(2);

export async function buildCharacter(id) {
  const made = (await import(`./characters/${id}.mjs?${Date.now()}`)).default();
  const { rig, ...meta } = made;
  const actions = { ...(rig.noBipedClips ? {} : rig.quad ? quadClips(meta.motion) : bipedClips(meta.motion)), ...meta.actions };
  for (const [name, to] of Object.entries(meta.aliases ?? {})) actions[name] = actions[to];
  for (const [name, clip] of Object.entries(actions)) if (!clip) delete actions[name];
  const missing = REQUIRED.filter((a) => !actions[a]);
  if (meta.role !== 'protagonist' && missing.length) throw new Error(`${id} is missing actions: ${missing.join(', ')}`);
  const out = { ...meta, ...rig, actions, lookRange: meta.lookRange ?? 2.6 };
  delete out.rig;
  const dir = join(ASSETS, 'characters', id);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'rig.json'), JSON.stringify(out));
  for (const [view, v] of Object.entries(out.views)) {
    await mkdir(join(dir, 'svg', view), { recursive: true });
    for (const [part, p] of Object.entries(v.parts)) {
      if (!p.shapes?.length) continue;
      const body = p.shapes.map((s) => `<path d="${s.d}" fill="${fillOf(out.palette, s.fill)}"/>`).join('');
      await writeFile(join(dir, 'svg', view, `${part}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-160 -200 320 360"><!-- pivot at 0,0; parent ${p.parent ?? 'none'}; z ${p.z} --><g>${body}</g></svg>\n`);
    }
  }
  return out;
}

export async function buildRoom(id) {
  const room = (await import(`./rooms/${id}.mjs?${Date.now()}`)).default();
  const dir = join(ASSETS, 'rooms', id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'room.json'), JSON.stringify(room));
  return room;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const chars = (await readdir(join(here, 'characters'))).filter((f) => f.endsWith('.mjs') && f !== 'biped.mjs').map((f) => f.slice(0, -4));
  const rooms = (await readdir(join(here, 'rooms')).catch(() => [])).filter((f) => f.endsWith('.mjs') && !f.startsWith('_')).map((f) => f.slice(0, -4));
  for (const id of chars) if (!only.length || only.includes(id)) { const r = await buildCharacter(id); console.log(`character ${id}: ${Object.keys(r.views).join('/')} views, ${Object.keys(r.actions).length} actions`); }
  for (const id of rooms) if (!only.length || only.includes(id)) { const r = await buildRoom(id); console.log(`room ${id}: ${Object.keys(r.anchors).length} anchors, ${Object.keys(r.props).length} props`); }
}

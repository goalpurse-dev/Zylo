// NIGHTMARE WHEEL: the recorded sound library (owner 2026-12-05: replace every synthesized SFX with real recordings).
// Sources: Kenney CC0 packs (local, scripts/blockyWorlds/engine/assets/sfx-src) + Freesound CC0 only (license filter in
// the search itself; each file's page, author and title go into LICENSES.md).
//   node audio-library.mjs fetch     -> downloads the Freesound picks into %TEMP%/nw-audio-src/<id>/ (untrusted data dir)
//   node audio-library.mjs build     -> trims silence, short fades, 48 kHz mono ogg, loudness per category, seamless
//                                       loops for beds/music -> assets/nightmare-wheel/audio + library.json + LICENSES.md
//   node audio-library.mjs review    -> artifacts/nightmare-wheel/audio_review.html (play, keep/remove -> decisions JSON)
// The writer and the engine pick sounds only by id; a variation is chosen by a seeded random pick (audio.mjs).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
export const AUDIO = join(root, 'assets/nightmare-wheel/audio');
const KENNEY = join(root, 'scripts/blockyWorlds/engine/assets/sfx-src');
const SRC = join(tmpdir(), 'nw-audio-src');
const SR = 48000;

// loudness targets per category (RMS dBFS of the loudest 400 ms for one-shots, of the whole file for beds / music)
const TARGET = { hook: -14, impacts: -14, movement: -22, creatures: -16, house: -19, nature: -22, tension: -16, beds: -30, music: -24, voice: -18 };

// [id, category, source, variations, { tags, intensity, max seconds, dur filter, loop seconds }]
const K = (pack, ...files) => ({ kenney: files.map((f) => `kenney_${pack}/Audio/${f}.ogg`) });
const F = (q, dur = [0.3, 8]) => ({ fs: q, dur });
export const PLAN = [
  // hook
  ['reel_tick', 'hook', K('interface-sounds', 'tick_001', 'tick_002', 'click_002'), 3, { tags: ['reel', 'tick'], intensity: 1 }],
  ['spin_whoosh', 'hook', F('whoosh fast', [0.4, 3]), 3, { tags: ['spin', 'whoosh'], intensity: 2 }],
  ['riser', 'hook', F('horror riser', [2, 9]), 2, { tags: ['build', 'riser'], intensity: 2, max: 8 }],
  ['landing_boom', 'hook', F('cinematic boom impact', [1, 8]), 3, { tags: ['impact', 'boom', 'land'], intensity: 3, max: 5 }],
  ['reverse_whoosh', 'hook', F('reverse whoosh', [0.5, 4]), 2, { tags: ['reverse', 'whoosh'], intensity: 2 }],
  ['card_shimmer', 'hook', F('magic shimmer', [0.5, 5]), 2, { tags: ['shimmer', 'card'], intensity: 1, max: 3 }],
  ['vs_clash', 'hook', F('sword clash', [0.3, 4]), 2, { tags: ['clash', 'vs'], intensity: 3, max: 3 }],
  // impacts
  ['thud', 'impacts', K('impact-sounds', 'impactSoft_heavy_000', 'impactSoft_heavy_002', 'impactPunch_heavy_001'), 3, { tags: ['thud', 'hit'], intensity: 2 }],
  ['body_fall', 'impacts', F('body fall', [0.4, 4]), 2, { tags: ['fall', 'body'], intensity: 2 }],
  ['slam', 'impacts', K('impact-sounds', 'impactWood_heavy_000', 'impactWood_heavy_002', 'impactPlank_medium_001'), 3, { tags: ['slam', 'wood'], intensity: 3 }],
  ['glass_crack', 'impacts', F('glass crack', [0.3, 4]), 2, { tags: ['glass', 'crack'], intensity: 2 }],
  ['glass_shatter', 'impacts', F('glass shatter', [0.5, 5]), 2, { tags: ['glass', 'shatter'], intensity: 3 }],
  ['wood_break', 'impacts', F('wood break crack', [0.3, 4]), 2, { tags: ['wood', 'break'], intensity: 3 }],
  ['metal_hit', 'impacts', K('impact-sounds', 'impactMetal_heavy_000', 'impactMetal_heavy_003'), 2, { tags: ['metal', 'hit'], intensity: 2 }],
  // movement
  ['steps_wood', 'movement', K('impact-sounds', 'footstep_wood_000', 'footstep_wood_001', 'footstep_wood_002', 'footstep_wood_003'), 4, { tags: ['footsteps', 'wood'], intensity: 1 }],
  ['steps_tile', 'movement', K('impact-sounds', 'footstep_concrete_000', 'footstep_concrete_001', 'footstep_concrete_002', 'footstep_concrete_003'), 4, { tags: ['footsteps', 'tile', 'stone'], intensity: 1 }],
  ['steps_snow', 'movement', K('impact-sounds', 'footstep_snow_000', 'footstep_snow_001', 'footstep_snow_002', 'footstep_snow_003'), 4, { tags: ['footsteps', 'snow'], intensity: 1 }],
  ['steps_grass', 'movement', K('impact-sounds', 'footstep_grass_000', 'footstep_grass_001', 'footstep_grass_002', 'footstep_grass_003'), 4, { tags: ['footsteps', 'grass'], intensity: 1 }],
  ['steps_carpet', 'movement', K('impact-sounds', 'footstep_carpet_000', 'footstep_carpet_001', 'footstep_carpet_002'), 3, { tags: ['footsteps', 'soft'], intensity: 1 }],
  ['cloth', 'movement', K('rpg-audio', 'cloth1', 'cloth2', 'cloth3'), 3, { tags: ['cloth', 'rustle'], intensity: 1 }],
  ['chains', 'movement', F('chains rattle', [0.5, 5]), 3, { tags: ['chains', 'metal'], intensity: 2 }],
  ['hooves', 'movement', F('horse gallop', [1, 8]), 2, { tags: ['hooves', 'horse', 'gallop'], intensity: 2, max: 6 }],
  ['horse_snort', 'movement', F('horse snort', [0.3, 4]), 2, { tags: ['horse', 'snort'], intensity: 2 }],
  ['wings', 'movement', F('wings flapping', [0.3, 5]), 2, { tags: ['wings', 'flap'], intensity: 2 }],
  ['claws', 'movement', F('claws scratching', [0.3, 5]), 2, { tags: ['claws', 'scratch', 'scurry'], intensity: 2 }],
  // creatures
  ['growl', 'creatures', F('monster growl', [0.5, 5]), 3, { tags: ['growl'], intensity: 2 }],
  ['snarl', 'creatures', F('snarl', [0.3, 4]), 2, { tags: ['snarl', 'animal'], intensity: 3 }],
  ['howl', 'creatures', F('wolf howl', [2, 10]), 2, { tags: ['howl', 'wolf'], intensity: 3, max: 8 }],
  ['hiss', 'creatures', F('creature hiss', [0.3, 4]), 2, { tags: ['hiss', 'snake'], intensity: 2 }],
  ['shriek', 'creatures', F('creature shriek', [0.3, 4]), 2, { tags: ['shriek', 'scream'], intensity: 3 }],
  ['distant_scream', 'creatures', F('distant scream', [0.5, 6]), 2, { tags: ['scream', 'distant'], intensity: 2 }],
  ['breath', 'creatures', F('monster breathing', [0.8, 8]), 2, { tags: ['breath', 'close'], intensity: 2, max: 5 }],
  ['whisper', 'creatures', F('creepy whispers', [1, 10]), 2, { tags: ['whisper', 'texture'], intensity: 1, max: 6 }],
  ['bell_jingle', 'creatures', F('sleigh bells', [0.4, 5]), 2, { tags: ['bells', 'jingle'], intensity: 1, max: 4 }],
  ['cackle', 'creatures', F('witch laugh', [0.5, 5]), 2, { tags: ['laugh', 'witch'], intensity: 2 }],
  // house
  ['door_creak', 'house', F('door creak', [0.6, 6]), 3, { tags: ['door', 'creak'], intensity: 1, max: 4 }],
  ['door_slam', 'house', K('rpg-audio', 'doorClose_1', 'doorClose_2', 'doorClose_4'), 3, { tags: ['door', 'slam'], intensity: 3 }],
  ['knock', 'house', F('door knock', [0.4, 4]), 2, { tags: ['knock', 'door'], intensity: 2 }],
  ['floor_creak', 'house', F('wood floor creak', [0.3, 4]), 3, { tags: ['creak', 'floor'], intensity: 1 }],
  ['light_buzz', 'house', F('fluorescent light buzz', [1, 10]), 2, { tags: ['buzz', 'flicker', 'light'], intensity: 1, max: 5 }],
  ['light_switch', 'house', F('light switch', [0.1, 2]), 2, { tags: ['switch', 'click'], intensity: 1 }],
  ['phone_ring', 'house', F('old telephone ring', [1, 8]), 2, { tags: ['phone', 'ring'], intensity: 2, max: 5 }],
  ['phone_buzz', 'house', F('phone vibrate', [0.3, 4]), 2, { tags: ['phone', 'buzz', 'vibrate'], intensity: 1 }],
  ['tv_static', 'house', F('tv static', [1, 10]), 2, { tags: ['static', 'tv', 'glitch'], intensity: 1, max: 4 }],
  ['clock_tick', 'house', F('clock ticking', [1, 10]), 2, { tags: ['clock', 'tick'], intensity: 1, max: 4 }],
  ['music_box', 'house', F('music box', [2, 12]), 2, { tags: ['music box', 'toy'], intensity: 1, max: 8 }],
  ['doorbell', 'house', F('doorbell', [0.5, 4]), 2, { tags: ['doorbell'], intensity: 2 }],
  // nature
  ['wind', 'nature', F('wind howling', [3, 20]), 2, { tags: ['wind'], intensity: 1, max: 8 }],
  ['rain', 'nature', F('rain window', [3, 30]), 2, { tags: ['rain'], intensity: 1, max: 8 }],
  ['water_lap', 'nature', F('water lapping', [2, 20]), 2, { tags: ['water', 'lake'], intensity: 1, max: 6 }],
  ['splash', 'nature', F('water splash', [0.3, 4]), 3, { tags: ['splash', 'water'], intensity: 2 }],
  ['fire', 'nature', F('fire crackling', [3, 30]), 2, { tags: ['fire', 'crackle'], intensity: 1, max: 6 }],
  ['crickets', 'nature', F('crickets night', [3, 30]), 2, { tags: ['crickets', 'night'], intensity: 1, max: 8 }],
  ['thunder', 'nature', F('thunder', [2, 12]), 2, { tags: ['thunder', 'storm'], intensity: 3, max: 8 }],
  // tension
  ['heartbeat', 'tension', F('heartbeat', [1, 12]), 2, { tags: ['heartbeat'], intensity: 2, max: 6 }],
  ['drone_hit', 'tension', F('horror hit', [0.5, 6]), 3, { tags: ['hit', 'drone'], intensity: 3, max: 5 }],
  ['sub_boom', 'tension', F('sub drop', [0.5, 6]), 2, { tags: ['sub', 'boom'], intensity: 3, max: 4 }],
  ['stinger', 'tension', F('horror stinger', [0.5, 6]), 3, { tags: ['stinger', 'jump scare'], intensity: 3, max: 4 }],
  ['glitch', 'tension', K('interface-sounds', 'glitch_001', 'glitch_002', 'glitch_003'), 3, { tags: ['glitch', 'zap'], intensity: 2 }],
  // seamless room beds (30-60 s loops)
  ['bed_house_night', 'beds', F('quiet house interior room tone', [30, 600]), 1, { tags: ['bed', 'house'], loop: 45 }],
  ['bed_bathroom_hum', 'beds', F('room tone hum', [30, 600]), 1, { tags: ['bed', 'bathroom', 'hum'], loop: 40 }],
  ['bed_forest_night', 'beds', F('night forest ambience', [30, 600]), 1, { tags: ['bed', 'forest'], loop: 45 }],
  ['bed_lake_night', 'beds', F('lake night ambience', [30, 600]), 1, { tags: ['bed', 'lake', 'water'], loop: 45 }],
  ['bed_snow_wind', 'beds', F('winter wind ambience', [30, 600]), 1, { tags: ['bed', 'snow', 'wind'], loop: 45 }],
  ['bed_hospital_hum', 'beds', F('hospital ambience', [30, 600]), 1, { tags: ['bed', 'hospital'], loop: 40 }],
  ['bed_attic_creaks', 'beds', F('creaking wood ambience', [30, 600]), 1, { tags: ['bed', 'attic', 'creak'], loop: 40 }],
  ['bed_barn', 'beds', F('barn ambience', [30, 600]), 1, { tags: ['bed', 'barn'], loop: 45 }],
  ['bed_river', 'beds', F('river stream', [30, 600]), 1, { tags: ['bed', 'river', 'running water'], loop: 45 }],
  // music: creepy loops with a build section (5-8 tracks)
  ['music', 'music', F('horror ambient music', [45, 400]), 4, { tags: ['music', 'horror'], loop: 90 }],
  ['music_dark', 'music', F('dark ambient drone music', [45, 400]), 3, { tags: ['music', 'drone'], loop: 90 }],
];

// ---------------------------------------------------------------- fetch (Freesound CC0)
const UA = { 'User-Agent': 'Mozilla/5.0 (sound library builder)' };
export async function search(q, [a, b]) {
  const f = `license:"Creative Commons 0" duration:[${a} TO ${b}]`;
  const url = `https://freesound.org/search/?q=${encodeURIComponent(q)}&f=${encodeURIComponent(f)}&s=${encodeURIComponent('Downloads descending')}`;
  let html = '';
  for (let k = 0; k < 4; k++) { await new Promise((ok) => setTimeout(ok, 2500 + k * 4000)); const res = await fetch(url, { headers: UA }); if (res.ok) { html = await res.text(); break; } console.log('  search', res.status, q); }
  const out = [];
  for (const m of html.matchAll(/<div\s+class="bw-player"([^>]*)>/g)) {
    const at = (k) => (new RegExp(`data-${k}="([^"]*)"`).exec(m[1]) ?? [])[1];
    const id = at('sound-id'), mp3 = at('mp3');
    if (!id || !mp3) continue;
    out.push({ id, user: at('username'), title: at('title')?.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"'), duration: Number(at('duration')), mp3: mp3.replace('-lq.mp3', '-hq.mp3'), page: `https://freesound.org/people/${at('username')}/sounds/${id}/` });
  }
  return out;
}
async function fetchAll(only) {
  await mkdir(SRC, { recursive: true });
  const used = new Set();
  for (const [id, , src, n] of PLAN) {
    if (!src.fs || (only && !only.includes(id))) continue;
    const dir = join(SRC, id);
    if (existsSync(join(dir, 'meta.json')) && !only) { for (const m of JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8'))) used.add(m.id); continue; }
    const res = (await search(src.fs, src.dur)).filter((r) => !used.has(r.id));
    // prefer different authors
    const pick = [];
    for (const r of res) { if (pick.length >= n) break; if (!pick.some((p) => p.user === r.user) || res.length < n * 2) pick.push(r); }
    await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
    for (const [i, r] of pick.entries()) {
      const buf = Buffer.from(await (await fetch(r.mp3, { headers: UA })).arrayBuffer());
      r.file = `src_${i}.mp3`; await writeFile(join(dir, r.file), buf); used.add(r.id);
    }
    await writeFile(join(dir, 'meta.json'), JSON.stringify(pick, null, 1));
    console.log(id, pick.length, pick.map((p) => `${p.title} (${p.user}, ${p.duration}s)`).join(' | '));
  }
}

// ---------------------------------------------------------------- top-up (round 4, owner 2026-12-05)
// Ids left with < 2 variations after the owner's removals get 1-2 new picks (files <id>_n<k>.ogg, marked NEW on the
// review page). Kenney ids take unused files from the same pack; the rest search Freesound again (alt query where the
// first query's picks were all rejected), skipping every sound already tried and the authors of the removed picks.
const KX = (pack, ...files) => files.map((f) => `kenney_${pack}/Audio/${f}.ogg`);
export const TOPUP_KENNEY = {
  reel_tick: KX('interface-sounds', 'tick_004'),
  thud: KX('impact-sounds', 'impactSoft_heavy_001'),
  slam: KX('impact-sounds', 'impactWood_heavy_001'),
  metal_hit: KX('impact-sounds', 'impactMetal_heavy_001'),
  steps_grass: KX('impact-sounds', 'footstep_grass_004'),
};
const ALT_QUERY = {
  thunder: 'thunder rumble', sub_boom: 'sub bass boom', glitch: ['glitch', 'digital glitch', [0.2, 3]], music_dark: 'dark ambient',
  bed_house_night: 'room tone', bed_lake_night: 'lake shore night', claws: ['claws', 'scratching wood', [0.3, 5]], bed_barn: 'horse stable ambience', bed_bathroom_hum: 'bathroom ambience', bed_hospital_hum: 'hospital corridor ambience',
  bed_attic_creaks: 'house creaks ambience',
};
function itemsOf(id, src, n) {
  const fsMeta = existsSync(join(SRC, id, 'meta.json')) ? JSON.parse(readFileSync(join(SRC, id, 'meta.json'), 'utf8')) : [];
  const fsNew = existsSync(join(SRC, id, 'new.json')) ? JSON.parse(readFileSync(join(SRC, id, 'new.json'), 'utf8')) : [];
  const ken = (f) => ({ path: join(KENNEY, f), source: 'Kenney', original: f, author: 'Kenney', page: 'https://kenney.nl/assets/' + f.split('/')[0].replace('kenney_', '') });
  const fs = (m) => ({ path: join(SRC, id, m.file), source: 'Freesound', original: `${m.title} (#${m.id})`, author: m.user, page: m.page, fsId: m.id });
  const old = src.kenney ? src.kenney.slice(0, n).map(ken) : fsMeta.map(fs);
  const add = [...(TOPUP_KENNEY[id] ?? []).map(ken), ...fsNew.map(fs)];
  return [...old.map((it, i) => ({ ...it, name: `${id}_${i + 1}` })), ...add.map((it, i) => ({ ...it, name: `${id}_n${i + 1}`, isNew: true }))];
}
async function topup() {
  const decisions = JSON.parse(await readFile(join(AUDIO, 'decisions.json'), 'utf8'));
  const tried = new Set();
  for (const d of await readdir(SRC)) for (const f of ['meta.json', 'new.json']) if (existsSync(join(SRC, d, f))) for (const m of JSON.parse(await readFile(join(SRC, d, f), 'utf8'))) tried.add(m.id);
  for (const [id, category, src, n, o = {}] of PLAN) {
    if (existsSync(join(SRC, id, 'new.json'))) continue;
    const items = itemsOf(id, src, n);
    const kept = items.filter((it) => decisions[`${category}/${it.name}.ogg`] !== 'remove');
    const need = 2 - kept.length;
    if (need <= 0) continue;
    const badAuthors = new Set(items.filter((it) => decisions[`${category}/${it.name}.ogg`] === 'remove').map((it) => it.author));
    const alt = ALT_QUERY[id];
    const [q, dur] = Array.isArray(alt) ? [alt[1], alt[2]] : [alt ?? src.fs ?? id.replace(/_/g, ' '), src.dur ?? [0.3, 6]];
    const res = (await search(q, dur)).filter((r) => !tried.has(r.id));
    const pick = [];
    for (const r of res) { if (pick.length >= need) break; if (!badAuthors.has(r.user) && !pick.some((p) => p.user === r.user)) pick.push(r); }
    for (const r of res) { if (pick.length >= need) break; if (!pick.includes(r)) pick.push(r); }
    await mkdir(join(SRC, id), { recursive: true });
    for (const [i, r] of pick.entries()) {
      const buf = Buffer.from(await (await fetch(r.mp3, { headers: UA })).arrayBuffer());
      r.file = `new_${i}.mp3`; await writeFile(join(SRC, id, r.file), buf); tried.add(r.id);
    }
    await writeFile(join(SRC, id, 'new.json'), JSON.stringify(pick, null, 1));
    console.log(id, `kept ${kept.length}, +${pick.length}:`, pick.map((p) => `${p.title} (${p.user}, ${p.duration}s)`).join(' | '));
  }
}

// ---------------------------------------------------------------- build
function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 1 << 30, windowsHide: true });
  if (r.status !== 0) throw new Error(`decode ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
}
function encode(x, file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '3', file], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), windowsHide: true });
  if (r.status !== 0) throw new Error(`encode ${file}: ${r.stderr}`);
}
const db = (v) => 20 * Math.log10(Math.max(1e-9, v));
function rmsWin(x, a, b) { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); }
/** trim silence (-50 dB), cap the length, 5 ms fade in / 30 ms fade out */
function trim(x, max) {
  const th = 10 ** (-50 / 20);
  let a = 0, b = x.length;
  while (a < b && Math.abs(x[a]) < th) a++;
  while (b > a && Math.abs(x[b - 1]) < th) b--;
  a = Math.max(0, a - Math.round(SR * 0.004));
  let y = x.slice(a, Math.min(b, a + Math.round((max ?? 8) * SR)));
  const fi = Math.round(SR * 0.005), fo = Math.min(Math.round(SR * (y.length > SR * 2 ? 0.25 : 0.03)), y.length >> 1);
  for (let i = 0; i < fi && i < y.length; i++) y[i] *= i / fi;
  for (let i = 0; i < fo; i++) y[y.length - 1 - i] *= i / fo;
  return y;
}
/** a seamless loop of `len` s: start 2 s in, the last 3 s crossfaded (equal power) into the first 3 s */
function loopOf(x, len) {
  const F = 3 * SR, start = Math.min(2 * SR, Math.max(0, x.length - (len * SR + F)));
  const n = Math.min(len * SR, x.length - start - F);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = x[start + F + i];
  for (let i = 0; i < F; i++) { const u = i / F; y[n - F + i] = x[start + F + n - F + i] * Math.cos(u * Math.PI / 2) + x[start + i] * Math.sin(u * Math.PI / 2); }
  return y;
}
/** x twice in a row with a 3 s equal-power crossfade at the seam */
function tile2(x) {
  const F = Math.min(3 * SR, x.length >> 2), y = new Float32Array(x.length * 2 - F);
  y.set(x.subarray(0, x.length - F), 0);
  for (let i = 0; i < F; i++) { const u = i / F; y[x.length - F + i] = x[x.length - F + i] * Math.cos(u * Math.PI / 2) + x[i] * Math.sin(u * Math.PI / 2); }
  y.set(x.subarray(F), x.length);
  return y;
}
/** loudness: one-shots by their loudest 400 ms, beds / music by the whole file; then a peak guard at -1 dBFS */
function normalise(x, category) {
  const w = Math.round(0.4 * SR);
  let L;
  if (category === 'beds' || category === 'music' || x.length < w) L = rmsWin(x, 0, x.length);
  else { L = 0; for (let i = 0; i + w <= x.length; i += w >> 2) L = Math.max(L, rmsWin(x, i, i + w)); }
  let g = 10 ** ((TARGET[category] - db(L)) / 20);
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  if (peak * g > 0.89) g = 0.89 / peak;
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return Math.round(db(L * g) * 10) / 10;
}
/** the build of a music track: the 12 s stretch whose loudness rises the most (start, end in s) */
function buildSection(x) {
  const step = SR, wins = [];
  for (let i = 0; i + step <= x.length; i += step) wins.push(rmsWin(x, i, i + step));
  let best = [0, 0, -1];
  for (let i = 0; i + 12 < wins.length; i++) { const rise = db(wins.slice(i + 8, i + 12).reduce((a, b) => a + b, 0) / 4) - db(wins.slice(i, i + 4).reduce((a, b) => a + b, 0) / 4); if (rise > best[2]) best = [i, i + 12, rise]; }
  return { start: best[0], end: best[1], rise_db: Math.round(best[2] * 10) / 10 };
}

async function build() {
  const decisions = existsSync(join(AUDIO, 'decisions.json')) ? JSON.parse(await readFile(join(AUDIO, 'decisions.json'), 'utf8')) : {};
  const lib = { version: 1, rate: SR, sounds: {} };
  const lic = ['# Nightmare Wheel sound library: licences', '', 'Every file is CC0 1.0 (public domain dedication): Kenney packs (www.kenney.nl) or Freesound sounds published under CC0.', 'Processing: silence trimmed, short fades, 48 kHz mono Ogg Vorbis, loudness normalised per category; beds and music cut to seamless loops.', '', '| file | source | original | author | licence |', '|---|---|---|---|---|'];
  for (const [id, category, src, n, o = {}] of PLAN) {
    const dir = join(AUDIO, category);
    await mkdir(dir, { recursive: true });
    const items = itemsOf(id, src, n);
    const variations = [];
    for (const it of items) {
      const file = `${category}/${it.name}.ogg`;
      if (decisions[file] === 'remove') continue;
      let x = decode(it.path);
      if (o.loop && x.length < (o.loop + 8) * SR) x = tile2(x); // short source: twice, crossfaded seam (beds stay >= 30 s)
      x = o.loop ? loopOf(trim(x, 600), Math.min(o.loop, Math.floor(x.length / SR) - 6)) : trim(x, o.max);
      const loudness = normalise(x, category);
      encode(x, join(AUDIO, file));
      const v = { file, ...(it.isNew ? { new: true } : {}), duration: Math.round((x.length / SR) * 100) / 100, loudness };
      if (category === 'music') v.build = buildSection(x);
      variations.push(v);
      lic.push(`| ${file} | ${it.source} | ${it.original.replace(/\|/g, '/')} | ${it.author} | CC0 1.0 (${it.page}) |`);
    }
    if (!variations.length) { console.log('MISSING', id); continue; }
    lib.sounds[id] = { id, category, tags: o.tags ?? [], intensity: o.intensity ?? 1, duration: Math.round(variations.reduce((s, v) => s + v.duration, 0) / variations.length * 100) / 100, loudness: Math.round(variations.reduce((s, v) => s + v.loudness, 0) / variations.length * 10) / 10, loop: Boolean(o.loop), licence: 'CC0-1.0', variations };
  }
  await writeFile(join(AUDIO, 'library.json'), JSON.stringify(lib, null, 1));
  await writeFile(join(AUDIO, 'LICENSES.md'), lic.join('\n') + '\n');
  const files = Object.values(lib.sounds).reduce((n, s) => n + s.variations.length, 0);
  console.log(Object.keys(lib.sounds).length, 'ids,', files, 'files');
}

// ---------------------------------------------------------------- review page
async function review() {
  const lib = JSON.parse(await readFile(join(AUDIO, 'library.json'), 'utf8'));
  const out = join(root, 'artifacts/nightmare-wheel/audio_review.html');
  const rel = (f) => relative(dirname(out), join(AUDIO, f)).replace(/\\/g, '/');
  const lic = await readFile(join(AUDIO, 'LICENSES.md'), 'utf8');
  const src = (f) => (lic.split('\n').find((l) => l.startsWith(`| ${f} |`)) ?? '').split('|').slice(2, 5).map((s) => s.trim()).join(' · ');
  const names = existsSync(join(AUDIO, 'names')) ? (await readdir(join(AUDIO, 'names'))).filter((f) => f.endsWith('.wav')) : [];
  const rows = Object.values(lib.sounds).flatMap((s) => s.variations.map((v) => `<tr data-f="${v.file}"><td><button onclick="p('${rel(v.file)}')">▶</button></td><td>${s.id}<small> #${v.file.match(/_(n?\d+)\.ogg$/)[1]}</small>${v.new ? ' <b style="color:#fc4">NEW</b>' : ''}</td><td>${s.category}</td><td>${v.duration}s · ${v.loudness} dB${v.build ? ` · build ${v.build.start}-${v.build.end}s` : ''}</td><td><small>${src(v.file)}</small></td><td><button class=k onclick="d(this,'keep')">keep</button><button class=r onclick="d(this,'remove')">remove</button></td></tr>`));
  const ab = names.length ? `<h2>Whispered names (ElevenLabs)</h2><table>${names.sort().map((f) => `<tr data-f="names/${f}"><td><button onclick="p('${rel('names/' + f)}')">▶</button></td><td>${f}</td><td colspan=3>${/_savior\.wav$/.test(f) ? 'savior' : 'nightmare'}</td><td><button class=k onclick="d(this,'keep')">keep</button><button class=r onclick="d(this,'remove')">remove</button></td></tr>`).join('')}</table>` : '';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Nightmare Wheel sounds</title><style>body{font:14px system-ui;background:#111;color:#ddd;margin:24px}table{border-collapse:collapse;width:100%}td{padding:4px 8px;border-bottom:1px solid #222}button{background:#333;color:#fff;border:0;padding:4px 10px;border-radius:4px;cursor:pointer;margin-right:4px}tr.keep{background:#163a22}tr.remove{background:#3a1616;opacity:.6}small{color:#888}#save{position:fixed;top:16px;right:24px;background:#2a6;padding:10px 16px}</style></head><body>
<h1>Nightmare Wheel sound library (${Object.keys(lib.sounds).length} ids)</h1><p>Play, then keep or remove. "Save decisions" downloads decisions.json: put it in assets/nightmare-wheel/audio/ and run <code>node audio-library.mjs build</code> (removed files are dropped).</p>
<button id=save onclick="s()">Save decisions</button><textarea id=out readonly style="display:none;width:100%;height:90px;background:#000;color:#9f9;margin:8px 0" placeholder="copy this"></textarea><p id=hint></p>${ab}<h2>Library</h2><table>${rows.join('')}</table>
<script>const a=new Audio();function p(f){a.src=f;a.play()}const D=JSON.parse(localStorage.nwd||'{}');for(const[f,v]of Object.entries(D)){const r=document.querySelector('tr[data-f="'+f+'"]');if(r)r.className=v}
function d(b,v){const r=b.closest('tr');r.className=v;D[r.dataset.f]=v;localStorage.nwd=JSON.stringify(D)}
function s(){const t=document.getElementById('out');t.style.display='block';t.value='REMOVE: '+Object.keys(D).filter(k=>D[k]==='remove').join(' ');t.select();try{navigator.clipboard.writeText(t.value)}catch(e){}const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify(D,null,1)],{type:'application/json'}));l.download='decisions.json';l.click()}</script></body></html>`;
  await writeFile(out, html);
  console.log(out);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'fetch') await fetchAll(rest.length ? rest : null);
  else if (cmd === 'topup') await topup();
  else if (cmd === 'build') await build();
  else if (cmd === 'review') await review();
  else console.log('usage: node audio-library.mjs fetch [ids] | build | review');
}

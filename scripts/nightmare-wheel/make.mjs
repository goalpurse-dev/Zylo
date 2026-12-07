// NIGHTMARE WHEEL: one video job, the way Maestro's /nightmare-wheel runs it (owner-only). Two steps, like the
// Scary Stories / In This Town stills review:
//   1) node scripts/nightmare-wheel/make.mjs stills --nightmare spin|<id> --savior spin|<id> [--room auto|<id>]
//        [--length 60|90|120] [--situation "..."] [--job <dir>]
//      -> spins (fame-weighted; the savior always has a power that hits the nightmare's weakness), writes the script
//         (1 Sonnet call + at most 1 repair), renders one still per scene + a contact sheet, writes job.json.
//   2) node scripts/nightmare-wheel/make.mjs final --job <dir> [--fixes fixes.json]   (fixes: { "<scene>": "fix" })
//      -> applies the customer's fixes (1 more call, only when there are fixes), renders the final MP4.
// job.json keeps every cost (paid: the writer calls; free: Kokoro voice + rendering on this machine) and the times.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROSTER, spinPick } from './hook.js';
import { matchupOf, MATCHUPS } from './matchups.js';
import { checkScript, writeVideo, ROOM_IDS } from './writer.mjs';
import { loadAssets, renderStills, renderVideo } from './render.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const arg = (k, d = null) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };

/** the saviors whose power tags hit this nightmare's weak tags (the twist must exist) */
export function compatibleSaviors(nightmareLore, saviorLores) {
  return Object.entries(saviorLores).filter(([, L]) => (L.power_tags ?? []).some((t) => (nightmareLore.weak_tags ?? []).includes(t))).map(([id]) => id);
}

/** pick or spin: { nightmare, savior, spun: { nightmare: bool, savior: bool } } */
export async function choose({ nightmare = 'spin', savior = 'spin', rand = Math.random, hidden = [] }) {
  const lore = {};
  for (const c of [...ROSTER.nightmares, ...ROSTER.saviors]) lore[c.id] = (await import(`./characters/${c.id}.mjs`)).default().lore;
  // (round 10) characters switched off (NW_HIDDEN in styles.js, sent with the job) are never spun or picked
  if (hidden.includes(nightmare) || hidden.includes(savior)) throw new Error(`${hidden.includes(nightmare) ? nightmare : savior} is not available right now`);
  const n = nightmare === 'spin' ? spinPick(ROSTER.nightmares.filter((c) => !hidden.includes(c.id)), rand) : nightmare;
  if (!lore[n]) throw new Error(`unknown nightmare ${n}`);
  const ok = compatibleSaviors(lore[n], Object.fromEntries(ROSTER.saviors.map((s) => [s.id, lore[s.id]])));
  let s = savior;
  if (savior === 'spin') {
    // a known good pair first (60% when one exists), else any savior whose power hits the weakness
    const pairs = Object.keys(MATCHUPS).filter((k) => k.startsWith(`${n}/`)).map((k) => k.split('/')[1]);
    const live = pairs.filter((x) => !hidden.includes(x));
    s = live.length && rand() < 0.6 ? live[Math.floor(rand() * live.length)] : spinPick(ROSTER.saviors.filter((x) => ok.includes(x.id) && !hidden.includes(x.id)), rand);
  } else if (!ok.includes(s)) throw new Error(`${s} has no power that hits ${n}'s weakness; pick one of: ${ok.join(', ')}`);
  return { nightmare: n, savior: s, spun: { nightmare: nightmare === 'spin', savior: savior === 'spin' } };
}

/** step 1 (also the Fly worker): spin/pick, write, stills. o: { nightmare, savior, room, length, situation, job, narrator } */
export async function makeStills(o = {}) {
  const t0 = Date.now();
  const length = Number(o.length ?? 60);
  if (![60, 90, 120].includes(length)) throw new Error('length is 60, 90 or 120');
  const hidden = Array.isArray(o.hidden) ? o.hidden : [];
  const pick = await choose({ nightmare: o.nightmare ?? 'spin', savior: o.savior ?? 'spin', hidden });
  const roomArg = o.room ?? 'auto';
  if (roomArg !== 'auto' && !ROOM_IDS.includes(roomArg)) throw new Error(`room is auto or one of ${ROOM_IDS.join(', ')}`);
  const room = roomArg === 'auto' ? matchupOf(pick.nightmare, pick.savior)?.room ?? null : roomArg;
  const situation = o.situation ?? null;
  const job = resolve(o.job ?? join(root, 'artifacts/nightmare-wheel/jobs', `${pick.nightmare}__${pick.savior}_${length}_${Date.now().toString(36)}`));
  await mkdir(job, { recursive: true });
  // the writer sees the suggested room only (or every room when none is suggested)
  const { rigs, rooms } = await loadAssets({ nightmare: pick.nightmare, savior: pick.savior, shots: (room ? [room] : ROOM_IDS).map((r) => ({ room: r })), hook: false });
  await o.onProgress?.('writing', 0, 1);
  // (owner 2026-12-07) a FREE short brings a premade story from the pool (o.script, already checked when it was written):
  // no writer call, $0; it is still checked against this machine's rigs and rooms, and a problem falls back to the writer
  let w = null;
  if (o.script) {
    const problems = checkScript(o.script, { rigs, rooms, nightmare: pick.nightmare, savior: pick.savior, length });
    if (!problems.length) w = { script: { ...o.script, nightmare: pick.nightmare, savior: pick.savior }, problems: [], costUsd: 0, calls: 0, fallback: false };
    else console.log(JSON.stringify({ premade: 'rejected, writing instead', problems }));
  }
  if (!w) w = await writeVideo({ ...pick, length, room, situation, rigs, rooms, purpose: 'nightmare-wheel job' });
  const tWrite = Date.now();
  await o.onProgress?.('written', 1, 1);
  const st = await renderStills(w.script, join(job, 'stills'), { onProgress: o.onProgress });
  const out = {
    ...pick, length, room: room ?? 'writer chose', situation, script: 'script.json', stills: st.stills.map((s) => ({ scene: s.shot, file: `stills/${s.file.split(/[\\/]/).pop()}`, say: s.say })), sheet: 'stills/stills_sheet.png',
    costs: [{ step: 'write', usd: w.costUsd, calls: w.calls }], problems: w.problems, fallback: w.fallback, fallbacks: st.fallbacks,
    seconds: { write: (tWrite - t0) / 1000, stills: (Date.now() - tWrite) / 1000 },
  };
  if (hidden.length) w.script.hidden = hidden; // (round 10) the reel leaves them out too
  await writeFile(join(job, 'script.json'), JSON.stringify(w.script, null, 1));
  await writeFile(join(job, 'job.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ job, nightmare: pick.nightmare, savior: pick.savior, room: out.room, scenes: out.stills.length, writeUsd: w.costUsd, problems: w.problems, seconds: out.seconds }));
  return { job, meta: out, script: w.script };
}

/** step 2 (also the Fly worker): fixes (1 writer call, only with fixes) + the final render. o: { job, fixes, workers } */
export async function makeFinal(o = {}) {
  const job = resolve(o.job);
  const meta = JSON.parse(await readFile(join(job, 'job.json'), 'utf8'));
  let script = JSON.parse(await readFile(join(job, 'script.json'), 'utf8'));
  const t0 = Date.now();
  const fixes = o.fixes ?? null;
  if (fixes) {
    if (Object.keys(fixes).length) {
      const { rigs, rooms } = await loadAssets({ nightmare: meta.nightmare, savior: meta.savior, shots: ROOM_IDS.map((r) => ({ room: r })), hook: false });
      const w = await writeVideo({ nightmare: meta.nightmare, savior: meta.savior, length: meta.length, room: script.room ?? null, situation: meta.situation, rigs, rooms, purpose: 'nightmare-wheel fixes', previous: script, fixes });
      meta.costs.push({ step: 'fixes', usd: w.costUsd, calls: w.calls });
      meta.fixProblems = w.problems;
      if (!w.problems.length) script = { ...w.script, hidden: script.hidden }; // a fix round that still has problems keeps the script the customer approved
      await writeFile(join(job, 'script.json'), JSON.stringify(script, null, 1));
    }
  }
  const r = await renderVideo(script, join(job, 'video.mp4'), { workers: Number(o.workers ?? 6) });
  meta.video = 'video.mp4';
  meta.duration = r.stats.duration;
  meta.renderSeconds = r.stats.totalSeconds;
  meta.seconds = { ...meta.seconds, final: (Date.now() - t0) / 1000 };
  meta.totalUsd = Number(meta.costs.reduce((a, c) => a + c.usd, 0).toFixed(4));
  meta.brightness = r.brightness;
  meta.fallbacks = r.fallbacks;
  meta.after = r.after; // (round 8) the after-render check, also for a fix round's new shots
  await writeFile(join(job, 'job.json'), JSON.stringify(meta, null, 1));
  console.log(JSON.stringify({ video: join(job, 'video.mp4'), duration: meta.duration, totalUsd: meta.totalUsd, seconds: meta.seconds, fallbacks: r.fallbacks.length }));
  return { job, meta, video: join(job, 'video.mp4') };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const step = process.argv[2];
  if (step === 'stills') await makeStills({ nightmare: arg('nightmare'), savior: arg('savior'), room: arg('room'), length: arg('length'), situation: arg('situation'), job: arg('job') });
  else if (step === 'final') { const f = arg('fixes'); await makeFinal({ job: arg('job'), workers: arg('workers'), fixes: f && existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : null }); }
  else console.log('usage: make.mjs stills|final ... (see the top of this file)');
}

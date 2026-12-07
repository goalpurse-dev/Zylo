// NIGHTMARE WHEEL free-short story pool (owner 2026-12-07): free shorts don't get their own writer call. 40 premade 60 s
// stories, written ONCE (varied pairs, rooms and situations), each checked by the writer's own validator (checkScript:
// 0 problems, no fallback). A free user gets the one that fits their picks/idea best, or a random one (nightmare-wheel-api).
//   node scripts/nightmare-wheel/pool.mjs plan                 -> artifacts/nightmare-wheel/pool/plan.json (free)
//   node scripts/nightmare-wheel/pool.mjs write <from> <to>    -> writes plan items [from, to) (paid: 1 Sonnet call + at
//        most 1 repair each); stops when artifacts/nightmare-wheel/pool/spend.json reaches POOL_CAP_USD (owner: $5)
//   node scripts/nightmare-wheel/pool.mjs sql                  -> pool.sql (the rows for public.nw_story_pool)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROSTER } from './hook.js';
import { MATCHUPS } from './matchups.js';
import { writeVideo, ROOM_IDS } from './writer.mjs';
import { loadAssets } from './render.mjs';
import { compatibleSaviors } from './make.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const DIR = join(root, 'artifacts/nightmare-wheel/pool');
const POOL_CAP_USD = 5;
const HIDDEN = ['dullahan']; // NW_HIDDEN today (supabase/functions/_shared/director/styles.js)

// 40 different everyday situations (the story's "you are..."); keywords help match a free user's own idea
const SITUATIONS = [
  'You are home alone streaming late at night', 'You are babysitting two kids who will not sleep', 'You are at a sleepover and everyone else fell asleep',
  'You work the night shift at a gas station', 'You are on a road trip and the car breaks down', 'You moved into an old house today',
  'You are camping with friends by the lake', 'You missed the last bus home', 'You are studying alone in the school library after hours',
  'Your phone keeps getting texts from an unknown number', 'You are housesitting for your neighbor', 'You hear scratching inside the walls',
  'You are a night nurse on the quiet ward', 'You are cleaning out your grandma\'s attic', 'You took a dare to spend one night in the barn',
  'You are walking your dog after midnight', 'The power went out during a storm', 'You are filming a ghost hunting video',
  'You woke up at 3 AM and the TV is on', 'You are playing hide and seek in the dark', 'You are on a school trip and got lost in the old town',
  'You are fishing alone on the frozen lake', 'Your little brother says something is under his bed', 'You are the last one in the office',
  'You found an old diary under the floorboards', 'You are crossing the old bridge on the way home', 'You are hiding from your parents\' party upstairs',
  'You are a delivery driver on your last order of the night', 'You are snowed in at a cabin in the woods', 'You keep hearing your name whispered in the hallway',
  'You are on Christmas Eve and the house is too quiet', 'You are at a slumber party telling scary stories', 'You are lost hiking and night is falling',
  'You are the new kid, alone in the school at night', 'You are farm-sitting and the animals went silent', 'You are taking a bath and the lights flicker',
  'You are cooking a late snack and the kitchen door creaks', 'You are on a video call and someone is behind you', 'You are visiting a village where everyone stays inside after dark',
  'You are recording a podcast about local legends',
];

const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

async function plan() {
  const rand = seeded(20261207);
  const lore = {};
  for (const c of [...ROSTER.nightmares, ...ROSTER.saviors]) lore[c.id] = (await import(`./characters/${c.id}.mjs`)).default().lore;
  const good = Object.entries(MATCHUPS).filter(([k]) => !HIDDEN.some((h) => k.split('/').includes(h)));
  const items = good.map(([k, m]) => ({ nightmare: k.split('/')[0], savior: k.split('/')[1], room: m.room }));
  // the rest: other pairs whose savior's power hits the nightmare's weakness, every nightmare used, rooms varied
  const nightmares = ROSTER.nightmares.map((c) => c.id).filter((id) => !HIDDEN.includes(id));
  const seen = new Set(items.map((i) => `${i.nightmare}/${i.savior}`));
  let k = 0;
  while (items.length < SITUATIONS.length && k < 500) {
    const n = nightmares[k % nightmares.length];
    const ok = compatibleSaviors(lore[n], Object.fromEntries(ROSTER.saviors.map((s) => [s.id, lore[s.id]]))).filter((s) => !HIDDEN.includes(s));
    const s = ok[Math.floor(rand() * ok.length)];
    if (s && !seen.has(`${n}/${s}`)) { seen.add(`${n}/${s}`); items.push({ nightmare: n, savior: s, room: ROOM_IDS[Math.floor(rand() * ROOM_IDS.length)] }); }
    k++;
  }
  // only ~37 different working pairs exist: the rest reuse a known good pair in another room (another situation too)
  for (let j = 0; items.length < SITUATIONS.length && j < good.length; j++) {
    const [key, m] = good[j];
    const room = ROOM_IDS.filter((r) => r !== m.room)[Math.floor(rand() * (ROOM_IDS.length - 1))];
    items.push({ nightmare: key.split('/')[0], savior: key.split('/')[1], room });
  }
  const order = SITUATIONS.map((_, i) => i).sort(() => rand() - 0.5);
  const out = items.slice(0, SITUATIONS.length).map((it, i) => ({ id: `p${String(i + 1).padStart(2, '0')}`, ...it, length: 60, situation: SITUATIONS[order[i]] }));
  await mkdir(DIR, { recursive: true });
  await writeFile(join(DIR, 'plan.json'), JSON.stringify(out, null, 1));
  console.log(`${out.length} planned`, out.map((o) => `${o.id} ${o.nightmare}/${o.savior} ${o.room}`).join(' | '));
}

const spendFile = join(DIR, 'spend.json');
const spent = async () => (existsSync(spendFile) ? JSON.parse(await readFile(spendFile, 'utf8')).usd : 0);

async function write(from, to) {
  const items = JSON.parse(await readFile(join(DIR, 'plan.json'), 'utf8')).slice(from, to);
  for (const it of items) {
    const file = join(DIR, `${it.id}.json`);
    if (existsSync(file)) { console.log(it.id, 'already written'); continue; }
    if ((await spent()) + 0.45 > POOL_CAP_USD) { console.log(`STOP: $${(await spent()).toFixed(3)} spent of the owner's $${POOL_CAP_USD}`); return; }
    const { rigs, rooms } = await loadAssets({ nightmare: it.nightmare, savior: it.savior, shots: [{ room: it.room }], hook: false });
    let w;
    try { w = await writeVideo({ nightmare: it.nightmare, savior: it.savior, length: 60, room: it.room, situation: it.situation, rigs, rooms, purpose: `nightmare-wheel pool ${it.id}` }); }
    catch (e) { console.log(it.id, 'FAILED', e.message); continue; }
    await writeFile(spendFile, JSON.stringify({ usd: Number(((await spent()) + w.costUsd).toFixed(4)) }));
    const okay = !w.problems.length && !w.fallback;
    await writeFile(join(DIR, okay ? `${it.id}.json` : `${it.id}.rejected.json`), JSON.stringify({ ...it, ok: okay, problems: w.problems, costUsd: w.costUsd, script: { ...w.script, hidden: HIDDEN } }, null, 1));
    console.log(it.id, it.nightmare, it.savior, okay ? 'OK' : `REJECTED ${w.problems.join('; ').slice(0, 200)}`, `$${w.costUsd}`, `total $${(await spent()).toFixed(3)}`);
  }
}

async function sql() {
  const plan = JSON.parse(await readFile(join(DIR, 'plan.json'), 'utf8'));
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const rows = [];
  for (const it of plan) {
    const f = join(DIR, `${it.id}.json`);
    if (!existsSync(f)) continue;
    const r = JSON.parse(await readFile(f, 'utf8'));
    rows.push(`(${q(it.id)}, ${q(it.nightmare)}, ${q(it.savior)}, ${q(it.room)}, ${q(it.situation)}, ${q(JSON.stringify(r.script))}::jsonb)`);
  }
  const text = `insert into public.nw_story_pool (id, nightmare, savior, room, situation, script) values\n${rows.join(',\n')}\non conflict (id) do update set nightmare = excluded.nightmare, savior = excluded.savior, room = excluded.room, situation = excluded.situation, script = excluded.script, active = true;\n`;
  await writeFile(join(DIR, 'pool.sql'), text);
  console.log(`${rows.length} rows -> pool.sql`);
}

const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'plan') await plan();
else if (cmd === 'write') await write(Number(a ?? 0), Number(b ?? 40));
else if (cmd === 'sql') await sql();
else console.log('plan | write <from> <to> | sql');

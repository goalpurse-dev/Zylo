// NIGHTMARE WHEEL writer: ONE Claude call writes the whole video as JSON, checkScript() validates it (structure, beat
// order, length, and the TWIST: a nightmare weakness tag used through a savior power tag), ONE repair round, then the
// pair's safe template twist (templates/<nightmare>__<savior>.json). Same model + caps as Scary Stories.
// Every paid call is appended to %TEMP%/nw-spend.log; a call that could pass the job's $3 cap is refused.
//   node scripts/nightmare-wheel/writer.mjs <nightmare> <savior> <60|90|120> [room] [out.json] ["your situation"]
import { appendFileSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { matchupOf } from './matchups.js';
export const ROOM_IDS = ['bedroom', 'bathroom', 'lakeside', 'living_room', 'kitchen', 'school_hallway', 'village_street', 'forest_cabin', 'stone_bridge', 'hospital_corridor', 'attic', 'barn'];
import { library } from './audio.mjs';
const SOUND_NAMES = Object.values(library().sounds).filter((s) => !['beds', 'music', 'hook'].includes(s.category)).map((s) => s.id);
import { spoken } from './compile.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
export const MODEL = 'claude-sonnet-5-5';
const PRICE = { input: 2.0, output: 10.0, cacheRead: 0.1, cacheWrite: 4.0 };
export const SPEND_LOG = join(tmpdir(), 'nw-spend.log');
export const CAP_USD = 3;
const WORST_CALL_USD = 0.45; // 32k output tokens at most + the prompt

export function spentSoFar() {
  if (!existsSync(SPEND_LOG)) return 0;
  return readFileSync(SPEND_LOG, 'utf8').split(/\r?\n/).filter(Boolean).reduce((s, l) => s + (Number(/\$([\d.]+)/.exec(l)?.[1]) || 0), 0);
}
const costOf = (u) => ((u.input_tokens ?? 0) * PRICE.input + (u.output_tokens ?? 0) * PRICE.output + (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite) / 1e6;

const WORDS = { 60: [125, 145], 90: [210, 230], 120: [295, 315] }; // measured 2026-12-04: 110 words -> 52 s, 250 -> 100.6 s (~0.35 s per word + ~14 s hook and pauses)
const INSERTS = {
  clock: '{ kind:"clock", time:"3:12", ampm:"AM" }', phone_call: '{ kind:"phone_call", from:"UNKNOWN", sub }', texts: '{ kind:"texts", name, msgs:[["NAME"|"me", "text"]], every:0.6 }',
  lock: '{ kind:"lock", time, date, from, text }', tv_static: '{ kind:"tv_static", text (news ticker, optional) }', note: '{ kind:"note", text }', book: '{ kind:"book", title, text }', chat: '{ kind:"chat", name, msgs }',
};

const SYSTEM = `You write ONE short vertical horror video for a fixed 2D cut-out puppet engine: "NIGHTMARE WHEEL".
The hook (two spinning card wheels: one picks the NIGHTMARE that hunts you, the other the SAVIOR that saves you, then VS) is already made by code. You write the STORY after it.

VOICE: second person ("you"), present tense, very short punchy sentences, lots of 1-4 word lines. Never "I". One narration line per shot (max 14 words).
Mark key words for the captions: [word] = red (the nightmare side), {word} = blue (the savior side). 1-2 marked words per line at most.

BEATS, always in this order (each shot has "beat"):
 1. A time stamp + a normal situation that fits the nightmare's lore ("It's 3:12.").
 2. A small wrong detail -> the nightmare arrives. Its RULE is told clearly. Its name reveal shot has "reveal":"nightmare".
 3. Escalation: you're trapped, it gets closer, ONE near-miss.
 4. The savior arrives: "reveal":"savior" on its reveal shot. Its RULE is told.
 5. THE TWIST (the most important part): the savior's power exploits the nightmare's WEAKNESS. Clever, it follows from the two rules; not just a fight. The savior must ACT on screen in beat 5.
 6. Aftermath + a short creepy end sting (the phone lights up, the mirror fogs, a wet footprint ...).

ANSWER WITH ONE JSON OBJECT, nothing else:
{
 "title": "3-5 WORDS", "room": room id, "twist": "one sentence: how the power exploits the weakness",
 "twist_tags": { "weakness": one of the nightmare's weak_tags, "power": one of the savior's power_tags },
 "hook_question": "max 6 words, e.g. DO YOU MAKE IT TO [MORNING]?", "question": "end card question, max 7 words",
 "shots": [ {
   "beat": 1-6, "say": "narration line", "min": seconds (optional, hold a short line longer),
   "insert": an INSERT SCREEN instead of the room (optional),
   "room": room id (scene shots), "cam": { "preset": "wide"|"medium"|"close"|"xclose"|"low"|"ots"|"pov"|"mirror_close", "on": anchor or character id, "move": "push"|"pull"|"pan"|"whip"|"follow" (optional), "to": anchor (for pan/whip), "dutch": true (ONLY on a panic beat: scream, chase, attack; a small tilt) },
   "props": { prop: state } (state at the shot start), "events": [{ "t": seconds into the shot, "prop", "state" }], "lights": { light id: "on"|"off"|"flicker" },
   "cast": [ { "id": character id, "at": anchor, "in": a glass prop (only for reflection-dwellers), "face": "left"|"right"|"camera"|"away", "view": "front"|"side"|"back"|"q3" (q3 = "you" only), "dx": offset px,
     "do": [ step, step ... ] } ],
   "reveal": "nightmare"|"savior", "trans": "flash_white"|"flash_red"|"glitch"|"fade",
   "sfx": [[sound, seconds into the shot, gain 0.1-0.9]],
   "fx": { "shake": 1-5, "dark": 0-0.4, "shards": glass prop, "shardsAt": s, "fog_text": { glass prop: "TEXT" }, "particles": ["rain"|"drips"|"mist"|"dust"], "cctv": true }
 } ]
}
A "do" STEP is one of:
 { "a": action name, "t": start s, "speed", "intensity" 0-1, "dur", "target": character/anchor }   (a named action of that character)
 { "b": behaviour, "t", "target", "to", "style", "dur", "prop", "state", "what" }   behaviours: approach(target|to, style "stalk"|"rush"), flee(to), hide(to), reveal(to), stalk(target), circle(target), pounce(target), grab(target), drag(target, to), throw(what, to), fall, get_up, freeze, crawl, point_at(target), speak, use_prop(prop, state), look_at(target), petrify(target)
 { "pose": { joint: degrees }, "swaps": { "eyes"|"mouth"|"brows"|"handR"|"handL": name }, "t", "dur" }   a raw key pose (joints: torso neck head armUR armLR handR armUL armLL handL legUR legLR footR legUL legLL footL; + means raise/bend; limits are enforced)
Steps run in order (or at "t"). Unknown names fall back to something safe, so prefer the listed ones.
Swaps: eyes open|wide|narrow|closed|glow, mouth closed|open|scream|grin|smile|frown|talkA|talkB|talkC, brows calm|worried|angry|raised, hands open|fist|point|claw|grip.
INSERT SCREENS (cheap, reliable, use 2-4 of them): ${Object.entries(INSERTS).map(([k, v]) => `${k} ${v}`).join('; ')}.
SOUNDS: ${SOUND_NAMES.join(', ')}.

RULES
- Use ONLY the characters, anchors, props, states and actions you are given. "you" is always in the cast list of the scenes you are in.
- A reflection-dweller (tag "reflection") is ALWAYS cast with "in": a glass prop; it never stands in the room. Glitch it between glasses by changing "in".
- A water-dweller stands at a water anchor (only head + shoulders show).
- Shots are 1.5-4 s: one line each. Cut often. Use close-ups on faces for fear, wide shots for space, push-ins on reveals.
- Every scene shot over 1.5 s has someone in it (an empty room shot only on purpose, max 1.5 s). Never the same insert screen twice in a row.
- Vary it: do not reuse the obvious room/time/situation/sting if the user gives a situation; the user's situation always wins.`;

function charBrief(rig) {
  const L = rig.lore;
  const own = Object.keys(rig.actions).filter((a) => !['idle', 'move', 'run'].includes(a));
  return { id: rig.id, name: rig.name, role: rig.role, rule: L.rule, weakness: L.weakness, powers: L.powers, limits: L.limits, home: L.home, weak_tags: L.weak_tags, power_tags: L.power_tags, tags: L.tags, gait: rig.motion?.gait, views: Object.keys(rig.views), actions: own };
}
function roomBrief(room) {
  return { id: room.id, name: room.name, anchors: Object.fromEntries(Object.entries(room.anchors).map(([k, a]) => [k, [a.note, a.water ? 'water' : null, a.prop ? `prop ${a.prop}` : null].filter(Boolean).join(', ') || 'spot'])), props: Object.fromEntries(Object.entries(room.props).map(([k, p]) => [k, `${Object.keys(p.states).join('|')}${p.glass ? ' (GLASS)' : ''}`])), lights: room.lights.map((l) => l.id) };
}

/** the validator: -> problems[] (empty = good) */
export function checkScript(s, { rigs, rooms, nightmare, savior, length }) {
  const P = [];
  if (!s || typeof s !== 'object' || !Array.isArray(s.shots)) return ['not a JSON object with "shots"'];
  if (s.shots.length < 8) P.push(`only ${s.shots.length} shots; write 12-30`);
  const beats = s.shots.map((x) => x.beat);
  for (let i = 1; i < beats.length; i++) if (beats[i] < beats[i - 1]) { P.push(`beats go back (${beats[i - 1]} -> ${beats[i]} at shot ${i})`); break; }
  for (const b of [1, 2, 3, 4, 5, 6]) if (!beats.includes(b)) P.push(`beat ${b} is missing`);
  const words = s.shots.reduce((n, x) => n + spoken(x.say).split(' ').filter(Boolean).length, 0);
  const [lo, hi] = WORDS[length] ?? WORDS[60];
  if (words < lo || words > hi) P.push(`${words} spoken words; a ${length} s video needs ${lo}-${hi}`);
  s.shots.forEach((x, i) => { if (spoken(x.say).split(' ').length > 15) P.push(`shot ${i}: line too long (max 14 words)`); if (!x.insert && !rooms[x.room]) P.push(`shot ${i}: room "${x.room}" does not exist`); for (const c of x.cast ?? []) if (!rigs[c.id]) P.push(`shot ${i}: unknown character ${c.id}`); });
  if (!s.shots.some((x) => x.reveal === 'nightmare')) P.push('no "reveal":"nightmare" shot');
  if (!s.shots.some((x) => x.reveal === 'savior')) P.push('no "reveal":"savior" shot');
  // THE TWIST: a nightmare weakness tag through a savior power tag, and the savior acts in beat 5
  const wt = s.twist_tags?.weakness, pt = s.twist_tags?.power;
  if (!rigs[nightmare].lore.weak_tags?.includes(wt)) P.push(`twist_tags.weakness "${wt}" is not one of ${nightmare}'s weak_tags ${JSON.stringify(rigs[nightmare].lore.weak_tags)}`);
  if (!rigs[savior].lore.power_tags?.includes(pt)) P.push(`twist_tags.power "${pt}" is not one of ${savior}'s power_tags ${JSON.stringify(rigs[savior].lore.power_tags)}`);
  if (!s.shots.some((x) => x.beat === 5 && (x.cast ?? []).some((c) => c.id === savior && (c.do ?? []).length))) P.push(`the savior (${savior}) does nothing on screen in beat 5`);
  if (!s.twist || s.twist.length < 20) P.push('no "twist" sentence');
  const refl = rigs[nightmare].lore.tags.includes('reflection');
  if (refl) s.shots.forEach((x, i) => { for (const c of x.cast ?? []) if (c.id === nightmare && !c.in) P.push(`shot ${i}: ${nightmare} lives in reflections; cast it with "in": a glass prop`); });
  return P;
}

function parse(text) { const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0 || b <= a) throw new Error('no JSON'); return JSON.parse(text.slice(a, b + 1)); }

async function client() {
  const req = createRequire(join(root, 'scripts/horror-template/package.json'));
  const Anthropic = (await import(pathToFileURL(req.resolve('@anthropic-ai/sdk')).href)).default;
  // (round 5) on the Fly worker the key comes from the environment; on the laptop from .env.local
  if (process.env.ANTHROPIC_API_KEY) return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^['"]|['"]$/g, '')]; }));
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
}

/** write (1 call + at most 1 repair). -> { script, problems, usage, costUsd, calls, fallback } */
export async function writeVideo({ nightmare, savior, length = 60, room = null, situation = null, rigs, rooms, purpose = 'nightmare-wheel writer', previous = null, fixes = null }) {
  const hint = matchupOf(nightmare, savior);
  const pick = room ?? hint?.room;
  const usable = Object.fromEntries(Object.entries(rooms).filter(([id]) => !pick || id === pick || Object.keys(rooms).length <= 3));
  const user = JSON.stringify({
    length_seconds: length, story_words: WORDS[length], nightmare: charBrief(rigs[nightmare]), savior: charBrief(rigs[savior]), you: charBrief(rigs.you),
    rooms: Object.values(usable).map(roomBrief), suggested_room: pick, matchup_hint: hint, users_situation: situation,
  });
  const api = await client();
  const messages = [{ role: 'user', content: `Write the video.\n${user}` }];
  // the stills review: the customer's fix per scene (scene = shot index) on the script they saw; only that changes
  if (previous && fixes && Object.keys(fixes).length) {
    const asks = Object.entries(fixes).map(([k, v]) => `- scene ${k}: ${String(v).slice(0, 300)}`).join('\n');
    messages.push({ role: 'assistant', content: JSON.stringify(previous) }, { role: 'user', content: `The customer looked at the stills and asks for these changes (scene number = shot index from 0). Change only what they ask, keep everything else the same, and answer with the whole JSON:\n${asks}` });
  }
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  let script = null, problems = ['not written'], calls = 0;
  for (let round = 0; round < 2 && problems.length; round++) {
    if (spentSoFar() + WORST_CALL_USD > CAP_USD) throw new Error(`SPEND CAP: $${spentSoFar().toFixed(3)} spent of $${CAP_USD}; ask the owner before another paid call.`);
    calls++;
    const msg = await api.beta.messages.stream({
      model: MODEL, max_tokens: 32000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      thinking: { type: 'adaptive' }, output_config: { effort: 'medium' },
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral', ttl: '1h' } }], messages,
    }).finalMessage();
    const cost = costOf(msg.usage ?? {});
    for (const k of Object.keys(usage)) usage[k] += msg.usage?.[k] ?? 0;
    appendFileSync(SPEND_LOG, `${new Date().toISOString()} ${purpose} round ${round + 1} ${MODEL} in=${msg.usage?.input_tokens} out=${msg.usage?.output_tokens} cacheW=${msg.usage?.cache_creation_input_tokens} cacheR=${msg.usage?.cache_read_input_tokens} $${cost.toFixed(4)}\n`);
    const text = msg.content.filter((c) => c.type === 'text').map((c) => c.text).join('');
    try { script = parse(text); problems = checkScript(script, { rigs, rooms, nightmare, savior, length }); } catch (e) { problems = [`broken JSON: ${e.message}`]; }
    if (problems.length) messages.push({ role: 'assistant', content: text }, { role: 'user', content: `Fix these problems and answer with the whole corrected JSON:\n- ${problems.join('\n- ')}` });
  }
  let fallback = false;
  if (problems.length) {
    const tpl = join(here, 'templates', `${nightmare}__${savior}.json`);
    if (existsSync(tpl)) { script = JSON.parse(readFileSync(tpl, 'utf8')); fallback = true; }
  }
  return { script: { ...script, nightmare, savior }, problems, usage, costUsd: Number(costOf(usage).toFixed(4)), calls, fallback };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [nightmare, savior, len = '60', room, out, situation] = process.argv.slice(2);
  const { loadAssets } = await import('./render.mjs');
  const allRooms = ROOM_IDS;
  const { rigs, rooms } = await loadAssets({ nightmare, savior, room: null, shots: allRooms.map((r) => ({ room: r })) });
  const t0 = Date.now();
  const r = await writeVideo({ nightmare, savior, length: Number(len), room: room && room !== '-' ? room : null, situation, rigs, rooms });
  const file = resolve(out ?? join(root, 'artifacts/nightmare-wheel/scripts', `${nightmare}__${savior}_${len}.json`));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ ...r.script, _meta: { costUsd: r.costUsd, usage: r.usage, calls: r.calls, problems: r.problems, fallback: r.fallback, seconds: (Date.now() - t0) / 1000 } }, null, 1));
  console.log(JSON.stringify({ costUsd: r.costUsd, calls: r.calls, problems: r.problems, fallback: r.fallback, spentTotal: spentSoFar().toFixed(4), seconds: (Date.now() - t0) / 1000 }));
  console.log(file);
}

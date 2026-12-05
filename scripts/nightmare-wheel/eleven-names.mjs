// NIGHTMARE WHEEL: the whispered card names (owner 2026-12-05 round 4: ElevenLabs for EVERY character, made once and
// cached; "a little louder and faster" than the A/B test). eleven_v3 with a [whispers] tag and lightly stretched
// spelling, then the chain (audio.mjs whisperChain, no LPC step since it is already a whisper, tempo 0.86 instead of
// 0.72) -> audio/names/<id>_<role>.wav (role = nightmare | savior; a character on both wheels gets both).
// Raw ElevenLabs takes are cached in %TEMP%/nw-eleven-<id>[-<role>].mp3 so re-processing never pays twice.
//   node eleven-names.mjs          make the missing names (paid, logged in %TEMP%/nw-spend.log, capped)
//   node eleven-names.mjs --dry    list what would be made and the estimated cost
import { readFileSync, existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO, decode, wav, whisperChain, logSpend } from './audio.mjs';
import { ROSTER } from './hook.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CAP = 0.5, USD_PER_CHAR = 0.0003; // conservative per-character price (logged per call); round 4 cap is $1 total
const VOICE = { nightmare: 'kIGjGXPDMVeeNzyvQ4hG', savior: 'pFZP5JQG7iQjIQuC4Bku' }; // Tony Smyles (whispery) / Lily (velvety)
export const NAME_TEMPO = 0.86;

// how each card name is whispered (spelling steers the pronunciation; light stretch only)
const SAY = {
  krampus: 'Kraaaammpusss...', rougarou: 'Wehhrr... woooolf...', baba_yaga: 'Baaabaaa... Yaaagaaa...', // A/B takes (cached)
  bloody_mary: 'Bloody... Maaary...', la_llorona: 'La... Yoh-rohh-na...', kuchisake_onna: 'Koo-chee-sah-keh... ohnna...',
  dullahan: 'Headless... Horrsemann...', naekki: 'Nakk-kee...', jersey_devil: 'Jersey... Devvil...', el_cuco: 'El... Koo-koh...',
  strigoi: 'Vaaampire...', chupacabra: 'Choo-pa... cahh-bra...', mummy: 'Mummmy...',
  medusa: 'Meh-doooo-sa...', tonttu: 'Tont-tooo...', domovoi: 'Domo... voyyy...', baku: 'Bahh... koo...', golem: 'Gohh... lem...',
  cerberus: 'Serrr... berus...', kitsune: 'Kit-soo... neh...', gargoyle: 'Garrr... goyle...', death: 'Deaaath...',
};

// (owner 2026-12-05 round 5) these 11 were "way too quiet and slow": new takes with tight spelling, no stretch
// (tempo 1.0) and the pitch step keeps the tempo (before, the 0.8 pitch-down also slowed them to 0.8x)
const V2 = {
  rougarou: 'Werewolf.', dullahan: 'Headless Horseman.', naekki: 'Nack-ee.', jersey_devil: 'Jersey Devil.', el_cuco: 'El Coo-co.',
  strigoi: 'Vampire.', chupacabra: 'Chupacabra.', mummy: 'Mummy.', la_llorona: 'La Yorona.', kuchisake_onna: 'Kuchisake-onna.',
  death: 'Death.',
};
export const nameFile = (id, role) => join(AUDIO, 'names', `${id}_${role}.wav`);

const jobs = [];
for (const [list, role] of [['nightmares', 'nightmare'], ['saviors', 'savior']]) {
  for (const c of ROSTER[list]) {
    const dual = ROSTER.nightmares.some((x) => x.id === c.id) && ROSTER.saviors.some((x) => x.id === c.id);
    const v2 = V2[c.id];
    const raw = join(tmpdir(), `nw-eleven-${c.id}${dual ? '-' + role : ''}${v2 ? '-v2' : ''}.mp3`);
    jobs.push({ id: c.id, role, text: `[whispers] ${v2 ?? SAY[c.id] ?? c.name + '...'}`, raw, out: nameFile(c.id, role), fast: Boolean(v2) });
  }
}
const toBuy = jobs.filter((j) => !existsSync(j.raw));
const estimate = toBuy.reduce((n, j) => n + j.text.length, 0) * USD_PER_CHAR;
console.log(`${jobs.length} names, ${toBuy.length} to buy, estimate $${estimate.toFixed(3)} (cap $${CAP})`);
if (process.argv.includes('--dry')) { for (const j of toBuy) console.log(' ', j.id, j.role, j.text); process.exit(0); }
if (estimate > CAP) throw new Error(`estimate $${estimate.toFixed(3)} over the $${CAP} cap`);

const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const KEY = env.ELEVENLABS_API_KEY ?? env.ELEVENLABS_KEY;
await mkdir(join(AUDIO, 'names'), { recursive: true });
let spent = 0;
for (const j of jobs) {
  if (!existsSync(j.raw)) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE[j.role]}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: j.text, model_id: 'eleven_v3', voice_settings: { stability: 0.5, similarity_boost: 0.75 } }) });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const chars = Number(r.headers.get('x-character-count') ?? j.text.length);
    const usd = chars * USD_PER_CHAR; spent += usd;
    await logSpend(`elevenlabs whisper name ${j.id} ${j.role} (${chars} chars, eleven_v3)`, usd);
    await writeFile(j.raw, Buffer.from(await r.arrayBuffer()));
  }
  if (existsSync(j.out) && !process.argv.includes('--rechain')) continue;
  await writeFile(j.out, wav(await whisperChain(decode(j.raw), j.role, j.fast ? { alreadyWhisper: true, tempo: 1, keepTempo: true } : { alreadyWhisper: true, tempo: NAME_TEMPO })));
  console.log(j.out);
}
console.log(`ElevenLabs spend this run: $${spent.toFixed(4)}`);

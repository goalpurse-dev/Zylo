// NIGHTMARE WHEEL: the ElevenLabs side of the whispered-name A/B test (owner 2026-12-05: max $0.50 of ElevenLabs, ONLY
// for this test, 3 names). eleven_v3 with a [whispers] tag and stretched spelling, then the same chain as the free
// version (audio.mjs whisperChain, without the LPC step since it is already a whisper) -> audio/names/<id>_name_eleven.wav
import { readFileSync, existsSync } from 'node:fs';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO, decode, wav, whisperChain, logSpend } from './audio.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const KEY = env.ELEVENLABS_API_KEY ?? env.ELEVENLABS_KEY;
const CAP = 0.5, USD_PER_CHAR = 0.0003; // conservative per-character price (logged per call)
const VOICE = { nightmare: 'kIGjGXPDMVeeNzyvQ4hG', savior: 'pFZP5JQG7iQjIQuC4Bku' }; // Tony Smyles (whispery) / Lily (velvety)
const NAMES = [['krampus', '[whispers] Kraaaammpusss...', 'nightmare'], ['rougarou', '[whispers] Wehhrr... woooolf...', 'nightmare'], ['baba_yaga', '[whispers] Baaabaaa... Yaaagaaa...', 'savior']];

const total = NAMES.reduce((n, [, t]) => n + t.length, 0);
if (total * USD_PER_CHAR > CAP) throw new Error(`estimate $${(total * USD_PER_CHAR).toFixed(3)} over the $${CAP} cap`);
await mkdir(join(AUDIO, 'names'), { recursive: true });
let spent = 0;
for (const [id, text, role] of NAMES) {
  const out = join(AUDIO, 'names', `${id}_name_eleven.wav`);
  if (existsSync(out)) { console.log('cached', out); continue; }
  const raw = join(tmpdir(), `nw-eleven-${id}.mp3`);
  if (!existsSync(raw)) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE[role]}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ text, model_id: 'eleven_v3', voice_settings: { stability: 0.5, similarity_boost: 0.75 } }) });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const chars = Number(r.headers.get('x-character-count') ?? text.length);
    const usd = chars * USD_PER_CHAR; spent += usd;
    await logSpend(`elevenlabs whisper name ${id} (${chars} chars, eleven_v3)`, usd);
    await writeFile(raw, Buffer.from(await r.arrayBuffer()));
  }
  await writeFile(out, wav(await whisperChain(decode(raw), role, { alreadyWhisper: true })));
  console.log(out);
}
console.log(`ElevenLabs spend this run: $${spent.toFixed(4)}`);

// NIGHTMARE WHEEL: ElevenLabs narration (owner 2026-12-05 round 5: voice comparison; Kokoro stays the default).
// Same line objects as free-voice.mjs freeVoicePaths -> Map(line -> wav path). Every take is cached in
// %TEMP%/nw-eleven-tts/<hash>.mp3 (made once), every paid call is logged in %TEMP%/nw-spend.log.
//   narrator spec: { engine: 'eleven', voice: '<voice id>', model?: 'eleven_multilingual_v2', speed?: 1.05 }
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { logSpend } from './audio.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = join(tmpdir(), 'nw-eleven-tts');
export const USD_PER_CHAR = { eleven_multilingual_v2: 0.0003, eleven_flash_v2_5: 0.00015, eleven_v3: 0.0003 }; // conservative
export const VOICES = {
  chad: { id: 'f14l8F7DkFcg4k5lUY2f', label: 'Chad - Horror Narrator (deep, calm, slight rasp)' },
  margot: { id: 'wnTuHlYPeBBHc2J3vMbA', label: 'Margot - Storyteller (quiet, intimate)' },
};
let KEY = null;
const key = () => {
  if (KEY) return KEY;
  if (process.env.ELEVENLABS_API_KEY) return (KEY = process.env.ELEVENLABS_API_KEY);
  const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
  return (KEY = process.env.ELEVENLABS_API_KEY ?? env.ELEVENLABS_API_KEY ?? env.ELEVENLABS_KEY);
};
const textOf = (line) => line.chunks.map((c) => c[1]).join(' ').trim();

/** the narration cost of these lines (chars x price), without calling anything */
export function estimate(lines, spec) {
  const chars = lines.reduce((n, l) => n + textOf(l).length, 0);
  return { chars, usd: chars * (USD_PER_CHAR[spec.model ?? 'eleven_multilingual_v2'] ?? 0.0003) };
}

export async function elevenVoicePaths(lines, spec, { cap = 1.0, label = 'nightmare-wheel narration' } = {}) {
  const model = spec.model ?? 'eleven_multilingual_v2';
  const voiceId = VOICES[spec.voice]?.id ?? spec.voice;
  await mkdir(CACHE, { recursive: true });
  const out = new Map();
  const todo = lines.map((l) => {
    const text = textOf(l);
    const h = createHash('sha1').update(`${voiceId}|${model}|${spec.speed ?? 1.05}|${text}`).digest('hex').slice(0, 16);
    return { l, text, mp3: join(CACHE, `${h}.mp3`), wav: join(CACHE, `${h}.wav`) };
  });
  const toBuy = todo.filter((j) => !existsSync(j.mp3));
  const est = toBuy.reduce((n, j) => n + j.text.length, 0) * (USD_PER_CHAR[model] ?? 0.0003);
  if (est > cap) throw new Error(`ElevenLabs narration estimate $${est.toFixed(3)} is over the $${cap} cap`);
  for (const j of todo) {
    if (!existsSync(j.mp3)) {
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
        method: 'POST', headers: { 'xi-api-key': key(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: j.text, model_id: model, voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: spec.speed ?? 1.05 } }),
      });
      if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 300)}`);
      const chars = Number(r.headers.get('x-character-count') ?? j.text.length);
      await logSpend(`${label} ${spec.voice} (${chars} chars, ${model})`, chars * (USD_PER_CHAR[model] ?? 0.0003));
      await writeFile(j.mp3, Buffer.from(await r.arrayBuffer()));
    }
    if (!existsSync(j.wav)) {
      const c = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', j.mp3, '-ar', '24000', '-ac', '1', j.wav], { windowsHide: true });
      if (c.status !== 0) throw new Error(String(c.stderr));
    }
    out.set(j.l, j.wav);
  }
  return out;
}

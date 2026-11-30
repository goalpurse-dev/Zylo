import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { speechText } from './episode.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const directory = join(root, 'artifacts/horror-template/pov-audio-pack');

export const characterVoices = {
  GUARD: '6WwXjDDEMyNmFG95zycZ',
  'AT YOUR DOOR': '8dEUmyPMdDdK91vboYih',
};

const effects = [
  ['door-knock', 1.2, 'One sudden forceful fist bang on a heavy closed apartment door, short hollow wooden resonance and a brief metallic latch rattle. Close interior perspective. No voice or music.'],
  ['face-hit', 1.15, 'A sharp horror jump-scare accent, immediate dry scrape and deep cinematic impact, short dark decay. Single hit, no melody or voice.'],
  ['stair-step', 0.8, 'One heavy shoe step hitting a concrete apartment stair, a crisp toe and heel together with a short stairwell echo. One footfall only.'],
  ['lobby-hinge', 1.5, 'Old apartment lobby door closer, short hinge squeal followed by a soft mechanical latch catch. No voice or music.'],
  ['light-cut', 1.25, 'Flickering fluorescent hallway light buzzing for a moment, then one hard electrical click and total silence. No voice.'],
  ['courtyard-rain', 3.0, 'Steady night rain on wet courtyard concrete and a window sill, neutral close texture, no thunder, no people, no music. Smooth seamless loop.'],
  ['heartbeat', 1.05, 'Single close muted human heartbeat, one distinct double thud with deep bass and short decay. No music, breath or voice.'],
];

export function packPath(name) {
  return join(directory, `${name}.mp3`);
}

async function generatePack() {
  const key = process.env.ELEVENLABS_KEY
    ?? parseEnv(await readFile(join(root, '.env.local'), 'utf8')).ELEVENLABS_KEY;
  if (!key) throw new Error('ElevenLabs key is missing.');

  const { speech } = await import(process.env.ZYVO_HORROR_PART === '2' ? './part2-episode.mjs' : './episode.mjs');
  const dialogue = speech.filter(({ speaker }) => speaker);
  const seconds = effects.reduce((total, [, duration]) => total + duration, 0);
  const characters = dialogue.reduce((total, line) => total + speechText(line).length, 0);
  if (seconds > 11 || characters > 120) throw new Error('The audio pack exceeds its generation budget.');
  await mkdir(directory, { recursive: true });

  let credits = 0;
  async function generate(name, endpoint, body) {
    const path = packPath(name);
    if ((await stat(path).catch(() => undefined))?.size) return;
    const response = await fetch(`https://api.elevenlabs.io/v1/${endpoint}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`${name}: ElevenLabs returned ${response.status} (${error.detail?.status ?? 'unknown'}). Credits reported so far: ${credits}.`);
    }
    await writeFile(path, Buffer.from(await response.arrayBuffer()));
    const cost = Number(response.headers.get('character-cost') ?? 0);
    credits += cost;
    console.log(`${name}: ${cost} credits`);
  }

  for (const [name, duration, text] of effects) {
    await generate(name, 'sound-generation', {
      text,
      duration_seconds: duration,
      model_id: 'eleven_text_to_sound_v2',
      loop: name === 'courtyard-rain',
    });
  }
  for (const line of dialogue) {
    await generate(line.audio, `text-to-speech/${characterVoices[line.speaker]}`, {
      text: speechText(line),
      model_id: 'eleven_flash_v2_5',
      voice_settings: { stability: line.speaker === 'GUARD' ? 0.64 : 0.35, similarity_boost: 0.75 },
    });
  }
  console.log(JSON.stringify({ effects: effects.length, seconds, characters, credits }));
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) await generatePack();

import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { narratorVoice, speechText } from './episode.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cache = join(root, 'artifacts/horror-template/ray');
const model = 'eleven_flash_v2_5';
const characterBudget = 850;

export function rayPath(line) {
  const hash = createHash('sha256').update(JSON.stringify([narratorVoice, model, speechText(line)])).digest('hex');
  return join(cache, `${hash}.mp3`);
}

async function generateNarration() {
  const { speech } = await import(process.env.ZYVO_HORROR_PART === '2' ? './part2-episode.mjs' : './episode.mjs');
  const lines = speech.filter(({ speaker }) => !speaker);
  const characters = lines.reduce((total, line) => total + speechText(line).length, 0);
  if (characters > characterBudget) throw new Error(`Narration has ${characters} characters and exceeds the ${characterBudget}-character budget.`);
  const key = process.env.ELEVENLABS_KEY
    ?? parseEnv(await readFile(join(root, '.env.local'), 'utf8')).ELEVENLABS_KEY;
  if (!key) throw new Error('ElevenLabs key is missing.');
  await mkdir(cache, { recursive: true });

  let credits = 0;
  let generated = 0;
  for (const line of lines) {
    const target = rayPath(line);
    if ((await stat(target).catch(() => undefined))?.size) continue;
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${narratorVoice}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ text: speechText(line), model_id: model }),
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`ElevenLabs returned ${response.status} (${error.detail?.status ?? 'unknown'}). Generated ${generated} lines with ${credits} reported credits before stopping.`);
    }
    await writeFile(target, Buffer.from(await response.arrayBuffer()));
    credits += Number(response.headers.get('character-cost') ?? 0);
    generated++;
  }
  console.log(JSON.stringify({ characters, generated, credits }));
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) await generateNarration();

// FREE VOICES for The Witness (owner 2026-12-02: "don't use ElevenLabs for this one, use free"): every line, narrator
// and characters, from the local Kokoro model (kokoro.py). Cached by voice + speed + text. A line longer than its slot
// is remade a little faster (up to 1.3x) so it always fits.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { speechText } from './episode.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const cache = join(process.env.SCARY_CACHE ?? join(root, 'artifacts/horror-template'), 'kokoro');
const models = resolve(process.env.ZYVO_KOKORO_DIR ?? join(root, '../Zylo-threejs/reference/blocky-worlds/threejs/tts'));

export const FREE_VOICES = {
  narrator: { voice: 'am_michael', speed: 1.0 },
  GUARD: { voice: 'bm_george', speed: 1.05 },
  'AT YOUR DOOR': { voice: 'am_fenrir', speed: 0.86 },
  'ON THE PHONE': { voice: 'am_fenrir', speed: 0.86 },
  DISPATCH: { voice: 'bf_emma', speed: 1.08 },
};

const keyOf = (voice, speed, text) => createHash('sha256').update(JSON.stringify([voice, speed, text])).digest('hex').slice(0, 24);

function run(jobs) {
  const file = join(cache, `jobs-${process.pid}.json`);
  return writeFile(file, JSON.stringify(jobs)).then(() => {
    const r = spawnSync(process.env.PYTHON ?? 'python', [join(here, 'kokoro.py'), file, models], { windowsHide: true, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`Kokoro failed: ${r.stderr}`);
    return JSON.parse(r.stdout.trim().split('\n').at(-1));
  });
}

/** every line's wav path (made if missing), each fitting its slot; `stretch` = how much a speaker filter lengthens it */
export async function freeVoicePaths(speech, stretch = {}, cast = {}) {
  await mkdir(cache, { recursive: true });
  const paths = new Map();
  let pending = speech.map((line) => ({ line, factor: 1 }));
  for (let round = 0; pending.length && round < 4; round++) {
    const jobs = pending.map(({ line, factor }) => {
      const who = cast[line.speaker ?? 'narrator'] ?? FREE_VOICES[line.speaker ?? 'narrator'] ?? FREE_VOICES.narrator;
      const speed = Math.round(who.speed * factor * 100) / 100;
      const text = speechText(line);
      return { line, factor, job: { text, voice: who.voice, speed, out: join(cache, `${keyOf(who.voice, speed, text)}.wav`) } };
    });
    const lengths = await run(jobs.map((j) => j.job));
    pending = [];
    for (const { line, factor, job } of jobs) {
      const seconds = lengths[job.out] * (stretch[line.speaker] ?? 1);
      if (seconds > line.length && factor < 1.3) pending.push({ line, factor: factor + 0.1 });
      else paths.set(line, job.out);
    }
  }
  return paths;
}

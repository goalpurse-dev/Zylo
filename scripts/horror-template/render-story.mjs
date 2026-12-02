// THE STORY ENGINE: voices a story (free local Kokoro), times it (timeline.mjs), mixes the sound and records every
// frame of story-page.js in headless Chrome. $0: no paid call anywhere.
//   node scripts/horror-template/render-story.mjs <story id> [out.mp4] [frames a:b,c:d]
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { freeVoicePaths } from './free-voice.mjs';
import { ONE_SHOTS, bed } from './sfx.mjs';
import { VILLAIN_PRESETS, villainize } from './villain-voice.mjs';
import { buildTimeline } from './timeline.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
// <id> renders a standalone story; <id>@<n> renders episode n of a series (stories/<id>.mjs with `episodes`)
const [id, partArg] = (process.argv[2] ?? '').split('@');
if (!id) throw new Error('Give a story id (scripts/horror-template/stories/<id>.mjs), or <id>@<episode>.');
const { story: whole } = await import(`./stories/${id}.mjs`);
const part = partArg ? Number(partArg) : null;
if (whole.episodes && !part) throw new Error(`${id} is a series: render ${id}@1 to ${id}@${whole.episodes.length}.`);
const story = part ? { ...whole, ...whole.episodes[part - 1], part, parts: whole.episodes.length } : whole;
if (part && !whole.episodes[part - 1]) throw new Error(`${id} has no episode ${part}.`);
const output = resolve(process.argv[3] ?? join(root, 'artifacts/horror-template/stories', part ? `${id}-part-${part}.mp4` : `${id}.mp4`));
const selected = process.argv[4]?.split(',').map((r) => r.split(':').map(Number));
const fps = 24;
const rate = 48000;

// 1. the voices: one line per spoken beat, cast from the story. A cast member with `villain: true` is the owner's
//    picked villain (villain-voice.mjs preset A, 2026-12-03): deep, slow, whispered, breathing, close.
const lines = story.beats.map((b, i) => (b.say ? { i, speaker: b.speaker, length: 99, chunks: [[0, b.say]] } : null)).filter(Boolean);
const VILLAIN = VILLAIN_PRESETS.A;
const cast = Object.fromEntries(Object.entries(story.voices ?? {}).map(([k, v]) => [k, v.villain ? { voice: VILLAIN.voice, speed: VILLAIN.speed } : v]));
const takes = await freeVoicePaths(lines, {}, cast);
const villainDir = join(root, 'artifacts/horror-template/villain-cache');
await mkdir(villainDir, { recursive: true });
const paths = new Map();
for (const line of lines) {
  const take = takes.get(line);
  if (!story.voices?.[line.speaker]?.villain) { paths.set(line, take); continue; }
  const out = join(villainDir, `A-${basename(take)}`);
  if (!existsSync(out)) villainize(take, out, VILLAIN);
  paths.set(line, out);
}
const probe = (file) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim());
const lengths = new Map();
for (const line of lines) {
  const pitch = story.voices?.[line.speaker]?.villain ? 1 : story.voices?.[line.speaker]?.pitch ?? 1;
  lengths.set(line.i, probe(paths.get(line)) / pitch);
}
const T = buildTimeline(story, lengths);
console.log(`${id}: ${T.duration}s, ${T.shots.length} shots, ${T.speech.length} lines`);

// 2. the sound: every effect made in code (sfx.mjs), each story with its own bed and its own sounds
function decode(file, filter) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-af', filter, '-ar', String(rate), '-ac', '1', '-f', 's16le', 'pipe:1'], { windowsHide: true, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  const out = new Float32Array(r.stdout.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = r.stdout.readInt16LE(i * 2) / 32768;
  return out;
}
function mixAudio() {
  const mix = bed(story.bed ?? 'house', T.duration);
  const add = (sample, at, gain, max = Infinity) => {
    const o = Math.round(at * rate);
    const n = Math.min(sample.length, Math.round(max * rate), mix.length - o);
    for (let i = 0; i < n; i++) mix[o + i] += sample[i] * gain * Math.min(1, (i + 1) / 80, (n - i) / 900);
  };
  const made = {};
  const fx = (name) => (made[name] ??= (ONE_SHOTS[name] ?? (() => { throw new Error(`unknown sound ${name}`); }))());
  for (const [at, max] of T.stings) add(fx('boom'), at, 0.42, max + 1.2);
  for (const [from] of T.glitches) add(fx('zap'), from, 0.22, 0.3);
  for (const [name, at, gain] of T.sfx) add(fx(name), at, gain ?? 0.3, 8);
  for (let t = T.duration * 0.35; t < T.shots.at(-1).start; t += 60 / (100 + 50 * t / T.duration)) add(fx('heartbeat'), t, 0.1, 0.5);
  for (const at of T.buzz) add(fx('buzz'), at, 0.5);
  for (const line of T.speech) {
    const who = story.voices?.[line.speaker] ?? {};
    const pitch = !who.villain && who.pitch ? `asetrate=24000*${who.pitch},aresample=24000,` : '';
    const filter = pitch + (who.phone ? 'highpass=f=280,lowpass=f=3200' : who.villain ? 'highpass=f=40' : line.speaker ? 'highpass=f=75,lowpass=f=2400' : 'highpass=f=90');
    const voice = decode(paths.get(lines.find((l) => l.i === line.beat)), filter);
    add(voice, line.start, who.villain ? 1.1 : line.speaker ? 1.0 : 0.92);
  }
  const pcm = Buffer.alloc(mix.length * 2);
  for (let i = 0; i < mix.length; i++) {
    const v = mix[i] * Math.min(1, (mix.length - i) / (rate * 0.15));
    const l = Math.abs(v) > 0.86 ? Math.sign(v) * (0.86 + 0.11 * Math.tanh((Math.abs(v) - 0.86) / 0.11)) : v;
    pcm.writeInt16LE(Math.round(l * 32767), i * 2);
  }
  return pcm;
}

// 3. the pictures
const scratch = await mkdtemp(join(tmpdir(), 'zyvo-story-'));
const html = '<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Anton;src:url("/anton.ttf")}html,body{margin:0;background:#000}</style><canvas id="frame" width="720" height="1280"></canvas><script type="module" src="/story-page.js"></script>';
let browser;
let encoder;
try {
  await mkdir(dirname(output), { recursive: true });
  const pcmPath = join(scratch, 'mix.pcm');
  if (!selected) await writeFile(pcmPath, mixAudio());
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  page.on('pageerror', (e) => console.error(e));
  await page.route('https://story.invalid/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
    if (path === '/anton.ttf') return route.fulfill({ contentType: 'font/ttf', body: await readFile(join(root, 'render-worker/assets/fonts/Anton-Regular.ttf')) });
    return route.fulfill({ contentType: 'text/javascript', body: await readFile(join(here, path.slice(1))) });
  });
  await page.goto('https://story.invalid/');
  await page.waitForFunction(() => window.storyReady);
  await page.evaluate(() => document.fonts.load('52px Anton'));
  await page.evaluate(([t, meta]) => window.loadTimeline(t, meta), [T, { clock: story.clock, clockStep: story.clockStep, part: story.part, villain: story.villain }]);
  encoder = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',
    ...(selected ? [] : ['-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', pcmPath]),
    '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', ...(selected ? [] : ['-c:a', 'aac', '-b:a', '128k', '-shortest']), '-movflags', '+faststart', output],
  { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] });
  const done = once(encoder, 'close');
  encoder.stdin.on('error', () => {});
  const total = Math.round(T.duration * fps);
  for (const [a, b] of selected ?? [[0, total]]) {
    for (let f = a; f < b; f++) {
      const jpeg = Buffer.from(await page.evaluate((t) => window.captureFrame(t), f / fps), 'base64');
      await new Promise((ok, bad) => encoder.stdin.write(jpeg, (e) => (e ? bad(e) : ok())));
    }
  }
  encoder.stdin.end();
  const [code] = await done;
  if (code !== 0) throw new Error(`FFmpeg exited with ${code}`);
  await writeFile(output.replace(/\.mp4$/, '.timeline.json'), JSON.stringify(T, null, 1));
  console.log(output);
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser?.close();
  await rm(scratch, { recursive: true, force: true });
}

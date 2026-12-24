// THE STORY ENGINE as a function (the CLI render-story.mjs and the Fly worker both call it): voices a story (free local
// Kokoro + the picked villain voice), times it (timeline.mjs), mixes the sound (sfx.mjs) and records every frame of
// story-page.js in headless Chrome. $0: no paid call. Paths and the browser come from the environment so the same code
// runs on the owner's laptop and on the worker machine:
//   SCARY_CACHE       where voice takes are kept (default artifacts/horror-template)
//   SCARY_FONT        the Anton font file (default render-worker/assets/fonts/Anton-Regular.ttf)
//   CHROME_CHANNEL    "chrome" on the laptop (installed Chrome); unset on the worker (Playwright's own Chromium)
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
const cacheRoot = () => resolve(process.env.SCARY_CACHE ?? join(root, 'artifacts/horror-template'));
const fontPath = () => resolve(process.env.SCARY_FONT ?? join(root, 'render-worker/assets/fonts/Anton-Regular.ttf'));
const FPS = 24;
const RATE = 48000;
const VILLAIN = VILLAIN_PRESETS.A;

function decode(file, filter) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-af', filter, '-ar', String(RATE), '-ac', '1', '-f', 's16le', 'pipe:1'], { windowsHide: true, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  const out = new Float32Array(r.stdout.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = r.stdout.readInt16LE(i * 2) / 32768;
  return out;
}
const probe = (file) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim());

/** voices + timeline: { lines, paths, T } */
export async function prepareStory(story) {
  const lines = story.beats.map((b, i) => (b.say ? { i, speaker: b.speaker, length: 99, chunks: [[0, b.say]] } : null)).filter(Boolean);
  const cast = Object.fromEntries(Object.entries(story.voices ?? {}).map(([k, v]) => [k, v.villain ? { voice: VILLAIN.voice, speed: VILLAIN.speed } : v]));
  const takes = await freeVoicePaths(lines, {}, cast);
  const villainDir = join(cacheRoot(), 'villain-cache');
  await mkdir(villainDir, { recursive: true });
  const paths = new Map();
  for (const line of lines) {
    const take = takes.get(line);
    if (!story.voices?.[line.speaker]?.villain) { paths.set(line, take); continue; }
    const out = join(villainDir, `A-${basename(take)}`);
    if (!existsSync(out)) villainize(take, out, VILLAIN);
    paths.set(line, out);
  }
  const lengths = new Map();
  for (const line of lines) {
    const pitch = story.voices?.[line.speaker]?.villain ? 1 : story.voices?.[line.speaker]?.pitch ?? 1;
    lengths.set(line.i, probe(paths.get(line)) / pitch);
  }
  return { lines, paths, T: buildTimeline(story, lengths) };
}

// until (creator hub): only the first seconds; the heartbeat belongs to the last two thirds, so an opening has none
function mixAudio(story, { lines, paths, T }, until = null) {
  const mix = bed(story.bed ?? 'house', until ?? T.duration);
  const add = (sample, at, gain, max = Infinity) => {
    const o = Math.round(at * RATE);
    const n = Math.min(sample.length, Math.round(max * RATE), mix.length - o);
    if (n <= 0) return;
    for (let i = 0; i < n; i++) mix[o + i] += sample[i] * gain * Math.min(1, (i + 1) / 80, (n - i) / 900);
  };
  const made = {};
  const fx = (name) => (made[name] ??= (ONE_SHOTS[name] ?? (() => { throw new Error(`unknown sound ${name}`); }))());
  for (const [at, max] of T.stings) add(fx('boom'), at, 0.42, max + 1.2);
  for (const [from] of T.glitches) add(fx('zap'), from, 0.22, 0.3);
  for (const [name, at, gain] of T.sfx) add(fx(name), at, gain ?? 0.3, 8);
  if (!until) for (let t = T.duration * 0.35; t < T.shots.at(-1).start; t += 60 / (100 + 50 * t / T.duration)) add(fx('heartbeat'), t, 0.1, 0.5);
  for (const at of T.buzz) add(fx('buzz'), at, 0.5);
  for (const line of T.speech) {
    const who = story.voices?.[line.speaker] ?? {};
    const pitch = !who.villain && who.pitch ? `asetrate=24000*${who.pitch},aresample=24000,` : '';
    const filter = pitch + (who.phone ? 'highpass=f=280,lowpass=f=3200' : who.villain ? 'highpass=f=40' : line.speaker ? 'highpass=f=75,lowpass=f=2400' : 'highpass=f=90');
    add(decode(paths.get(lines.find((l) => l.i === line.beat)), filter), line.start, who.villain ? 1.1 : line.speaker ? 1.0 : 0.92);
  }
  const pcm = Buffer.alloc(mix.length * 2);
  for (let i = 0; i < mix.length; i++) {
    const v = mix[i] * Math.min(1, (mix.length - i) / (RATE * 0.15));
    const l = Math.abs(v) > 0.86 ? Math.sign(v) * (0.86 + 0.11 * Math.tanh((Math.abs(v) - 0.86) / 0.11)) : v;
    pcm.writeInt16LE(Math.round(l * 32767), i * 2);
  }
  return pcm;
}

/**
 * render one story (a stories/*.mjs object or the AI writer's checked script) to an MP4.
 * options: selected = [[a, b]] frame ranges (no sound, for checks), crf, onProgress(0..1), until = stop after this many
 * seconds (the creator hub's 5-second preview: the same frames the full video starts with)
 * -> { output, duration, timeline }
 */
// (owner 2026-12-04) the FREE episode carries our "Made with tryzyvo.com" badge: the same file as the Rewards page's
// Download (public/rewards/made-with-zyvo.png, copied unchanged). Top-left, inside the TikTok safe zone, just under the
// clock + flag block (which ends at canvas y ~250 = 375 in the 1080x1920 video). Paid episodes have none.
export const WATERMARK = Object.freeze({ file: join(here, 'assets', 'made-with-zyvo.png'), x: 84, y: 390, width: 225 });

export async function renderStory(story, output, { selected = null, crf = 18, onProgress = () => {}, guides = false, watermark = false, until = null } = {}) {
  const prepared = await prepareStory(story);
  const { T } = prepared;
  const scratch = await mkdtemp(join(tmpdir(), 'zyvo-story-'));
  const html = '<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Anton;src:url("/anton.ttf")}html,body{margin:0;background:#000}</style><canvas id="frame" width="720" height="1280"></canvas><script type="module" src="/story-page.js"></script>';
  let browser;
  let encoder;
  try {
    await mkdir(dirname(output), { recursive: true });
    const pcmPath = join(scratch, 'mix.pcm');
    if (!selected) await writeFile(pcmPath, mixAudio(story, prepared, until));
    browser = await chromium.launch({ ...(process.env.CHROME_CHANNEL === 'none' ? {} : { channel: process.env.CHROME_CHANNEL ?? 'chrome' }), headless: true });
    const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
    page.on('pageerror', (e) => console.error(e));
    await page.route('https://story.invalid/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
      if (path === '/anton.ttf') return route.fulfill({ contentType: 'font/ttf', body: await readFile(fontPath()) });
      return route.fulfill({ contentType: 'text/javascript', body: await readFile(join(here, path.slice(1))) });
    });
    await page.goto('https://story.invalid/');
    await page.waitForFunction(() => window.storyReady);
    await page.evaluate(() => document.fonts.load('52px Anton'));
    if (guides) await page.evaluate(() => { window.safeGuides = true; });
    await page.evaluate(([t, meta]) => window.loadTimeline(t, meta), [T, { clock: story.clock, clockStep: story.clockStep, part: story.part, villain: story.villain, look: story.look, scenario: story.scenario, country: story.country, storyNo: story.storyNo, mood: story.mood, cast: story.cast }]);
    encoder = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-vcodec', 'mjpeg', '-i', 'pipe:0',
      ...(selected ? [] : ['-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', pcmPath]),
      ...(watermark ? ['-i', WATERMARK.file] : []),
      ...(watermark ? [
        '-filter_complex', `[0:v]scale=1080:1920:flags=lanczos:out_range=tv:out_color_matrix=bt709,setsar=1,format=yuv420p[base];[${selected ? 1 : 2}:v]scale=${WATERMARK.width}:-1:flags=lanczos:out_range=tv:out_color_matrix=bt709,format=yuva420p[wm];[base][wm]overlay=${WATERMARK.x}:${WATERMARK.y},format=yuv420p[v]`,
        '-map', '[v]', ...(selected ? [] : ['-map', '1:a']),
      ] : ['-vf', 'scale=1080:1920:flags=lanczos:out_range=tv:out_color_matrix=bt709,setsar=1,format=yuv420p']), '-c:v', 'libx264', '-profile:v', 'high', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', ...(selected ? [] : ['-c:a', 'aac', '-b:a', '128k', '-shortest']), '-movflags', '+faststart', output],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] });
    const done = once(encoder, 'close');
    encoder.stdin.on('error', () => {});
    const total = Math.round(Math.min(T.duration, until ?? Infinity) * FPS);
    for (const [a, b] of selected ?? [[0, total]]) {
      for (let f = a; f < b; f++) {
        const jpeg = Buffer.from(await page.evaluate((t) => window.captureFrame(t), f / FPS), 'base64');
        await new Promise((ok, bad) => encoder.stdin.write(jpeg, (e) => (e ? bad(e) : ok())));
        if (f % 48 === 0) onProgress(f / total);
      }
    }
    encoder.stdin.end();
    const [code] = await done;
    if (code !== 0) throw new Error(`FFmpeg exited with ${code}`);
    return { output, duration: until ? total / FPS : T.duration, timeline: T };
  } finally {
    if (encoder && encoder.exitCode === null) encoder.kill();
    await browser?.close();
    await rm(scratch, { recursive: true, force: true });
  }
}

import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { rayPath } from './generate-ray.mjs';
import { freeVoicePaths } from './free-voice.mjs';
import { packPath } from './audio-pack.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const three = resolve(process.env.ZYVO_THREE_BUILD ?? join(root, '../Zylo-threejs/scripts/threejsEngine/node_modules/three/build'));
const part = Number(process.env.ZYVO_HORROR_PART ?? 1);
const partTwo = part === 2;
const motionFile = part === 1 ? 'motion.mjs' : `part${part}-motion.mjs`;
const episodeFile = part === 1 ? 'episode.mjs' : `part${part}-episode.mjs`;
const { opening, sampleOverlays, steps } = await import(`./${motionFile}`);
const { speech } = await import(`./${episodeFile}`);
// (owner 2026-12-02) the free local voice is the default; ZYVO_HORROR_VOICE=eleven re-renders the old paid takes
const freeVoice = process.env.ZYVO_HORROR_VOICE !== 'eleven';
const KILLER_PITCH = 0.9;
const voicePaths = freeVoice ? await freeVoicePaths(speech, { 'AT YOUR DOOR': 1 / KILLER_PITCH, 'ON THE PHONE': 1 / KILLER_PITCH }) : null;
const defaultOutput = freeVoice ? `series/the-witness-part-${part}.mp4` : partTwo ? 'the-window-across-part-2.mp4' : 'the-window-across-steps.mp4';
const output = resolve(process.argv[2] ?? join(root, 'artifacts/horror-template', defaultOutput));
const { fps, duration: seconds, knocks, stings, blackout } = opening;
const sampleRate = 48000;
const selectedFrames = process.argv[3]?.split(',').map((range) => range.split(':').map(Number));
const fullFrameCount = fps * seconds;
if (selectedFrames?.some(([start, end]) => !Number.isInteger(start) || !Number.isInteger(end)
  || start < 0 || end > fullFrameCount || end <= start)) {
  throw new Error('Supply frame ranges as start:end, with exclusive ends in the timeline.');
}

function run(program, args) {
  const result = spawnSync(program, args, { windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.toString() || `${program} exited with ${result.status}`);
  return result.stdout;
}

function decodeAudio(file, filter) {
  return run('ffmpeg', ['-v', 'error', '-i', file, '-af', filter, '-ar', String(sampleRate), '-ac', '1', '-f', 's16le', 'pipe:1']);
}

function encodeAudio() {
  const mix = new Float32Array(sampleRate * seconds);
  const effect = (name, filter = 'highpass=f=32', align = true) => {
    const pcm = decodeAudio(packPath(name), filter);
    const count = pcm.length / 2;
    let peak = 1;
    for (let i = 0; i < count; i++) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i * 2)));
    let onset = 0;
    if (align) {
      while (onset < count && Math.abs(pcm.readInt16LE(onset * 2)) < peak * 0.095) onset++;
      onset = Math.max(0, onset - 240);
    }
    const normalized = new Float32Array(count - onset);
    for (let i = 0; i < normalized.length; i++) normalized[i] = pcm.readInt16LE((i + onset) * 2) / peak;
    return normalized;
  };
  const playEffect = (sample, start, gain, maxSeconds = Infinity) => {
    const offset = Math.round(start * sampleRate);
    const count = Math.min(sample.length, Math.round(maxSeconds * sampleRate), mix.length - offset);
    for (let i = 0; i < count; i++) {
      const fade = Math.min(1, (i + 1) / 80, (count - i) / 1000);
      mix[offset + i] += sample[i] * gain * fade;
    }
  };

  const rain = effect('courtyard-rain', 'highpass=f=100,lowpass=f=3800', false);
  const rainEnd = opening.audio?.rainEnd ?? (partTwo ? 11.45 : 15.52);
  for (let i = 0; i < rainEnd * sampleRate; i++) {
    const time = i / sampleRate;
    const gain = opening.audio ? opening.audio.rainGain : partTwo ? 0.038 : time >= 7.05 && time < 10.4 ? 0.027 : 0.065;
    mix[i] += rain[i % rain.length] * gain * Math.min(1, (rainEnd - time) * 8);
  }
  const jump = effect('face-hit');
  for (const cut of stings) playEffect(jump, cut, cut === 40.12 ? 0.35 : 0.22, 0.8);
  const knock = effect('door-knock');
  for (const { time, strength } of knocks) playEffect(knock, time, strength * 0.47, 0.72);
  const step = effect('stair-step');
  const hinge = effect('lobby-hinge', 'highpass=f=60', false);
  const lightCut = effect('light-cut', 'highpass=f=64', false);
  if (opening.audio) {
    // a later part lists its own effects: [name, time, gain, max seconds], footstep runs [from, to, gain]
    const fx = { jump, knock, step, hinge, lightCut };
    for (const [name, time, gain, max] of opening.audio.sfx) playEffect(fx[name], time, gain, max);
    for (const [from, to, gain] of opening.audio.steps ?? []) for (let time = from; time < to; time += 0.52) playEffect(step, time, gain, 0.5);
    for (const [from, to] of opening.audio.siren ?? []) {
      // a distant two-tone siren, made here (no file)
      for (let i = Math.round(from * sampleRate); i < Math.min(mix.length, to * sampleRate); i++) {
        const t = i / sampleRate;
        const tone = Math.floor(t * 1.6) % 2 ? 960 : 720;
        const swell = Math.min(1, (t - from) / 1.5, (to - t) / 0.8);
        mix[i] += Math.sin(2 * Math.PI * tone * t) * 0.03 * swell;
      }
    }
  } else if (partTwo) {
    for (const [from, to, gain] of [[4.38, 6.9, 0.24], [11.46, 13.42, 0.27], [23.40, 25.1, 0.16]]) {
      for (let time = from; time < to; time += 0.49) playEffect(step, time, gain, 0.46);
    }
    playEffect(hinge, 9.64, 0.28);
    playEffect(lightCut, 28.45, 0.32);
    playEffect(lightCut, 31.83, 0.21, 0.45);
    playEffect(jump, 36.36, 0.34, 0.65);
  } else {
    playEffect(jump, 40.58, 0.40, 0.75);
    playEffect(jump, 16.54, 0.14, 0.52);
    for (let time = 30; time < 34.52; time += 0.625) playEffect(step, time, 0.15 + (time - 30) * 0.024, 0.62);
    for (let time = 35.4; time < 37.22; time += 0.625) playEffect(step, time, 0.14, 0.58);
    playEffect(hinge, 18.98, 0.23);
    playEffect(lightCut, blackout - 0.23, 0.30);
  }
  const stepTick = effect('light-cut', 'highpass=f=680');
  for (const { start } of steps) playEffect(stepTick, start, 0.095, 0.18);

  const heartbeat = effect('heartbeat', 'lowpass=f=240');
  const [beatFrom, beatTo] = opening.audio?.heartbeat ?? [partTwo ? 0.9 : 29.7, blackout];
  for (let time = beatFrom; time < beatTo; time += 60 / sampleOverlays(time).pulse) {
    if (!partTwo || time < 28.65 || time >= 31.92) playEffect(heartbeat, time, opening.audio ? 0.09 : time >= 42 ? 0.13 : 0.06, 0.48);
  }
  for (const buzz of opening.phoneBuzz) {
    for (let i = 0; i < 0.28 * sampleRate; i++) {
      const age = i / sampleRate;
      mix[Math.round(buzz * sampleRate) + i] += Math.sin(2 * Math.PI * 154 * age) * 0.07 * Math.exp(-age * 6);
    }
  }

  for (const line of speech) {
    const { start, length, speaker } = line;
    const file = voicePaths ? voicePaths.get(line) : speaker ? packPath(line.audio) : rayPath(line);
    const phone = speaker === 'GUARD' || speaker === 'DISPATCH' || speaker === 'ON THE PHONE';
    // the free killer voice is pitched down (slower too: free-voice.mjs fitted it with that stretch)
    const killer = voicePaths && (speaker === 'AT YOUR DOOR' || speaker === 'ON THE PHONE') ? `asetrate=24000*${KILLER_PITCH},aresample=24000,` : '';
    const filter = killer + (phone ? 'highpass=f=310,lowpass=f=2750'
      : speaker ? 'highpass=f=75,lowpass=f=1900' : 'highpass=f=90');
    const samples = decodeAudio(file, filter);
    const count = samples.length / 2;
    if (count > Math.round(length * sampleRate)) throw new Error(`The line at ${start}s exceeds its slot at native speed.`);
    const offset = Math.round(start * sampleRate);
    for (let i = 0; i < count; i++) {
      const fade = Math.min(1, i / 180, (count - i) / 480);
      mix[offset + i] += samples.readInt16LE(i * 2) / 32768 * fade * (speaker ? 1.04 : 0.9);
    }
  }

  const pcm = Buffer.alloc(mix.length * 2);
  for (let i = 0; i < mix.length; i++) {
    const fade = Math.min(1, (mix.length - i) / (sampleRate * 0.13));
    const sample = mix[i] * fade;
    const limited = Math.abs(sample) > 0.86 ? Math.sign(sample) * (0.86 + 0.11 * Math.tanh((Math.abs(sample) - 0.86) / 0.11)) : sample;
    pcm.writeInt16LE(Math.round(limited * 32767), i * 2);
  }
  return pcm;
}

const assets = new Map([
  ['/', [join(here, 'index.html'), 'text/html']],
  ['/opening.js', [join(here, 'opening.js'), 'text/javascript']],
  ['/motion.mjs', [join(here, motionFile), 'text/javascript']],
  ['/episode.mjs', [join(here, episodeFile), 'text/javascript']],
  ['/anton.ttf', [join(root, 'render-worker/assets/fonts/Anton-Regular.ttf'), 'font/ttf']],
  ['/three/three.module.js', [join(three, 'three.module.js'), 'text/javascript']],
  ['/three/three.core.js', [join(three, 'three.core.js'), 'text/javascript']],
]);
const scratch = await mkdtemp(join(tmpdir(), 'zyvo-horror-'));
let browser;
let encoder;
try {
  await mkdir(dirname(output), { recursive: true });
  const pcmPath = join(scratch, 'mix.pcm');
  if (!selectedFrames) await writeFile(pcmPath, encodeAudio());

  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  page.on('pageerror', (error) => console.error(error));
  await page.route('https://horror-preview.invalid/**', async (route) => {
    const asset = assets.get(new URL(route.request().url()).pathname);
    if (!asset) return route.fulfill({ status: 404 });
    const [path, contentType] = asset;
    await route.fulfill({ contentType, body: await readFile(path) });
  });
  await page.goto('https://horror-preview.invalid/');
  await page.waitForFunction(() => typeof window.captureFrame === 'function', undefined, { timeout: 15000 });

  encoder = spawn('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',
    ...selectedFrames ? [] : ['-f', 's16le', '-ar', String(sampleRate), '-ac', '1', '-i', pcmPath],
    '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
    ...selectedFrames ? [] : ['-c:a', 'aac', '-b:a', '128k'],
    '-movflags', '+faststart', output,
  ], { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] });
  const finished = once(encoder, 'close');
  encoder.stdin.on('error', () => {});
  for (const [start, end] of selectedFrames ?? [[0, fullFrameCount]]) {
    for (let frame = start; frame < end; frame++) {
      const encoded = await page.evaluate((time) => window.captureFrame(time), frame / fps);
      const jpeg = Buffer.from(encoded, 'base64');
      await new Promise((resolveWrite, rejectWrite) => {
        encoder.stdin.write(jpeg, (error) => error ? rejectWrite(error) : resolveWrite());
      });
    }
  }
  encoder.stdin.end();
  const [code] = await finished;
  if (code !== 0) throw new Error(`FFmpeg exited with ${code}`);
  console.log(output);
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser?.close();
  for (const file of await readdir(scratch)) await unlink(join(scratch, file));
  await rmdir(scratch);
}

import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { opening, sampleOverlays } from './motion.mjs';
import { speech, speechText } from './episode.mjs';
import { rayPath } from './generate-ray.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const three = resolve(process.env.ZYVO_THREE_BUILD ?? join(root, '../Zylo-threejs/scripts/threejsEngine/node_modules/three/build'));
const output = resolve(process.argv[2] ?? join(root, 'artifacts/horror-template/the-window-across-suspense.mp4'));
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

function encodeAudio(scratch) {
  const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
  const voices = speech.map((line, index) => line.speaker ? join(scratch, `voice-${index}.wav`) : rayPath(line));
  const commands = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Speech',
    '$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    '$installed = $voice.GetInstalledVoices() | Where-Object Enabled | Select-Object -First 1',
    '$voice.SelectVoice($installed.VoiceInfo.Name)',
    '$voice.Rate = -1',
    ...speech.flatMap((line, index) => line.speaker ? [
      `$voice.SetOutputToWaveFile(${quote(voices[index])})`,
      `$voice.Speak(${quote(speechText(line))})`,
      '$voice.SetOutputToNull()',
    ] : []),
    '$voice.Dispose()',
  ];
  run('pwsh', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(commands.join('\n'), 'utf16le').toString('base64')]);

  const mix = new Float32Array(sampleRate * seconds);
  let noise = 0;
  let seed = 42;
  let beat = 0;
  let pulse = 76;
  for (let i = 0; i < mix.length; i++) {
    const time = i / sampleRate;
    if (i % 4800 === 0) ({ pulse } = sampleOverlays(time));
    beat = (beat + pulse / (60 * sampleRate)) % 1;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise = noise * 0.72 + (seed / 2147483648 - 1) * 0.28;
    const room = 0.023 * Math.sin(2 * Math.PI * 53 * time) + 0.016 * Math.sin(2 * Math.PI * 78 * time);
    mix[i] = (room * Math.min(1, time * 6) + noise * (time < 15.52 ? 0.05 : 0.012))
      * (time >= blackout ? 0.24 : 1);
    if (time > 28) {
      const age = beat * 60 / pulse;
      const second = age - 0.12;
      const lub = Math.sin(2 * Math.PI * 63 * age) * Math.exp(-age * 23);
      const dub = second > 0 ? Math.sin(2 * Math.PI * 48 * second) * Math.exp(-second * 35) : 0;
      mix[i] += (time > 47 ? 0.078 : 0.039) * (lub + 0.44 * dub);
    }
    for (const { time: knock, strength } of knocks) {
      const age = time - knock;
      if (age >= 0 && age < 0.34) {
        const thud = 0.52 * Math.sin(2 * Math.PI * 74 * age) + 0.16 * Math.sin(2 * Math.PI * 150 * age);
        const rattle = (0.14 * noise + 0.06 * Math.sin(2 * Math.PI * 540 * age)) * Math.exp(-age * 53);
        mix[i] += strength * (thud * Math.exp(-age * 18) + rattle);
      }
    }
    for (const cut of stings) {
      const age = time - cut;
      if (age >= 0 && age < 0.38) {
        mix[i] += (0.24 * Math.sin(2 * Math.PI * (79 * age - 28 * age * age)) + noise * 0.15)
          * Math.exp(-age * 11);
      }
    }
    if (time >= 30 && time <= 37.22) {
      const footfall = (time - 30) % 0.62;
      const proximity = 0.5 + (time - 30) / 12;
      mix[i] += proximity * (0.089 * Math.sin(2 * Math.PI * 68 * footfall) + 0.12 * noise) * Math.exp(-footfall * 28);
    }
    for (const buzz of opening.phoneBuzz) {
      const age = time - buzz;
      if (age >= 0 && age < 0.28) {
        mix[i] += 0.075 * Math.sin(2 * Math.PI * 154 * age) * (0.35 + Math.sin(age * 56) ** 2) * Math.exp(-age * 6);
      }
    }
  }

  for (const [index, { start, length, speaker }] of speech.entries()) {
    let filter = 'highpass=f=90';
    if (speaker) {
      const duration = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', voices[index]]));
      const pitch = speaker === 'GUARD' ? 0.88 : 0.68;
      const tempo = Math.max(0.5, duration / (pitch * length));
      filter = `aresample=${sampleRate},asetrate=${Math.round(sampleRate * pitch)},aresample=${sampleRate},atempo=${tempo},highpass=f=${speaker === 'GUARD' ? 300 : 96},lowpass=f=${speaker === 'GUARD' ? 2900 : 1750}`;
    }
    const samples = run('ffmpeg', ['-v', 'error', '-i', voices[index], '-af', filter, '-ar', String(sampleRate), '-ac', '1', '-f', 's16le', 'pipe:1']);
    if (!speaker && samples.length / 2 > Math.round(length * sampleRate)) {
      throw new Error(`Ray narration at ${start}s exceeds its slot at native speed.`);
    }
    const offset = Math.round(start * sampleRate);
    const count = Math.min(samples.length / 2, Math.round(length * sampleRate), mix.length - offset);
    for (let i = 0; i < count; i++) {
      const fade = Math.min(1, i / 180, (count - i) / 480);
      mix[offset + i] += samples.readInt16LE(i * 2) / 32768 * fade * (speaker ? 1.03 : 0.9);
    }
  }

  const pcm = Buffer.alloc(mix.length * 2);
  for (let i = 0; i < mix.length; i++) {
    const fade = Math.min(1, (mix.length - i) / (sampleRate * 0.13));
    pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, mix[i] * fade)) * 32767), i * 2);
  }
  return pcm;
}

const assets = new Map([
  ['/', [join(here, 'index.html'), 'text/html']],
  ['/opening.js', [join(here, 'opening.js'), 'text/javascript']],
  ['/motion.mjs', [join(here, 'motion.mjs'), 'text/javascript']],
  ['/episode.mjs', [join(here, 'episode.mjs'), 'text/javascript']],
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
  if (!selectedFrames) await writeFile(pcmPath, encodeAudio(scratch));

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

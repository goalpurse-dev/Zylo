// THE VILLAIN VOICE (owner 2026-12-03: "he sounds like an NPC"): a free Kokoro take made deep, slow and close, with a
// whispered double under it, a breath before it, light distortion and a small room. All free (Kokoro + ffmpeg).
//   node scripts/horror-template/villain-voice.mjs            -> the 4 samples for the owner to pick from
// `villainize(input, output, preset)` is what the episodes use once a preset is picked.
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freeVoicePaths } from './free-voice.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const outDir = join(root, 'artifacts/horror-template/villain-voice');

// voice + speed = the Kokoro take; pitch = semitone factor (rubberband, keeps the speed); whisper = level of the
// whispered double; grit = soft-clip drive; room = echo amount; breath = level of the breath before the line
export const VILLAIN_PRESETS = {
  A: { name: 'Deep and slow', voice: 'am_onyx', speed: 0.78, pitch: 0.80, whisper: 0.35, grit: 1.6, room: 0.22, breath: 0.5, sub: 0 },
  B: { name: 'Whisper in your ear', voice: 'am_fenrir', speed: 0.76, pitch: 0.86, whisper: 0.8, grit: 1.3, room: 0.12, breath: 0.8, sub: 0 },
  C: { name: 'Something wearing a man', voice: 'bm_lewis', speed: 0.78, pitch: 0.82, whisper: 0.45, grit: 2.2, room: 0.25, breath: 0.4, sub: 0.55 },
  D: { name: 'Calm and cold', voice: 'bm_george', speed: 0.82, pitch: 0.88, whisper: 0.3, grit: 1.25, room: 0.08, breath: 0.6, sub: 0 },
};

function ff(args) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { windowsHide: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
}

/** one Kokoro take -> the villain: [breath] then the pitched voice + its whispered double (+ an octave-down shadow) */
export function villainize(input, output, p) {
  const whisper = "afftfilt=real='hypot(re,im)*cos((random(0)*2-1)*2*3.14)':imag='hypot(re,im)*sin((random(1)*2-1)*2*3.14)':win_size=256:overlap=0.75";
  const graph = [
    `[0:a]aresample=48000,rubberband=pitch=${p.pitch}:formant=shifted,asplit=3[v][w][s]`,
    // the main voice: warmer low end, a soft clip for grit, back to level
    `[v]bass=g=5:f=120,volume=${p.grit},asoftclip=type=tanh,volume=${(1 / p.grit).toFixed(3)},highpass=f=45[dry]`,
    // the whispered double, breathy and high, slightly late so it smears
    `[w]${whisper},highpass=f=700,lowpass=f=7000,volume=${p.whisper},adelay=35|35[wh]`,
    // an octave-down shadow (only some presets)
    `[s]rubberband=pitch=0.5,lowpass=f=500,volume=${p.sub}[sub]`,
    '[dry][wh][sub]amix=inputs=3:normalize=0[voice]',
    // a breath before the line
    `anoisesrc=d=0.55:c=pink:r=48000:a=0.6,bandpass=f=1300:width_type=h:w=1600,afade=t=in:d=0.25,afade=t=out:st=0.3:d=0.25,volume=${p.breath}[breath]`,
    '[voice]adelay=450|450[late]',
    '[breath][late]amix=inputs=2:normalize=0:duration=longest[both]',
    `[both]aecho=0.8:0.7:28|55:${p.room}|${(p.room * 0.6).toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=9[out]`,
  ].join(';');
  ff(['-i', input, '-filter_complex', graph, '-map', '[out]', '-ar', '48000', '-ac', '1', output]);
}

async function samples() {
  await mkdir(outDir, { recursive: true });
  const text = 'Shh. Stay quiet for me. I can see you.';
  const lines = Object.entries(VILLAIN_PRESETS).map(([key, p]) => ({ key, speaker: `VILLAIN_${key}`, length: 99, chunks: [[0, text]] }));
  const cast = Object.fromEntries(Object.entries(VILLAIN_PRESETS).map(([key, p]) => [`VILLAIN_${key}`, { voice: p.voice, speed: p.speed }]));
  const takes = await freeVoicePaths(lines, {}, cast);
  const files = [];
  for (const line of lines) {
    const p = VILLAIN_PRESETS[line.key];
    const out = join(outDir, `villain-${line.key}-${p.name.toLowerCase().replace(/[^a-z]+/g, '-')}.mp3`);
    villainize(takes.get(line), out, p);
    files.push(out);
  }
  // all four back to back, a second apart, to compare in one listen
  const list = join(outDir, 'list.txt');
  const gap = join(outDir, 'gap.mp3');
  ff(['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '1.2', gap]);
  await writeFile(list, files.flatMap((f) => [`file '${f.replace(/\\/g, '/')}'`, `file '${gap.replace(/\\/g, '/')}'`]).join('\n'));
  ff(['-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-q:a', '3', join(outDir, 'all-four-A-B-C-D.mp3')]);
  for (const f of [list, gap]) spawnSync('cmd', ['/c', 'del', f.replace(///g, '\')], { windowsHide: true });
  console.log(files.join('\n'));
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) await samples();

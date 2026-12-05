// NIGHTMARE WHEEL: the engine side of the recorded sound library (audio-library.mjs builds it).
// Everything is picked by library id; a variation is chosen by a seeded pick (same script = same sounds).
// Also: the whispered card names (made once per character, cached in audio/names) and the hook narration.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
export const AUDIO = join(root, 'assets/nightmare-wheel/audio');
export const RATE = 48000;

let LIB = null;
export function library() {
  if (!LIB) LIB = existsSync(join(AUDIO, 'library.json')) ? JSON.parse(readFileSync(join(AUDIO, 'library.json'), 'utf8')) : { sounds: {} };
  return LIB;
}
export const SOUND_IDS = () => Object.keys(library().sounds);

// old synth names (phase 1/2 scripts, compile cues) -> library ids
export const ALIAS = {
  creak: 'floor_creak', footstep: 'steps_wood', softstep: 'steps_carpet', boom: 'sub_boom', zap: 'glitch', buzz: 'phone_buzz', chime: 'card_shimmer',
  traindoor: 'slam', musicbox: 'music_box', crackle: 'fire', wiper: 'cloth', tick: 'clock_tick', clack: 'thud', squeal: 'shriek', siren: 'distant_scream',
  whoosh: 'spin_whoosh', impact: 'drone_hit', bass: 'sub_boom', drip: 'splash', bells: 'bell_jingle', stone: 'wood_break', hum: 'light_buzz',
  whistle: 'wind', snort: 'horse_snort', footsteps_wood: 'steps_wood', footsteps_tile: 'steps_tile', footsteps_snow: 'steps_snow', footsteps_grass: 'steps_grass',
  laugh: 'cackle', scream: 'distant_scream', roar: 'growl', thunderclap: 'thunder', static: 'tv_static', ring: 'phone_ring', clock: 'clock_tick',
};
export const resolveId = (name) => (library().sounds[name] ? name : library().sounds[ALIAS[name]] ? ALIAS[name] : null);

// room bed per room (room id first, then the room's bed kind)
const BED_OF_ROOM = { attic: 'bed_attic_creaks', barn: 'bed_barn', bathroom: 'bed_bathroom_hum', forest_cabin: 'bed_forest_night', hospital_corridor: 'bed_hospital_hum', school_hallway: 'bed_hospital_hum', lakeside: 'bed_lake_night', stone_bridge: 'bed_river', village_street: 'bed_snow_wind' };
const BED_OF_KIND = { house: 'bed_house_night', bathroom: 'bed_bathroom_hum', forest: 'bed_forest_night', lake: 'bed_lake_night', wind: 'bed_snow_wind', hospital: 'bed_hospital_hum', river: 'bed_river', barn: 'bed_barn' };
export const bedFor = (room) => resolveId(BED_OF_ROOM[room?.id]) ?? resolveId(BED_OF_KIND[room?.bed]) ?? 'bed_house_night';
// footsteps by room
const STEPS = { bathroom: 'steps_tile', hospital_corridor: 'steps_tile', school_hallway: 'steps_tile', stone_bridge: 'steps_tile', village_street: 'steps_snow', forest_cabin: 'steps_grass', barn: 'steps_grass' };
export const stepsFor = (roomId) => STEPS[roomId] ?? 'steps_wood';

export function decode(file, filter = null) {
  const args = ['-v', 'error', '-i', file, ...(filter ? ['-af', filter] : []), '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'];
  const r = spawnSync('ffmpeg', args, { maxBuffer: 1 << 30, windowsHide: true });
  if (r.status !== 0) throw new Error(`decode ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
}
const cache = new Map();
const hashStr = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** samples of library sound `name` (alias ok); variation picked by (seed, name, n-th use). null when unknown */
export function sound(name, seed = 'x', n = 0) {
  const id = resolveId(name);
  if (!id) return null;
  const s = library().sounds[id];
  const v = s.variations[hashStr(`${seed}|${id}|${n}`) % s.variations.length];
  if (!cache.has(v.file)) cache.set(v.file, decode(join(AUDIO, v.file)));
  return { id, file: v.file, x: cache.get(v.file), loudness: v.loudness, build: v.build, loop: s.loop };
}
/** a loop of `seconds` from a looping file (beds, music), starting `from` seconds in */
export function looped(x, seconds, from = 0) {
  const n = Math.round(seconds * RATE), out = new Float32Array(n), off = Math.round(from * RATE);
  for (let i = 0; i < n; i++) out[i] = x[(off + i) % x.length];
  return out;
}

// ---------------------------------------------------------------- whispered names
const NAMES = join(AUDIO, 'names');
/** LPC whisper: each 25 ms frame's vocal-tract filter driven by noise at the frame's energy (keeps the words, no pitch) */
export function whisperise(x, order = 18) {
  const N = 1200, hop = 600, out = new Float32Array(x.length + N);
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  let seed = 12345; const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  for (let s = 0; s + N <= x.length; s += hop) {
    const f = new Float64Array(N);
    for (let i = 0; i < N; i++) f[i] = x[s + i] * win[i] + (i ? -0.0 : 0);
    // pre-emphasis for the analysis
    for (let i = N - 1; i > 0; i--) f[i] -= 0.94 * f[i - 1];
    const r = new Float64Array(order + 1);
    for (let k = 0; k <= order; k++) { let a = 0; for (let i = k; i < N; i++) a += f[i] * f[i - k]; r[k] = a; }
    if (r[0] < 1e-9) continue;
    r[0] *= 1.0001;
    const a = new Float64Array(order + 1); a[0] = 1; let err = r[0];
    for (let i = 1; i <= order; i++) {
      let acc = r[i]; for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
      const k = -acc / err; const prev = a.slice();
      for (let j = 1; j < i; j++) a[j] = prev[j] + k * prev[i - j];
      a[i] = k; err *= 1 - k * k;
      if (!(err > 1e-12) || !Number.isFinite(k)) break;
    }
    if (!a.every(Number.isFinite)) continue;
    const g = Math.sqrt(Math.max(err, 0) / N) * 1.6;
    const y = new Float64Array(N);
    for (let i = 0; i < N; i++) { let v = noise() * g; for (let j = 1; j <= order && i - j >= 0; j++) v -= a[j] * y[i - j]; y[i] = v; }
    // de-emphasis
    for (let i = 1; i < N; i++) y[i] += 0.94 * y[i - 1];
    if (!y.every(Number.isFinite)) continue;
    for (let i = 0; i < N; i++) out[s + i] += y[i] * win[i];
  }
  return out.subarray(0, x.length);
}
const norm = (x, peak = 0.7) => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const g = m > 0 ? peak / m : 1; for (let i = 0; i < x.length; i++) x[i] *= g; return x; };
function ff(x, filter) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-af', filter, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), maxBuffer: 1 << 28, windowsHide: true });
  if (r.status !== 0) throw new Error(`ffmpeg ${filter}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
}
/** a reverb impulse: decaying noise, dark (nightmare) or bright with a shimmer (savior) */
export function impulse(seconds, dark) {
  const n = Math.round(seconds * RATE), ir = new Float32Array(n);
  let s = 99; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  let lp = 0;
  for (let i = 0; i < n; i++) { const v = rnd(); lp += (v - lp) * (dark ? 0.12 : 0.4); ir[i] = (dark ? lp * 2.4 : lp * 1.3) * Math.exp((-4.5 * i) / n); }
  ir[0] = 1;
  return ir;
}
export async function convolve(x, ir, wet) {
  const dir = join(tmpdir(), 'nw-names'); await mkdir(dir, { recursive: true });
  const fi = join(dir, 'ir.wav'), fx = join(dir, 'x.wav');
  await writeFile(fi, wav(ir)); await writeFile(fx, wav(x));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', fx, '-i', fi, '-filter_complex', `[0]apad=pad_dur=${(ir.length / RATE).toFixed(2)}[a];[a][1]afir=length=1`, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 28, windowsHide: true });
  if (r.status !== 0) throw new Error(`afir: ${r.stderr}`);
  // afir normalises the impulse, so its output level is arbitrary: mix the tail in ourselves at `wet` of the dry level
  const tail = new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
  const rms = (y) => { let s = 0; for (const v of y) s += v * v; return Math.sqrt(s / Math.max(1, y.length)); };
  const k = rms(tail) > 0 ? (wet * rms(x)) / rms(tail) * Math.sqrt(x.length / tail.length) : 0;
  const out = new Float32Array(tail.length);
  for (let i = 0; i < out.length; i++) out[i] = (x[i] ?? 0) * (1 - wet * 0.5) + tail[i] * k;
  return out;
}
export function wav(x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  return b;
}
/** the processing chain on a spoken (or ElevenLabs-whispered) name -> the stretched scary whisper */
export async function whisperChain(x, role, { alreadyWhisper = false, tempo = 0.72, keepTempo = false } = {}) {
  const dark = role !== 'savior';
  // stretch (vowels drag), then whisper (LPC), keep a trace of the voice for body
  let v = ff(x, 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,atempo=' + tempo);
  const w = alreadyWhisper ? v : whisperise(v);
  let y = new Float32Array(w.length);
  for (let i = 0; i < w.length; i++) y[i] = w[i] + v[i] * (alreadyWhisper ? 0 : dark ? 0.12 : 0.06);
  norm(y);
  // a breath in before the name (noise, band-passed, swelling)
  const pre = Math.round(0.42 * RATE), breath = new Float32Array(pre);
  let s = 7, lp = 0;
  for (let i = 0; i < pre; i++) { const n = ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1; lp += (n - lp) * 0.25; breath[i] = lp * Math.sin((Math.PI * i) / pre) ** 2; }
  // the breath sits ~10 dB under the word, whatever the voice
  const rmsOf = (q) => { let a = 0, n = 0; for (const v of q) if (Math.abs(v) > 0.01) { a += v * v; n++; } return Math.sqrt(a / Math.max(1, n)); };
  const bk = (rmsOf(y) * 0.32) / Math.max(1e-6, rmsOf(breath));
  for (let i = 0; i < pre; i++) breath[i] *= bk;
  let z = new Float32Array(pre + y.length);
  z.set(breath, 0); for (let i = 0; i < y.length; i++) z[pre + i] += y[i];
  // pitch: nightmares down (deep, close), saviors a touch up (cold, airy)
  const pitch = dark ? 0.8 : 1.08;
  z = ff(z, `asetrate=${Math.round(RATE * pitch)},aresample=${RATE},${keepTempo ? `atempo=${(1 / pitch).toFixed(4)},` : ''}${dark ? 'lowpass=f=3200,bass=g=5:f=140' : 'highpass=f=260,treble=g=3:f=6000'}`);
  // reverb: dark long tail / bright tail + echo shimmer
  z = await convolve(z, impulse(dark ? 1.7 : 1.3, dark), dark ? 0.22 : 0.24);
  if (!dark) {
    const up = ff(z, `asetrate=${Math.round(RATE * 2)},aresample=${RATE},aecho=0.8:0.6:180|360:0.35|0.2`);
    for (let i = 0; i < z.length; i++) z[i] += (up[i] ?? 0) * 0.1;
  }
  z = ff(z, 'afade=t=in:d=0.02,areverse,silenceremove=start_periods=1:start_threshold=-60dB,afade=t=in:d=0.3,areverse');
  return norm(z, 0.8);
}
/** the cached whisper of a character's card name: free Kokoro (slow) + the chain. Never re-made once cached. */
export async function nameWhisper(id, name, role) {
  const out = join(NAMES, `${id}_name.wav`);
  if (existsSync(out)) return out;
  await mkdir(NAMES, { recursive: true });
  const { freeVoicePaths } = await import('../horror-template/free-voice.mjs');
  const line = { speaker: 'w', length: 99, chunks: [[0, `${name}...`]] };
  const paths = await freeVoicePaths([line], {}, { w: { voice: role === 'savior' ? 'af_nicole' : 'am_onyx', speed: 0.72 } });
  const x = decode(paths.get(line));
  await writeFile(out, wav(await whisperChain(x, role)));
  return out;
}

// ---------------------------------------------------------------- spend log (paid calls)
export async function logSpend(what, usd) {
  await appendFile(join(tmpdir(), 'nw-spend.log'), `${new Date().toISOString()}\t${what}\t$${usd.toFixed(4)}\n`);
}

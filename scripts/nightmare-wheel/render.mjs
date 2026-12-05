// NIGHTMARE WHEEL engine: script -> MP4 (1080x1920, 30 fps, BT.709, AAC). $0: the free local Kokoro voice (same as the
// In This Town / Scary Stories tests), sounds made in code, frames drawn on CPU in headless Chrome.
//   node scripts/nightmare-wheel/render.mjs <script.json> [out.mp4] [--hook-only] [--workers N] [--frames a:b]
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage, canvasPng } from './browser.mjs';
import { applyDressing } from './rooms/dressing.mjs';
import { buildCharacter, buildRoom } from './build.mjs';
import { compile, spoken } from './compile.mjs';
import { RATE, sound, looped, resolveId, bedFor, library, AUDIO } from './audio.mjs';
import { existsSync, renameSync } from 'node:fs';
import { freeVoicePaths } from '../horror-template/free-voice.mjs';
import { HOOK, ROSTER, HOOK_CAPTIONS, HOOK_QUESTION_AT, NAME_AT } from './hook.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
export const FPS = 30;
export const NARRATOR = { voice: 'am_michael', speed: 1.06 };

const probe = (file) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8', windowsHide: true }).stdout.trim());
function decode(file, filter = 'anull') {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-af', filter, '-ar', String(RATE), '-ac', '1', '-f', 's16le', 'pipe:1'], { windowsHide: true, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  const out = new Float32Array(r.stdout.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = r.stdout.readInt16LE(i * 2) / 32768;
  return out;
}

/** rigs + rooms a script needs */
export async function loadAssets(script) {
  const ids = new Set(['you', script.nightmare, script.savior]);
  // the hook's wheel cards show every roster character's real portrait
  if (script.hook !== false) for (const c of [...ROSTER.nightmares, ...ROSTER.saviors]) ids.add(c.id);
  for (const sh of script.shots ?? []) for (const c of sh.cast ?? []) ids.add(c.id);
  const rigs = {};
  for (const id of ids) { try { rigs[id] = await buildCharacter(id); } catch (e) { if (!/Cannot find module|ERR_MODULE_NOT_FOUND/.test(String(e))) throw e; } }
  const rooms = {};
  for (const id of new Set([script.room, ...(script.shots ?? []).map((s) => s.room)].filter(Boolean))) { try { rooms[id] = applyDressing(await buildRoom(id), script.seed ?? `${script.title}|${script.nightmare}|${script.savior}`); } catch (e) { if (!/Cannot find module|ERR_MODULE_NOT_FOUND/.test(String(e))) throw e; } }
  return { rigs, rooms };
}

/** voice every line (free Kokoro), returns { paths, lengths } per shot index */
export async function voiceScript(script, rigs) {
  const lines = [];
  const cast = { narrator: NARRATOR };
  script.shots.forEach((sh, i) => {
    if (!sh.say) return;
    const who = sh.speaker && rigs[sh.speaker]?.voice ? sh.speaker : null;
    if (who) cast[who] = rigs[who].voice;
    lines.push({ i, speaker: who ?? undefined, length: 99, chunks: [[0, spoken(sh.say)]] });
  });
  const paths = await freeVoicePaths(lines, {}, cast);
  const voice = [], files = [];
  for (const l of lines) { files[l.i] = paths.get(l); voice[l.i] = probe(files[l.i]); }
  return { voice, files };
}

/** the soundtrack (owner 2026-12-05): recorded library sounds only (picked by id, seeded variations), one music track
 *  (builds under the reels, one hit on VS then a beat of silence, low under the story, out with a hit on the twist,
 *  softer for the ending), a room bed per shot, max 3 SFX at once, narration always on top (music + beds duck under it).
 *  Returns { pcm, report } (report: dropped SFX, SFX louder than the voice, clipping before the master). */
function mix(script, rooms, C, files, duration, hookAudio = null) {
  const n = Math.ceil(duration * RATE);
  const out = new Float32Array(n), music = new Float32Array(n), beds = new Float32Array(n), voiceBus = new Float32Array(n);
  const report = { dropped: [], louderThanVoice: [], missing: [], music: null, beds: [] };
  const seed = script.seed ?? `${script.title}|${script.nightmare}|${script.savior}`;
  const add = (bus, a, at, gain, max = Infinity, fade = 0.012) => {
    const o = Math.round(at * RATE);
    const m = Math.min(a.length, Math.round(max * RATE), n - o);
    const fo = Math.round(fade * RATE * 8), fi = Math.round(fade * RATE);
    for (let i = Math.max(0, -o); i < m; i++) bus[o + i] += a[i] * gain * Math.min(1, (i + 1) / fi, (m - i) / fo);
  };
  const storyStart = C.T.hook ? HOOK.end : 0;
  // ---- voice (story lines + hook narration) on its own bus
  const speech = [...C.speech.map((s) => ({ ...s, file: files[s.shot] })), ...(hookAudio?.lines ?? [])];
  const voiceRms = [];
  for (const s of speech) {
    if (!s.file) continue;
    const x = decode(s.file, 'highpass=f=80,acompressor=threshold=-18dB:ratio=3:attack=5:release=80');
    add(voiceBus, x, s.start, 1.0);
    let a = 0, k = 0; for (const v of x) if (Math.abs(v) > 0.02) { a += v * v; k++; }
    if (k) voiceRms.push(Math.sqrt(a / k));
  }
  const vRef = voiceRms.length ? voiceRms.sort((a, b) => a - b)[voiceRms.length >> 1] : 0.1;
  // ---- whispered names (on the voice bus: they are the voice of the hook)
  for (const w of hookAudio?.names ?? []) add(voiceBus, decode(w.file), w.at, w.gain ?? 1.5);
  // talking envelope (attack 30 ms, release 400 ms) for the ducking
  const talk = new Float32Array(n);
  { let e = 0; const att = 1 - Math.exp(-1 / (0.03 * RATE)), rel = 1 - Math.exp(-1 / (0.4 * RATE)); for (let i = 0; i < n; i++) { const v = Math.abs(voiceBus[i]) > 0.015 ? 1 : 0; e += (v - e) * (v > e ? att : rel); talk[i] = e; } }
  // ---- music: one track for the whole video
  const twistShot = script.shots?.findIndex((s) => s.twist || (s.beat ?? 0) >= 5) ?? -1;
  const endShot = script.shots?.findIndex((s) => (s.beat ?? 0) >= 6) ?? -1;
  const at = (si) => (si >= 0 ? C.T.shots[si]?.start ?? null : null);
  const tw = at(twistShot), en = at(endShot);
  const m = sound(['music', 'music_dark'][hashSeed(seed) % 2], seed);
  if (m) {
    const vsAt = C.T.hook ? HOOK.vs.start : null;
    // start so the build peaks on the VS hit
    const from = vsAt != null && m.build ? Math.max(0, m.build.end - vsAt) : 0;
    const track = looped(m.x, duration + 1, from);
    let gs = 0; const k = 1 - Math.exp(-1 / (0.02 * RATE));
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      let g;
      if (vsAt != null && t < vsAt) g = 0.55 + 0.45 * (t / vsAt);                     // builds under the reels
      else if (vsAt != null && t < storyStart + 0.4) g = 0;                            // VS: hit, then a beat of silence
      else if (tw != null && t >= tw - 0.15 && (en == null || t < en)) g = 0;          // out on the twist
      else if (en != null && t >= en) g = 0.32 * Math.min(1, (t - en) / 1.2);          // back softer for the ending
      else g = 0.42 * Math.min(1, (t - storyStart - 0.4) / 1.5);                       // low under the story
      gs += (g - gs) * k;
      music[i] = track[i] * gs;
    }
    report.music = { file: m.file, from: Math.round(from * 10) / 10, twist: tw, ending: en };
    if (tw != null) { const hit = sound('drone_hit', seed, 7); if (hit) add(out, hit.x, tw - 0.1, 0.8); }
  }
  // ---- room beds per shot (inserts keep the last room's bed), fades at changes
  let lastRoom = rooms[script.room] ?? null;
  for (const sh of C.T.shots) {
    if (sh.kind === 'end' || sh.start < storyStart) continue;
    const room = rooms[sh.room] ?? lastRoom; lastRoom = room ?? lastRoom;
    const b = sound(bedFor(room), seed);
    if (!b) continue;
    const len = sh.end - sh.start + 0.3;
    add(beds, looped(b.x, len, sh.start % (b.x.length / RATE)), sh.start, 1.0, len, 0.15);
    if (!report.beds.includes(b.id)) report.beds.push(b.id);
  }
  // ---- SFX: max 3 at once (a sound counts for its first 1.2 s, its attack). Over 3: the lowest priority goes (big hits
  //      win over texture), logged. Then each kept sound is checked against the voice level.
  const PRIORITY = (id) => ({ landing_boom: 5, sub_boom: 4, drone_hit: 4, stinger: 4, vs_clash: 4, slam: 3, door_slam: 3, glass_shatter: 3 }[id] ?? (library().sounds[id]?.intensity ?? 1));
  const uses = {}, placed = [];
  for (const c of [...C.cues].sort((a, b) => a.at - b.at)) {
    const id = resolveId(c.name);
    if (!id) { report.missing.push(c.name); continue; }
    uses[id] = (uses[id] ?? 0) + 1;
    const s = sound(id, seed, uses[id]);
    let x = s.x;
    if (c.pitch && c.pitch !== 1) { const k = c.pitch, y = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < y.length; i++) y[i] = x[Math.floor(i * k)]; x = y; }
    const len = Math.min(x.length / RATE, c.max ?? 6);
    const start = c.endAt ? c.at - len : c.at;
    // a riser / reverse whoosh is loud at its END (it leads into the hit): its "attack" window is its last 1.2 s
    const busy = c.endAt ? [start + len - 1.2, start + len] : [start, start + Math.min(len, 1.2)];
    placed.push({ c, id, s, x, len, start, busy, pr: PRIORITY(id), keep: true });
  }
  for (const p of placed) {
    if (p.id === 'reel_tick') continue;
    const over = placed.filter((q) => q.keep && q !== p && q.id !== 'reel_tick' && q.busy[0] < p.busy[1] && q.busy[1] > p.busy[0]);
    if (over.length < 3) continue;
    const loser = [...over, p].sort((a, b) => a.pr - b.pr || b.start - a.start)[0];
    if (!loser.keep) continue;
    loser.keep = false;
    report.dropped.push({ at: Math.round(loser.c.at * 100) / 100, id: loser.id });
  }
  for (const p of placed.filter((q) => q.keep)) {
    // louder than the narration? (the sound's loudest 400 ms vs the median voice level) -> logged and pulled to 1 dB under it
    let gain = p.c.gain;
    const lvl = 10 ** (p.s.loudness / 20) * gain;
    if (lvl > vRef && p.c.at >= storyStart) { gain *= (vRef * 0.89) / lvl; report.louderThanVoice.push({ at: Math.round(p.c.at * 100) / 100, id: p.id, over_db: Math.round(20 * Math.log10(lvl / vRef) * 10) / 10, fixed: 'lowered to -1 dB under the voice' }); }
    add(out, p.x, p.start, gain, p.len, p.c.max ? 0.06 : 0.012);
  }
  // ---- the mix: narration on top, music -10 dB and beds -6 dB under it
  for (let i = 0; i < n; i++) out[i] += voiceBus[i] + music[i] * (1 - 0.68 * talk[i]) + beds[i] * (1 - 0.5 * talk[i]);
  let clip = 0;
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const v = out[i] * Math.min(1, (n - i) / (RATE * 0.25));
    if (Math.abs(v) >= 0.999) clip++;
    const l = Math.abs(v) > 0.9 ? Math.sign(v) * (0.9 + 0.09 * Math.tanh((Math.abs(v) - 0.9) / 0.09)) : v;
    pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l)) * 32767), i * 2);
  }
  report.clippedSamplesBeforeMaster = clip;
  return { pcm, report };
}
const hashSeed = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** the after-render audio check, with a backstop: a true peak over -1 dB (AAC overshoot) turns the audio track down by
 *  the overshoot and re-encodes only the audio (logged as tpFix) */
function trueFix(file) {
  const a = audioCheck(file);
  if (!(a.truePeak > -1)) return a;
  const db = -(a.truePeak + 1.3), tmp = file.replace(/\.mp4$/, '.tpfix.mp4');
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-c:v', 'copy', '-af', `volume=${db.toFixed(2)}dB`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp], { windowsHide: true });
  if (r.status !== 0) return { ...a, tpFix: 'failed' };
  renameSync(tmp, file);
  return { ...audioCheck(file), tpFix: { before: a.truePeak, lufsBefore: a.lufs, gainDb: Math.round(db * 10) / 10 } };
}
/** the after-render audio check: integrated loudness + true peak of the finished file */
function audioCheck(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 << 20 });
  const s = r.stderr ?? '';
  const tail = s.slice(s.lastIndexOf('Summary:'));
  const I = Number((/I:\s+(-?[\d.]+) LUFS/.exec(tail) ?? [])[1]);
  const TP = Number((/Peak:\s+(-?[\d.]+) dBFS/.exec(tail) ?? [])[1]);
  return { lufs: I, truePeak: TP, ok: Math.abs(I + 14) <= 1.5 && TP <= -0.9 };
}

/** the hook's voice: the narrator's two lines + the question, and the whispered card names (all free, cached) */
async function makeHookAudio(C, script) {
  if (!C.T.hook) return null;
  const say = (w) => w.map((x) => x.replace(/[[\]{}]/g, '')).join(' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
  const q = spoken(script.hook_question ?? '').toLowerCase().replace(/^./, (c) => c.toUpperCase());
  const texts = [...HOOK_CAPTIONS.map((c) => say(c.words)), q].filter(Boolean);
  const lines = texts.map((text) => ({ length: 99, chunks: [[0, text]] }));
  const paths = await freeVoicePaths(lines, {}, { narrator: NARRATOR });
  const out = { lines: [], names: [] };
  C.T.hook.every = [];
  lines.forEach((l, i) => {
    const file = paths.get(l), len = probe(file);
    const start = i < HOOK_CAPTIONS.length ? HOOK_CAPTIONS[i].at : HOOK.vs.start + HOOK_QUESTION_AT;
    out.lines.push({ file, start, length: len });
    const words = i < HOOK_CAPTIONS.length ? HOOK_CAPTIONS[i].words.length : q.split(' ').length;
    C.T.hook.every.push(Math.round((len * 0.92 / words) * 1000) / 1000);
  });
  const nm = ROSTER.nightmares.find((c) => c.id === script.nightmare), sv = ROSTER.saviors.find((c) => c.id === script.savior);
  // (owner 2026-12-05 round 4) every name is a cached ElevenLabs whisper: audio/names/<id>_<role>.wav (eleven-names.mjs)
  out.missingNames = [];
  for (const [c, at, role] of [[nm, HOOK.top.start + HOOK.top.spin + NAME_AT, 'nightmare'], [sv, HOOK.bottom.start + HOOK.bottom.spin + NAME_AT, 'savior']]) {
    if (!c) continue;
    const f = join(AUDIO, 'names', `${c.id}_${role}.wav`);
    if (existsSync(f)) out.names.push({ file: f, at }); else out.missingNames.push(c.id);
  }
  return out;
}

/** master to -14 LUFS / true peak -1 dB (two-pass loudnorm on the mix) -> the -af string */
function masterFilter(pcmFile) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', pcmFile, '-af', 'loudnorm=I=-13.6:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 << 20 });
  const e = r.stderr ?? '', j0 = e.lastIndexOf('{'), j = JSON.parse(e.slice(j0, e.indexOf('}', j0) + 1));
  return `loudnorm=I=-13.6:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true,aresample=192000,alimiter=limit=0.75:attack=1:release=60:level=false,aresample=48000`;
}


async function renderRange(data, [a, b], file, logs = null) {
  const { page, close } = await openPage({ module: 'page.js' });
  try {
    await page.evaluate((d) => window.loadVideo(d), data);
    const enc = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-vcodec', 'mjpeg', '-i', 'pipe:0',
      '-vf', 'scale=1080:1920:out_range=tv:out_color_matrix=bt709,setsar=1,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p',
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', file], { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] });
    const done = once(enc, 'close');
    enc.stdin.on('error', () => {});
    for (let f = a; f < b; f++) {
      const jpeg = Buffer.from(await page.evaluate((t) => window.captureFrame(t), f / FPS), 'base64');
      if (!enc.stdin.write(jpeg)) await once(enc.stdin, 'drain');
    }
    enc.stdin.end();
    logs?.push(await page.evaluate(() => window.frameLog()));
    const [code] = await done;
    if (code !== 0) throw new Error(`ffmpeg ${code}`);
  } finally { await close(); }
}

const LIFT_BELOW = 45, LIFT_TO = 54, INSERT_MAX = 80; // (owner 2026-12-05) bright inserts capped at Y≈80
/** the lift for a picture of average luma y: gain first (keeps contrast), a little screen only if still short */
async function liftFor(y, probe) {
  if (y >= LIFT_BELOW) return [0, y];
  const g = Math.round(Math.min(1, Math.max(0.05, LIFT_TO / Math.max(4, y) - 1)) * 100) / 100;
  let after = await probe({ g });
  if (after >= LIFT_TO - 4) return [{ g }, after];
  const s = Math.round(Math.min(0.45, (LIFT_TO - after) / (167 * (1 - after / 255))) * 100) / 100;
  after = await probe({ g, s });
  return [{ g, s }, after];
}
async function probeLifts(data) {
  const { page, close } = await openPage({ module: 'page.js' });
  const out = [];
  try {
    await page.evaluate((d) => window.loadVideo(d), data);
    if (data.T.hook) {
      const y = await page.evaluate(() => window.probeHook(null));
      const [lift, after] = await liftFor(y, (l) => page.evaluate((x) => window.probeHook(x), l));
      data.T.hookLift = lift;
      out.hook = { y: Math.round(y), lift, after: Math.round(after) };
    }
    for (const [i, shot] of data.T.shots.entries()) {
      // short blackout beats on purpose (<= 1 s, marked blackout) stay dark
      if (shot.blackout && shot.end - shot.start <= 1) { out.push({ shot: i, y: null, lift: 0 }); continue; }
      const y = await page.evaluate((k) => window.probeShot(k, 0), i);
      if (shot.kind === 'insert' && y > INSERT_MAX) {
        const lift = { d: Math.round((1 - (INSERT_MAX - 2) / y) * 100) / 100 };
        const after = await page.evaluate(([k, x]) => window.probeShot(k, x), [i, lift]);
        out.push({ shot: i, kind: shot.kind, y: Math.round(y), lift, after: Math.round(after) }); shot.lift = lift; continue;
      }
      const [lift, after] = await liftFor(y, (l) => page.evaluate(([k, x]) => window.probeShot(k, x), [i, l]));
      out.push({ shot: i, kind: shot.kind, y: Math.round(y), lift, after: Math.round(after) });
      shot.lift = lift;
    }
    // captions off heads, name banners off bodies
    const ov = await page.evaluate(() => window.planOverlays());
    ov.capY.forEach((y, i) => { data.T.caps[i].y = y; });
    ov.revealY.forEach((y, i) => { data.T.reveals[i].y = y; });
    for (const { shot: si, dy, zoom } of ov.cams) { const c = data.T.shots[si].cam; for (const k of new Set([c.from, c.to].filter(Boolean))) { if (zoom) k.zoom *= zoom; k.cy += dy; } }
    out.overlays = { moved: ov.moved, blocked: ov.blocked };
  } finally { await close(); }
  return out;
}

/** average luma per shot of the finished video (4 samples a second), for the report */
async function measureShots(file, T, lifts) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'fps=4,scale=108:-1,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-'], { windowsHide: true, maxBuffer: 64 << 20 });
  const samples = [];
  let at = null;
  for (const line of r.stdout.toString().split(/\r?\n/)) {
    const m = /pts_time:([\d.]+)/.exec(line); if (m) at = Number(m[1]);
    const y = /YAVG=([\d.]+)/.exec(line); if (y && at != null) samples.push([at, Number(y[1])]);
  }
  const avg = (a, b) => { const v = samples.filter(([t]) => t >= a && t < b).map(([, y]) => y); return v.length ? Math.round(v.reduce((p, q) => p + q, 0) / v.length) : null; };
  const out = [];
  if (T.hook) out.push({ shot: 'hook', start: 0, end: T.shots[0]?.start ?? 0, y: avg(0, T.shots[0]?.start ?? 0) });
  T.shots.forEach((s, i) => out.push({ shot: i, kind: s.kind, start: Math.round(s.start * 10) / 10, end: Math.round(s.end * 10) / 10, y: avg(s.start, s.end), lifted: lifts[i]?.lift || 0 }));
  return out;
}

/** render a script. options: hook (default true), hookOnly, workers, frames [a,b] (no sound) */
export async function renderVideo(script, output, { hookOnly = false, workers = 4, frames = null } = {}) {
  const t0 = Date.now();
  const { rigs, rooms } = await loadAssets(script);
  let voice = [], files = [];
  if (!hookOnly) ({ voice, files } = await voiceScript(script, rigs));
  const tVoice = Date.now();
  const C = hookOnly ? compile({ ...script, shots: [] }, { rigs, rooms, voice: [], endSeconds: 0.01 }) : compile(script, { rigs, rooms, voice });
  if (hookOnly) { C.T.shots = [{ kind: 'end', start: HOOK.end, end: HOOK.end + 0.01 }]; C.T.duration = HOOK.end; }
  const hookAudio = frames ? null : await makeHookAudio(C, script);
  const duration = C.T.duration;
  const total = Math.round(duration * FPS);
  const scratch = await mkdtemp(join(tmpdir(), 'nw-'));
  await mkdir(dirname(output), { recursive: true });
  try {
    const data = { rigs, rooms, T: C.T };
    // brightness probe: every shot is drawn at 3 moments; a shot under 45 gets an auto-lift (logged) aimed at ~54
    const lifts = hookOnly ? [] : await probeLifts(data);
    const range = frames ?? [0, total];
    const n = Math.max(1, Math.min(workers, Math.ceil((range[1] - range[0]) / 60)));
    const parts = [];
    const step = Math.ceil((range[1] - range[0]) / n);
    for (let i = 0; i < n; i++) parts.push([range[0] + i * step, Math.min(range[1], range[0] + (i + 1) * step)]);
    const files2 = parts.map((_, i) => join(scratch, `part${i}.mp4`));
    const frameLogs = [];
    let audioReport = null;
    await Promise.all(parts.map((p, i) => renderRange(data, p, files2[i], frameLogs)));
    const tFrames = Date.now();
    await writeFile(join(scratch, 'list.txt'), files2.map((f) => `file '${f.replace(/\\/g, '/')}'`).join('\n'));
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(scratch, 'list.txt')];
    if (!frames) {
      const mixed = mix(script, rooms, C, files, duration, hookAudio);
      audioReport = mixed.report;
      await writeFile(join(scratch, 'mix.pcm'), mixed.pcm);
      args.push('-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', join(scratch, 'mix.pcm'), '-c:v', 'copy', '-af', masterFilter(join(scratch, 'mix.pcm')), '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    } else args.push('-c:v', 'copy');
    args.push('-movflags', '+faststart', output);
    const r = spawnSync('ffmpeg', args, { windowsHide: true });
    if (r.status !== 0) throw new Error(r.stderr.toString());
    const brightness = frames ? null : await measureShots(output, C.T, lifts);
    // after-render check (owner 2026-12-05): every catch is logged, nothing is silently ignored
    const sum = (k) => frameLogs.reduce((n, l) => n + (l[k] ?? 0), 0);
    const after = {
      captionOverHeadFrames: sum('capHead'), bannerOverBodyFrames: sum('revealBody'), emptyFrames: sum('empty'),
      emptyRunsOver1_5s: frameLogs.flatMap((l) => l.emptyRuns ?? []).filter((e) => e.to - e.from > 1.5).map((e) => [Math.round(e.from * 10) / 10, Math.round(e.to * 10) / 10]),
      blackFrames: frameLogs.flatMap((l) => l.black ?? []),
      brightInserts: (brightness ?? []).filter((b) => b.kind === 'insert' && b.y > INSERT_MAX + 2).map((b) => ({ shot: b.shot, y: b.y })),
      dutchOver4: C.T.shots.filter((s) => Math.abs(s.cam?.from?.rot ?? 0) > 4 || Math.abs(s.cam?.to?.rot ?? 0) > 4).map((s) => s.start),
      overlays: lifts.overlays ?? null,
      audio: frames ? null : { ...trueFix(output), ...audioReport, missingNameWhispers: hookAudio?.missingNames ?? [] },
    };
    const stats = { duration, frames: range[1] - range[0], workers: n, voiceSeconds: (tVoice - t0) / 1000, frameSeconds: (tFrames - tVoice) / 1000, totalSeconds: (Date.now() - t0) / 1000 };
    await writeFile(output.replace(/\.mp4$/, '.timeline.json'), JSON.stringify({ stats, after, brightness, framing: C.framing, lifts: lifts.filter((l) => l.lift), hookLift: lifts.hook, fallbacks: C.fallbacks, T: C.T, cues: C.cues.length }, null, 1));
    return { output, stats, after, brightness, lifts, framing: C.framing, fallbacks: C.fallbacks, T: C.T };
  } finally { await rm(scratch, { recursive: true, force: true }); }
}

/**
 * the stills review step: one PNG per shot (the frame the video will show at 55% of the shot, lift applied) + a
 * contact sheet. The customer reads these and may write a fix per scene before the final render. Free (voice is the
 * local Kokoro and is cached for the final render).
 */
export async function renderStills(script, outDir) {
  const { rigs, rooms } = await loadAssets(script);
  const { voice } = await voiceScript(script, rigs);
  const C = compile(script, { rigs, rooms, voice });
  const data = { rigs, rooms, T: C.T };
  const lifts = await probeLifts(data);
  await mkdir(outDir, { recursive: true });
  const { page, close } = await openPage({ module: 'page.js' });
  const files = [];
  try {
    await page.evaluate((d) => window.loadVideo(d), data);
    await page.evaluate((l) => window.setLifts(l), C.T.shots.map((_, i) => lifts[i]?.lift ?? null));
    for (let i = 0; i < C.T.shots.length; i++) {
      const kind = await page.evaluate((k) => window.drawStill(k), i);
      if (kind === 'end') continue;
      const f = join(outDir, `shot_${String(i).padStart(2, '0')}.png`);
      await writeFile(f, await canvasPng(page));
      files.push({ shot: i, file: f, say: script.shots?.[i]?.say ?? null });
    }
  } finally { await close(); }
  const sheet = join(outDir, 'stills_sheet.png');
  const cols = 6;
  const layout = files.map((_, i) => `${(i % cols) * 240}_${Math.floor(i / cols) * 427}`).join('|');
  const graph = files.map((_, i) => `[${i}]scale=240:427[s${i}]`).join(';') + ';' + files.map((_, i) => `[s${i}]`).join('') + `xstack=inputs=${files.length}:layout=${layout}:fill=black`;
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...files.flatMap((f) => ['-i', f.file]), '-filter_complex', graph, sheet], { windowsHide: true });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  return { stills: files, sheet, fallbacks: C.fallbacks, framing: C.framing, duration: C.T.duration };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const file = args.find((a) => a.endsWith('.json'));
  const out = resolve(args.find((a) => a.endsWith('.mp4')) ?? join(root, 'artifacts/nightmare-wheel', `${(file ?? 'hook').split(/[\\/]/).pop().replace('.json', '')}.mp4`));
  const hookOnly = args.includes('--hook-only');
  const wi = args.indexOf('--workers');
  const fi = args.indexOf('--frames');
  const script = file ? JSON.parse(await readFile(resolve(file), 'utf8')) : { nightmare: args[args.indexOf('--pick') + 1] ?? 'bloody_mary', savior: args[args.indexOf('--pick') + 2] ?? 'medusa', hook_question: 'DO YOU MAKE IT TO [MORNING]?', shots: [] };
  const res = await renderVideo(script.script ?? script, out, { hookOnly: hookOnly || !file, workers: wi > 0 ? Number(args[wi + 1]) : 4, frames: fi > 0 ? args[fi + 1].split(':').map(Number) : null });
  console.log(JSON.stringify(res.stats));
  console.log('after-render check:', JSON.stringify(res.after));
  if (res.brightness) console.log('brightness per shot:', res.brightness.map((b) => `${b.shot}:${b.y}${b.lifted ? '^' : ''}`).join(' '));
  console.log('framing:', Math.round(res.framing.closeShare * 100) + '% medium or closer;', res.framing.notes.length, 'changes');
  if (res.fallbacks.length) console.log(`${res.fallbacks.length} fallbacks:`, JSON.stringify(res.fallbacks.slice(0, 30)));
  console.log(res.output);
}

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
import { RATE, AUDIO } from './audio.mjs';
import { mixSoundtrack, master, wav16 } from './mix.mjs';
import { existsSync, renameSync } from 'node:fs';
import { freeVoicePaths } from '../horror-template/free-voice.mjs';
import { HOOK, ROSTER, HOOK_CAPTIONS, HOOK_QUESTION_AT, NAME_AT } from './hook.js';
import { hookIssues } from './overlays.js';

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
// (round 5) the narrator: Kokoro by default, or ElevenLabs ({ engine: 'eleven', voice }) for narrator lines
let narratorSpec = null;
export const setNarrator = (spec) => { narratorSpec = spec?.engine === 'eleven' ? spec : null; };
async function narrate(lines, cast) {
  if (!narratorSpec) return freeVoicePaths(lines, {}, cast);
  const { elevenVoicePaths } = await import('./eleven-voice.mjs');
  const mine = lines.filter((l) => !l.speaker), rest = lines.filter((l) => l.speaker);
  const a = await elevenVoicePaths(mine, narratorSpec), b = rest.length ? await freeVoicePaths(rest, {}, cast) : new Map();
  return new Map([...a, ...b]);
}

export async function voiceScript(script, rigs) {
  const lines = [];
  const cast = { narrator: NARRATOR };
  script.shots.forEach((sh, i) => {
    if (!sh.say) return;
    const who = sh.speaker && rigs[sh.speaker]?.voice ? sh.speaker : null;
    if (who) cast[who] = rigs[who].voice;
    lines.push({ i, speaker: who ?? undefined, length: 99, chunks: [[0, spoken(sh.say)]] });
  });
  const paths = await narrate(lines, cast);
  const voice = [], files = [];
  for (const l of lines) { files[l.i] = paths.get(l); voice[l.i] = probe(files[l.i]); }
  return { voice, files };
}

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
  const paths = await narrate(lines, { narrator: NARRATOR });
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
    console.error("planner boxes", JSON.stringify(await page.evaluate(() => window.boxStats)));
    ov.capY.forEach((y, i) => { data.T.caps[i].y = y; });
    ov.revealY.forEach((y, i) => { data.T.reveals[i].y = y; });
    // the planner's final cameras (face pass, banner + caption moves)
    ov.finalCams.forEach((c, si) => { if (!c) return; const sh = data.T.shots[si]; const same = sh.cam.to === sh.cam.from; Object.assign(sh.cam.from, c.from); if (c.to && !same) Object.assign(sh.cam.to, c.to); });
    // (round 9) a character stepped aside so it no longer covers a face: the same move on the render pages' data
    for (const m of ov.covers ?? []) {
      if (!m.dx) continue;
      const ch = (data.T.shots[m.shot]?.chars ?? []).find((c) => c.id === m.front);
      if (!ch) continue;
      ch.base.x += m.dx;
      for (const sg of ch.segs ?? []) if (sg.path) sg.path = { ...sg.path, from: [sg.path.from[0] + m.dx, sg.path.from[1]], to: [sg.path.to[0] + m.dx, sg.path.to[1]] };
    }
    out.overlays = { moved: ov.moved, blocked: ov.blocked, faces: ov.faces, covers: ov.covers };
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

/** render a script. options: hook (default true), hookOnly, workers, frames [a,b] (no sound), until = stop after this
 *  many seconds, with sound (the creator hub's 5-second preview: the wheels, before any story is written) */
export async function renderVideo(script, output, { hookOnly = false, workers = 4, frames = null, until = null } = {}) {
  const t0 = Date.now();
  const { rigs, rooms } = await loadAssets(script);
  let voice = [], files = [];
  if (!hookOnly) ({ voice, files } = await voiceScript(script, rigs));
  const tVoice = Date.now();
  const C = hookOnly ? compile({ ...script, shots: [] }, { rigs, rooms, voice: [], endSeconds: 0.01 }) : compile(script, { rigs, rooms, voice });
  // (round 6) the hook must have one card per slot and no two cards overlapping, or the render stops here
  if (C.T.hook) { const bad = hookIssues({ nightmare: script.nightmare, savior: script.savior }); if (bad.length) throw new Error('HOOK_CARDS_OVERLAP: ' + JSON.stringify(bad.slice(0, 3))); }
  if (hookOnly) { C.T.shots = [{ kind: 'end', start: HOOK.end, end: HOOK.end + 0.01 }]; C.T.duration = Math.min(HOOK.end, until ?? HOOK.end); }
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
      // (owner 2026-12-05 round 4) three stems, checked against each other, mastered to -14 LUFS / TP -1 dB;
      // the stems (at the master gain, before the limiter) are saved next to the video: <name>_stems/{voice,sfx,music}.wav
      const mixed = mixSoundtrack(script, rooms, C, files, duration, hookAudio);
      const mastered = master(mixed.master);
      audioReport = { ...mixed.report, masterGainDb: mastered.gainDb, masterLufs: mastered.lufs };
      const stemDir = output.replace(/\.mp4$/, '_stems');
      await mkdir(stemDir, { recursive: true });
      const sg = 10 ** (mastered.gainDb / 20);
      for (const k of ['voice', 'sfx', 'music']) { const s = mixed[k]; for (let i = 0; i < s.length; i++) s[i] *= sg; await writeFile(join(stemDir, `${k}.wav`), wav16(s)); }
      await writeFile(join(scratch, 'mix.wav'), wav16(mastered.y));
      args.push('-i', join(scratch, 'mix.wav'), '-c:v', 'copy', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    } else args.push('-c:v', 'copy');
    args.push('-movflags', '+faststart', output);
    const r = spawnSync('ffmpeg', args, { windowsHide: true });
    if (r.status !== 0) throw new Error(r.stderr.toString());
    const brightness = frames ? null : await measureShots(output, C.T, lifts);
    // after-render check (owner 2026-12-05): every catch is logged, nothing is silently ignored
    const sum = (k) => frameLogs.reduce((n, l) => n + (l[k] ?? 0), 0);
    const after = {
      captionOverHeadFrames: sum('capHead'), bannerOverBodyFrames: sum('revealBody'), endCardTextOverlapFrames: sum('endOverlap'), hookCardIssues: 0, faceHiddenFrames: sum('faceHidden'), faceHiddenAt: frameLogs.flatMap((l) => l.faceHiddenAt ?? []).slice(0, 20), nameDupesRemoved: C.nameDupes ?? [], emptyFrames: sum('empty'), backCloseFrames: sum('backClose'), backCloseAt: frameLogs.flatMap((l) => l.backCloseAt ?? []).slice(0, 20), lyingInAirFrames: sum('air'), lyingInAirAt: frameLogs.flatMap((l) => l.airAt ?? []).slice(0, 20), faceCoveredFrames: sum('covered'), faceCoveredAt: frameLogs.flatMap((l) => l.coveredAt ?? []).slice(0, 20),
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
export async function renderStills(script, outDir, { onProgress = null } = {}) {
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
      await onProgress?.('still', i + 1, C.T.shots.length);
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
  const ni = args.indexOf('--narrator');
  if (ni > 0) setNarrator({ engine: 'eleven', voice: args[ni + 1] });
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

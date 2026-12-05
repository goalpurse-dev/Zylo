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
import { SOUNDS, tick, roomBed, RATE } from './sounds.mjs';
import { freeVoicePaths } from '../horror-template/free-voice.mjs';
import { HOOK, ROSTER } from './hook.js';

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

function mix(script, rooms, C, files, duration) {
  const n = Math.ceil(duration * RATE);
  const out = new Float32Array(n);
  const add = (a, at, gain, max = Infinity) => {
    const o = Math.round(at * RATE);
    const m = Math.min(a.length, Math.round(max * RATE), n - o);
    for (let i = 0; i < m; i++) out[o + i] += a[i] * gain * Math.min(1, (i + 1) / 60, (m - i) / 600);
  };
  // the room bed under the story, ducked under the narration
  const storyStart = C.T.hook ? HOOK.end : 0;
  const mainRoom = rooms[script.room] ?? rooms[script.shots.find((s) => rooms[s.room])?.room];
  const bed = roomBed(mainRoom?.bed ?? 'house', duration - storyStart + 0.5);
  const talking = new Float32Array(n);
  for (const s of C.speech) for (let i = Math.round(s.start * RATE); i < Math.min(n, Math.round((s.start + s.length) * RATE)); i++) talking[i] = 1;
  let duck = 0;
  for (let i = Math.round(storyStart * RATE), j = 0; i < n; i++, j++) {
    duck += (talking[i] - duck) * (talking[i] > duck ? 0.0008 : 0.00008);
    out[i] += (bed[j] ?? 0) * 1.6 * (1 - 0.45 * duck) * Math.min(1, j / (RATE * 0.8));
  }
  // heartbeat speeds up through the story
  for (let tt = storyStart + (duration - storyStart) * 0.3; tt < duration - 3; tt += 60 / (90 + 60 * (tt - storyStart) / (duration - storyStart))) add(SOUNDS.heartbeat(), tt, 0.09, 0.5);
  // cues
  const made = new Map();
  for (const c of C.cues) {
    const key = c.pitch ? `${c.name}:${c.pitch.toFixed(2)}` : c.name;
    let a = made.get(key);
    if (!a) { a = c.name === 'tick' ? tick(c.pitch ?? 1) : (SOUNDS[c.name] ?? (() => { C.fallbacks.push({ shot: null, what: 'sound', wanted: c.name, used: null }); return new Float32Array(1); }))(); made.set(key, a); }
    add(a, c.at, c.gain, 6);
  }
  // the voice on top
  for (const s of C.speech) add(decode(files[s.shot], 'highpass=f=80,acompressor=threshold=-18dB:ratio=3:attack=5:release=80'), s.start, 1.05);
  // soft limit -> s16
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const v = out[i] * Math.min(1, (n - i) / (RATE * 0.2));
    const l = Math.abs(v) > 0.88 ? Math.sign(v) * (0.88 + 0.1 * Math.tanh((Math.abs(v) - 0.88) / 0.1)) : v;
    pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l)) * 32767), i * 2);
  }
  return pcm;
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
    for (const { shot: si, dy } of ov.cams) { const c = data.T.shots[si].cam; for (const k of new Set([c.from, c.to].filter(Boolean))) k.cy += dy; }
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
    await Promise.all(parts.map((p, i) => renderRange(data, p, files2[i], frameLogs)));
    const tFrames = Date.now();
    await writeFile(join(scratch, 'list.txt'), files2.map((f) => `file '${f.replace(/\\/g, '/')}'`).join('\n'));
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(scratch, 'list.txt')];
    if (!frames) {
      await writeFile(join(scratch, 'mix.pcm'), mix(script, rooms, C, files, duration));
      args.push('-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', join(scratch, 'mix.pcm'), '-c:v', 'copy', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '160k', '-shortest');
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

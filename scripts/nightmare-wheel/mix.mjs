// NIGHTMARE WHEEL: the soundtrack mixer (owner 2026-12-05 round 4: "the voice gets buried").
// Three stems, all measured with BS.1770 K-weighted loudness in 400 ms windows (10 ms hop):
//   voice  narration (high-pass 80 Hz + light compression, every line evened to one level) + the whispered names
//          (set 1 dB over the voice level: the loudest thing at that moment)
//   sfx    library sounds; max 3 at once (priority), each placed at a target under the voice level V:
//          big hits V-5, others V-8 in gaps, V-14 when they land on speech
//   music  one music track + the room beds; ducked 11 dB (beds 10 dB) under speech with 250 ms ramps, short pauses held
//          (no pumping)
// Then a ceiling pass per stem, repeated until the check is clean (max 4 passes):
//   while someone speaks: sfx <= min(V-13, voice-12.5), music <= min(V-17, voice-11)   (spec: >= 12 / 15-20 dB, check 10)
//   in gaps:              sfx <= V-4, music <= V-6
// Master: gain to -14 LUFS integrated, 4x oversampled limiter (true peak -1 dB), re-measured and corrected.
import { spawnSync } from 'node:child_process';
import { RATE, sound, looped, resolveId, bedFor, library } from './audio.mjs';
import { HOOK } from './hook.js';

const HOP = Math.round(RATE * 0.01);          // 10 ms
const WIN = Math.round(RATE * 0.4);            // 400 ms (momentary loudness)
export const RULES = { sfxTalk: 13, musicTalk: 12, sfxMin: 12.5, musicMin: 11, sfxGap: 4, musicGap: 6, check: 10 };
const BIG = new Set(['landing_boom', 'vs_clash', 'stinger', 'drone_hit', 'sub_boom', 'thunder']);

export function decode(file, filter = 'anull') {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-af', filter, '-ar', String(RATE), '-ac', '1', '-f', 'f32le', 'pipe:1'], { windowsHide: true, maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
}

// ---------------------------------------------------------------- loudness (BS.1770, 48 kHz K-weighting)
function kSq(x) {
  const out = new Float64Array(x.length + 1);
  const A = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585];
  const B = [1, -2, 1, -1.99004745483398, 0.99007225036621];
  let ax1 = 0, ax2 = 0, ay1 = 0, ay2 = 0, bx1 = 0, bx2 = 0, by1 = 0, by2 = 0, s = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const y = A[0] * v + A[1] * ax1 + A[2] * ax2 - A[3] * ay1 - A[4] * ay2; ax2 = ax1; ax1 = v; ay2 = ay1; ay1 = y;
    const z = B[0] * y + B[1] * bx1 + B[2] * bx2 - B[3] * by1 - B[4] * by2; bx2 = bx1; bx1 = y; by2 = by1; by1 = z;
    s += z * z; out[i + 1] = s;
  }
  return out;
}
const LU = (ms) => (ms > 1e-12 ? -0.691 + 10 * Math.log10(ms) : -120);
/** momentary loudness (400 ms window centred on each 10 ms hop) */
export function momentary(x) {
  const c = kSq(x), n = Math.ceil(x.length / HOP), L = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const m = k * HOP, a = Math.max(0, m - (WIN >> 1)), b = Math.min(x.length, m + (WIN >> 1));
    L[k] = LU((c[b] - c[a]) / WIN);
  }
  return L;
}
/** integrated loudness (gated, BS.1770-4) */
export function integrated(x) {
  const c = kSq(x), blocks = [];
  for (let a = 0; a + WIN <= x.length; a += WIN >> 2) blocks.push((c[a + WIN] - c[a]) / WIN);
  const abs = blocks.filter((p) => LU(p) > -70);
  if (!abs.length) return -120;
  const rel = LU(abs.reduce((s, p) => s + p, 0) / abs.length) - 10;
  const g = abs.filter((p) => LU(p) > rel);
  return LU(g.reduce((s, p) => s + p, 0) / g.length);
}
const maxMomentary = (x) => { const L = momentary(x); let m = -120; for (const v of L) if (v > m) m = v; return m; };
const median = (a) => { const s = [...a].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : -120; };

/** the voice level V (median momentary loudness of the windows with speech) + the per-hop "someone speaks" mask */
export function voiceLevel(voice) {
  const L = momentary(voice);
  const act = [...L].filter((v) => v > -45);
  const top = [...act].sort((a, b) => a - b)[Math.floor(act.length * 0.95)] ?? -20;
  const V = median(act.filter((v) => v > top - 18));
  return { V, L };
}
/** speaking mask from the voice loudness: windows within 10 dB of V; pauses under 0.5 s are held */
function speakingMask(L, V, hold = 50) {
  const s = new Uint8Array(L.length);
  for (let k = 0; k < L.length; k++) s[k] = L[k] >= V - RULES.check ? 1 : 0;
  let last = -1e9;
  for (let k = 0; k < L.length; k++) { if (s[k]) { if (k - last > 1 && k - last <= hold && last >= 0) for (let j = last + 1; j < k; j++) s[j] = 1; last = k; } }
  return s;
}

// ---------------------------------------------------------------- gain curves (dB per hop -> per sample)
/** slew-limited dB curve: moves at most `range` dB per `ramp` seconds (smooth fades, no clicks) */
function slew(target, ramp, range) {
  const step = range / Math.max(1, ramp / 0.01), out = new Float32Array(target.length);
  let g = target[0] ?? 0;
  for (let k = 0; k < target.length; k++) { const t = target[k]; g = t > g ? Math.min(t, g + step) : Math.max(t, g - step); out[k] = g; }
  return out;
}
/** look-ahead: the curve reaches a dip `ahead` seconds before it (min filter), then a moving average of `smooth` s */
function lookahead(db, ahead = 0.2, smooth = 0.15) {
  const A = Math.round(ahead / 0.01), S = Math.max(1, Math.round(smooth / 0.01)), n = db.length;
  const m = new Float32Array(n);
  for (let k = 0; k < n; k++) { let v = 0; for (let j = Math.max(0, k - A); j <= Math.min(n - 1, k + A); j++) if (db[j] < v) v = db[j]; m[k] = v; }
  const o = new Float32Array(n);
  let s = 0; const q = [];
  for (let k = 0; k < n; k++) { q.push(m[k]); s += m[k]; if (q.length > S) s -= q.shift(); o[k] = Math.min(m[k], s / q.length); }
  return o;
}
function applyDb(x, db) {
  for (let i = 0; i < x.length; i++) {
    const k = i / HOP, k0 = Math.min(db.length - 1, Math.floor(k)), k1 = Math.min(db.length - 1, k0 + 1), u = k - Math.floor(k);
    x[i] *= 10 ** ((db[k0] * (1 - u) + db[k1] * u) / 20);
  }
}
/** ceiling pass: turn the stem down wherever its momentary loudness is over ceil[k] (look-ahead, smooth) */
function ceilingPass(x, ceil) {
  const L = momentary(x), want = new Float32Array(L.length);
  let any = false;
  for (let k = 0; k < L.length; k++) { const over = L[k] - ceil[k]; want[k] = over > 0 ? -(over + 0.3) : 0; if (over > 0) any = true; }
  if (any) applyDb(x, lookahead(want));
  return any;
}

// ---------------------------------------------------------------- the check
/** stems against each other, 400 ms windows: every moment the sfx / music come within 10 dB of the voice while someone
 *  speaks (or over the gap ceilings in pauses), plus the average voice-vs-sfx / voice-vs-music gaps */
export function checkStems(voice, sfx, music, V = null) {
  const lv = voiceLevel(voice); V ??= lv.V;
  const Lv = lv.L, Ls = momentary(sfx), Lm = momentary(music);
  const speak = speakingMask(Lv, V, 0);
  const issues = [];
  const gS = [], gM = [];
  let run = null;
  const push = (k, kind, gap) => {
    const t = Math.round(k) / 100;
    if (run && run.kind === kind && t - run.to <= 0.05) { run.to = t; run.worst = Math.min(run.worst, gap); }
    else { run = { kind, from: t, to: t, worst: gap }; issues.push(run); }
  };
  for (let k = 0; k < Lv.length; k++) {
    if (speak[k]) {
      if (Ls[k] > -70) gS.push(Lv[k] - Ls[k]);
      if (Lm[k] > -70) gM.push(Lv[k] - Lm[k]);
      if (Lv[k] - Ls[k] < RULES.check) push(k, 'sfx near voice', Math.round((Lv[k] - Ls[k]) * 10) / 10);
      if (Lv[k] - Lm[k] < RULES.check) push(k, 'music near voice', Math.round((Lv[k] - Lm[k]) * 10) / 10);
    } else {
      if (Ls[k] > V - RULES.sfxGap + 0.5) push(k, 'sfx over gap ceiling', Math.round((V - Ls[k]) * 10) / 10);
      if (Lm[k] > V - RULES.musicGap + 0.5) push(k, 'music over gap ceiling', Math.round((V - Lm[k]) * 10) / 10);
    }
  }
  const avg = (a) => (a.length ? Math.round((a.reduce((s, v) => s + v, 0) / a.length) * 10) / 10 : null);
  const pct = (a) => (a.length ? Math.round((a.filter((v) => v < 15).length / a.length) * 100) : 0);
  return {
    voiceLevel: Math.round(V * 10) / 10,
    voiceVsSfx_avg_db: avg(gS), voiceVsSfx_median_db: gS.length ? Math.round(median(gS) * 10) / 10 : null,
    voiceVsMusic_avg_db: avg(gM), voiceVsMusic_median_db: gM.length ? Math.round(median(gM) * 10) / 10 : null,
    musicUnder15_pct: pct(gM),
    issues: issues.map((r) => ({ ...r, from: Math.round(r.from * 100) / 100, to: Math.round(r.to * 100) / 100 })),
  };
}

// ---------------------------------------------------------------- the mix
const hashSeed = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const toDb = (g) => 20 * Math.log10(Math.max(1e-9, g));

/** returns { voice, sfx, music, master (Float32Arrays), report } */
export function mixSoundtrack(script, rooms, C, files, duration, hookAudio = null) {
  const n = Math.ceil(duration * RATE);
  const voice = new Float32Array(n), sfx = new Float32Array(n), music = new Float32Array(n), beds = new Float32Array(n);
  const report = { dropped: [], missing: [], music: null, beds: [], passes: 0 };
  const seed = script.seed ?? `${script.title}|${script.nightmare}|${script.savior}`;
  const add = (bus, a, at, gain, max = Infinity, fade = 0.012) => {
    const o = Math.round(at * RATE);
    const m = Math.min(a.length, Math.round(max * RATE), n - o);
    const fo = Math.round(fade * RATE * 8), fi = Math.round(fade * RATE);
    for (let i = Math.max(0, -o); i < m; i++) bus[o + i] += a[i] * gain * Math.min(1, (i + 1) / fi, (m - i) / fo);
  };
  const storyStart = C.T.hook ? HOOK.end : 0;

  // ---- voice: every line evened to -20 LUFS (integrated), light compression, high-pass
  const speech = [...C.speech.map((s) => ({ ...s, file: files[s.shot] })), ...(hookAudio?.lines ?? [])];
  for (const s of speech) {
    if (!s.file) continue;
    const x = decode(s.file, 'highpass=f=80,acompressor=threshold=-22dB:ratio=2.5:attack=8:release=120:makeup=1');
    add(voice, x, s.start, 10 ** ((-20 - integrated(x)) / 20));
  }
  let { V, L: Lv } = voiceLevel(voice);
  if (!isFinite(V) || V < -60) V = -20;
  // whispered names: 1 dB over the voice level (the loudest thing at that moment)
  for (const w of hookAudio?.names ?? []) { const x = decode(w.file); add(voice, x, w.at, 10 ** ((V + 2 - maxMomentary(x)) / 20)); }
  ({ L: Lv } = voiceLevel(voice));
  const speak = speakingMask(Lv, V);
  const hops = Lv.length;

  // ---- music (one track) + beds, at their gap levels; the story envelope as before
  const twistShot = script.shots?.findIndex((s) => s.twist || (s.beat ?? 0) >= 5) ?? -1;
  const endShot = script.shots?.findIndex((s) => (s.beat ?? 0) >= 6) ?? -1;
  const at = (si) => (si >= 0 ? C.T.shots[si]?.start ?? null : null);
  const tw = at(twistShot), en = at(endShot);
  const m = sound(['music', 'music_dark'][hashSeed(seed) % 2], seed);
  if (m) {
    const vsAt = C.T.hook ? HOOK.vs.start : null;
    const from = vsAt != null && m.build ? Math.max(0, m.build.end - vsAt) : 0;
    const track = looped(m.x, duration + 1, from);
    const g0 = 10 ** ((V - RULES.musicGap - 1.5 - integrated(track.subarray(0, n))) / 20); // gap level ~V-7.5 (measured on the part that plays)
    let gs = 0; const k = 1 - Math.exp(-1 / (0.02 * RATE));
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      let g;
      if (vsAt != null && t < vsAt) g = 0.7 + 0.3 * (t / vsAt);                       // builds under the reels
      else if (vsAt != null && t < storyStart + 0.4) g = 0;                            // VS: hit, then a beat of silence
      else if (tw != null && t >= tw - 0.15 && (en == null || t < en)) g = 0;          // out on the twist
      else if (en != null && t >= en) g = 0.75 * Math.min(1, (t - en) / 1.2);          // back softer for the ending
      else g = Math.min(1, (t - storyStart - 0.4) / 1.5);                              // under the story
      gs += (g - gs) * k;
      music[i] = track[i] * gs * g0;
    }
    report.music = { file: m.file, from: Math.round(from * 10) / 10, twist: tw, ending: en };
  }
  let lastRoom = rooms[script.room] ?? null;
  for (const sh of C.T.shots) {
    if (sh.kind === 'end' || sh.start < storyStart) continue;
    const room = rooms[sh.room] ?? lastRoom; lastRoom = room ?? lastRoom;
    const b = sound(bedFor(room), seed);
    if (!b) continue;
    const len = sh.end - sh.start + 0.3;
    const g = 10 ** ((V - 15 - integrated(b.x)) / 20);
    add(beds, looped(b.x, len, sh.start % (b.x.length / RATE)), sh.start, g, len, 0.15);
    if (!report.beds.includes(b.id)) report.beds.push(b.id);
  }
  // ducking under speech: music -2 dB, beds -9 dB (+ the ceiling V-12; round 5: music ~17 dB under the voice), 250 ms ramps, starting 200 ms before the voice
  const duckM = new Float32Array(hops), duckB = new Float32Array(hops);
  for (let k = 0; k < hops; k++) { let s = 0; for (let j = k; j <= Math.min(hops - 1, k + 20); j++) if (speak[j]) { s = 1; break; } duckM[k] = s ? -2 : 0; duckB[k] = s ? -9 : 0; }
  applyDb(music, slew(duckM, 0.25, 2)); applyDb(beds, slew(duckB, 0.25, 9));
  for (let i = 0; i < n; i++) music[i] += beds[i];

  // ---- SFX: max 3 at once (priority), each at its target under V
  const PRIORITY = (id) => ({ landing_boom: 5, sub_boom: 4, drone_hit: 4, stinger: 4, vs_clash: 4, slam: 3, door_slam: 3, glass_shatter: 3 }[id] ?? (library().sounds[id]?.intensity ?? 1));
  const uses = {}, placed = [];
  const cues = [...C.cues];
  if (tw != null) cues.push({ name: 'drone_hit', at: tw - 0.1, gain: 1 });
  for (const c of cues.sort((a, b) => a.at - b.at)) {
    const id = resolveId(c.name);
    if (!id) { report.missing.push(c.name); continue; }
    uses[id] = (uses[id] ?? 0) + 1;
    const s = sound(id, seed, uses[id]);
    let x = s.x;
    if (c.pitch && c.pitch !== 1) { const k = c.pitch, y = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < y.length; i++) y[i] = x[Math.floor(i * k)]; x = y; }
    const len = Math.min(x.length / RATE, c.max ?? 6);
    const start = c.endAt ? c.at - len : c.at;
    const busy = c.endAt ? [start + len - 1.2, start + len] : [start, start + Math.min(len, 1.2)];
    placed.push({ c, id, x, len, start, busy, pr: PRIORITY(id), keep: true });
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
    const seg = p.x.subarray(0, Math.round(p.len * RATE));
    const k0 = Math.max(0, Math.floor(p.busy[0] * 100)), k1 = Math.min(hops - 1, Math.ceil(p.busy[1] * 100));
    let onSpeech = false; for (let k = k0; k <= k1; k++) if (speak[k]) { onSpeech = true; break; }
    const target = (onSpeech ? V - RULES.sfxTalk - 1 : V - (BIG.has(p.id) ? 5 : 8)) + Math.max(-12, toDb(Math.min(1, p.c.gain ?? 1)));
    add(sfx, p.x, p.start, 10 ** ((target - maxMomentary(seg)) / 20), p.len, p.c.max ? 0.06 : 0.012);
  }

  // ---- ceiling passes until the check is clean
  const ceil = (talk, min, gap) => { const c = new Float32Array(hops); for (let k = 0; k < hops; k++) c[k] = speak[k] ? Math.min(V - talk, Lv[k] - min) : V - gap; return c; };
  const cS = ceil(RULES.sfxTalk, RULES.sfxMin, RULES.sfxGap), cM = ceil(RULES.musicTalk, RULES.musicMin, RULES.musicGap);
  for (let pass = 0; pass < 4; pass++) {
    const a = ceilingPass(sfx, cS), b = ceilingPass(music, cM);
    report.passes = pass + 1;
    if (!a && !b) break;
  }
  report.check = checkStems(voice, sfx, music, V);

  // ---- sum + end fade
  const master = new Float32Array(n);
  for (let i = 0; i < n; i++) master[i] = (voice[i] + sfx[i] + music[i]) * Math.min(1, (n - i) / (RATE * 0.25));
  return { voice, sfx, music, master, report };
}

// ---------------------------------------------------------------- master: -14 LUFS, true peak -1 dB
function ffF32(x, filter) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-af', filter, '-ar', String(RATE), '-f', 'f32le', '-'], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), windowsHide: true, maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
}
export function master(x, target = -14) {
  let g = target - integrated(x), y = x;
  for (let it = 0; it < 3; it++) {
    y = ffF32(x, `volume=${g.toFixed(2)}dB,aresample=192000,alimiter=limit=0.79:attack=1:release=80:level=false,aresample=${RATE}`);
    const I = integrated(y);
    if (Math.abs(I - target) <= 0.15) break;
    g += target - I;
  }
  return { y, gainDb: Math.round(g * 10) / 10, lufs: Math.round(integrated(y) * 10) / 10 };
}

export function wav16(x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  return b;
}

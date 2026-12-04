// NIGHTMARE WHEEL sounds: all made in code (seeded, so re-renders sound the same). No sound files, no third-party
// licences (see assets/nightmare-wheel/sfx/LICENSES.md). Re-uses the Scary Stories one-shots and beds and adds the
// reel tick / whoosh / impact / bass hit and the creature + room sounds.
import { ONE_SHOTS as SCARY, bed as scaryBed } from '../horror-template/sfx.mjs';

export const RATE = 48000;
const len = (s) => Math.round(s * RATE);
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function noise(sec, seed = 1) { const r = rng(seed); const a = new Float32Array(len(sec)); for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; return a; }
function lowpass(a, hz) { const k = 1 - Math.exp(-2 * Math.PI * hz / RATE); let y = 0; for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] = y; } return a; }
function highpass(a, hz) { const k = 1 - Math.exp(-2 * Math.PI * hz / RATE); let y = 0; for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] -= y; } return a; }
function norm(a, peak = 0.9) { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < a.length; i++) a[i] *= peak / m; return a; }
const env = (i, n, att, rel) => Math.min(1, i / Math.max(1, len(att)), (n - i) / Math.max(1, len(rel)));

/** reel tick: a short click, pitch from the reel speed */
export function tick(pitch = 1) {
  const n = len(0.05); const a = new Float32Array(n); const r = rng(3);
  for (let i = 0; i < n; i++) { const t = i / RATE; a[i] = (Math.sin(2 * Math.PI * 2400 * pitch * t) * 0.6 + (r() * 2 - 1) * 0.4) * Math.exp(-t * 140); }
  return norm(highpass(a, 600), 0.8);
}
export function whoosh(sec = 0.7, seed = 5) {
  const a = noise(sec, seed); const n = a.length; const out = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) { const u = i / n; const k = 1 - Math.exp(-2 * Math.PI * (300 + 3500 * Math.sin(Math.PI * u)) / RATE); y += k * (a[i] - y); out[i] = y * Math.sin(Math.PI * u); }
  return norm(out, 0.8);
}
export function impact() {
  const n = len(1.2); const a = new Float32Array(n); const r = rng(9);
  for (let i = 0; i < n; i++) { const t = i / RATE; a[i] = Math.sin(2 * Math.PI * (55 + 80 * Math.exp(-t * 30)) * t) * Math.exp(-t * 4) + (r() * 2 - 1) * Math.exp(-t * 35) * 0.6; }
  return norm(a, 0.95);
}
export function bass() { const n = len(1.6); const a = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / RATE; a[i] = Math.sin(2 * Math.PI * (38 + 30 * Math.exp(-t * 12)) * t) * Math.exp(-t * 2.2); } return norm(a, 0.95); }
export function slam() { const a = SCARY.knock(); const b = impact(); const n = Math.max(a.length, b.length); const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (a[i] ?? 0) * 0.8 + (b[i] ?? 0) * 0.6; return norm(o, 0.95); }
export function glassCrack(seed = 11) {
  const n = len(1.0); const a = new Float32Array(n); const r = rng(seed);
  for (let k = 0; k < 26; k++) { const o = len(0.02 + r() * 0.5 * (k / 26)); const f = 2000 + r() * 5000; for (let i = 0; i < len(0.06) && o + i < n; i++) { const t = i / RATE; a[o + i] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 80) * (1 - k / 30); } }
  const hit = highpass(noise(0.15, seed), 1500); for (let i = 0; i < hit.length; i++) a[i] += hit[i] * Math.exp(-i / RATE * 30) * 0.7;
  return norm(a, 0.9);
}
export function splash(seed = 13) {
  const n = len(1.4); const a = lowpass(noise(1.4, seed), 2600); for (let i = 0; i < n; i++) { const t = i / RATE; a[i] *= Math.exp(-t * 3.2) * Math.min(1, t * 80); }
  const r = rng(seed); for (let k = 0; k < 30; k++) { const o = len(0.1 + r() * 1); const f = 600 + r() * 1400; for (let i = 0; i < len(0.04) && o + i < n; i++) { const t = i / RATE; a[o + i] += Math.sin(2 * Math.PI * (f + 3000 * t) * t) * Math.exp(-t * 90) * 0.4; } }
  return norm(a, 0.9);
}
export function drip() { const n = len(0.3); const a = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / RATE; a[i] = Math.sin(2 * Math.PI * (900 + 1600 * t) * t) * Math.exp(-t * 30); } return norm(a, 0.6); }
export function chains(seed = 17) { const n = len(1.2); const a = new Float32Array(n); const r = rng(seed); for (let k = 0; k < 40; k++) { const o = len(r() * 1.0); const f = 2500 + r() * 3500; for (let i = 0; i < len(0.08) && o + i < n; i++) { const t = i / RATE; a[o + i] += (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.37 * t)) * Math.exp(-t * 50); } } return norm(a, 0.8); }
export function bells() { const n = len(2.2); const a = new Float32Array(n); for (const [f, o] of [[1320, 0], [1660, 0.18], [1320, 0.36], [1980, 0.54]]) for (let i = 0; len(o) + i < n; i++) { const t = i / RATE; a[len(o) + i] += (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.76 * t)) * Math.exp(-t * 4); } return norm(a, 0.7); }
/** a long wolf howl: a voice that rises, holds with a wobble, then falls (plus a little breath) */
export function howl(sec = 2.4, seed = 23) { const n = len(sec); const a = new Float32Array(n); const r = rng(seed); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sec / RATE; const f = 330 + 260 * Math.sin(Math.PI * Math.min(1, t * 1.6)) - 140 * Math.max(0, t - 0.6) + 9 * Math.sin(i / RATE * 33); ph += f / RATE; a[i] = (Math.sin(2 * Math.PI * ph) + 0.35 * Math.sin(4 * Math.PI * ph) + 0.08 * (r() * 2 - 1)) * env(i, n, 0.25, 0.7); } return norm(lowpass(a, 2400), 0.8); }
export function growl(sec = 1.6, seed = 19) { const n = len(sec); const a = new Float32Array(n); const r = rng(seed); let ph = 0; for (let i = 0; i < n; i++) { const t = i / RATE; ph += (70 + 25 * Math.sin(t * 13) + r() * 30) / RATE; a[i] = ((ph % 1) * 2 - 1) * env(i, n, 0.15, 0.4); } return norm(lowpass(a, 900), 0.85); }
export function shriek(sec = 1.2) { const n = len(sec); const a = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / RATE; ph += (1400 + 900 * Math.sin(t * 7) - 500 * t) / RATE; a[i] = (Math.sin(2 * Math.PI * ph) + 0.4 * Math.sin(4 * Math.PI * ph + Math.sin(t * 90))) * env(i, n, 0.03, 0.5); } const h = highpass(noise(sec, 23), 3000); for (let i = 0; i < n; i++) a[i] += h[i] * 0.2 * env(i, n, 0.03, 0.5); return norm(a, 0.8); }
export function hiss(sec = 1.0) { const a = highpass(noise(sec, 29), 3500); for (let i = 0; i < a.length; i++) a[i] *= env(i, a.length, 0.08, 0.4); return norm(a, 0.6); }
export function stone(seed = 31) { const n = len(1.8); const a = lowpass(noise(1.8, seed), 1400); const r = rng(seed); for (let i = 0; i < n; i++) a[i] *= (r() < 0.004 ? 3 : 0.5) * env(i, n, 0.05, 0.6); return norm(a, 0.85); }
export function hum(sec = 2.0) { const n = len(sec); const a = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / RATE; a[i] = (Math.sin(2 * Math.PI * 110 * t) + 0.6 * Math.sin(2 * Math.PI * 165 * t) + 0.3 * Math.sin(2 * Math.PI * 330 * t + Math.sin(t * 6))) * env(i, n, 0.3, 0.5); } return norm(a, 0.7); }
export function whistle() { const n = len(0.9); const a = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / RATE; a[i] = Math.sin(2 * Math.PI * (1800 + (t < 0.4 ? 600 * t : 240 - 300 * (t - 0.4))) * t) * env(i, n, 0.05, 0.2); } return norm(a, 0.6); }
export function snort() { return norm(lowpass(noise(0.5, 37), 700).map((v, i, arr) => v * env(i, arr.length, 0.02, 0.3)), 0.8); }

export const SOUNDS = {
  ...SCARY, tick: () => tick(1), whoosh: () => whoosh(), impact, bass, slam, glass_crack: () => glassCrack(), splash: () => splash(), drip, chains: () => chains(),
  bells, growl: () => growl(), howl: () => howl(), shriek: () => shriek(), hiss: () => hiss(), stone: () => stone(), hum: () => hum(), whistle, snort, door_creak: () => SCARY.creak(1.4, 3, 1.3),
  footsteps_wood: () => SCARY.footstep(7), footsteps_tile: () => SCARY.footstep(9, true), knock: () => SCARY.knock(), heartbeat: SCARY.heartbeat ?? (() => new Float32Array(1)),
};
export const SOUND_NAMES = ['howl', 'tick', 'whoosh', 'impact', 'bass', 'slam', 'door_creak', 'glass_crack', 'splash', 'drip', 'chains', 'bells', 'growl', 'shriek', 'hiss', 'stone', 'hum', 'whistle', 'snort', 'knock', 'footsteps_wood', 'footsteps_tile', 'heartbeat', 'breath', 'zap', 'buzz', 'boom', 'creak', 'chime'];

/** the room's bed (loop under the whole story) */
export function roomBed(kind, sec) {
  if (kind === 'house' || kind === 'rain-house' || kind === 'nursery') return scaryBed(kind, sec);
  const n = len(sec); const a = new Float32Array(n);
  if (kind === 'bathroom') {
    for (let i = 0; i < n; i++) a[i] += Math.sin(2 * Math.PI * 120 * i / RATE) * 0.008 + Math.sin(2 * Math.PI * 240 * i / RATE) * 0.003; // the bulb's buzz
    const d = drip(); const r = rng(41); for (let s = 0.7; s < sec; s += 1.6 + r() * 1.4) for (let i = 0; i < d.length && len(s) + i < n; i++) a[len(s) + i] += d[i] * 0.06;
  }
  if (kind === 'lake') {
    const lap = lowpass(noise(sec, 43), 420); norm(lap, 1); for (let i = 0; i < n; i++) { const t = i / RATE; a[i] += lap[i] * 0.05 * (0.6 + 0.4 * Math.sin(t * 1.3)); }
    const wind = lowpass(highpass(noise(sec, 47), 200), 1200); norm(wind, 1); for (let i = 0; i < n; i++) a[i] += wind[i] * 0.018 * (0.5 + 0.5 * Math.sin(i / RATE * 0.4));
  }
  if (kind === 'wind' || kind === 'forest' || kind === 'barn') {
    // low gusting wind (street, forest edge, barn); the barn adds slow wood creaks, the forest a far owl-like hoot
    const wind = lowpass(highpass(noise(sec, 53), 120), 900); norm(wind, 1);
    for (let i = 0; i < n; i++) { const t = i / RATE; a[i] += wind[i] * 0.03 * (0.45 + 0.55 * Math.max(0, Math.sin(t * 0.35) * Math.sin(t * 0.13 + 1))); }
    const r = rng(59);
    if (kind === 'forest') for (let s = 3; s < sec; s += 7 + r() * 6) for (const [o, d] of [[0, 0.22], [0.32, 0.5]]) { const i0 = len(s + o), m = len(d); for (let i = 0; i < m && i0 + i < n; i++) a[i0 + i] += Math.sin(2 * Math.PI * 410 * i / RATE) * Math.sin(Math.PI * i / m) * 0.012; }
    if (kind === 'barn') for (let s = 2; s < sec; s += 4 + r() * 4) { const i0 = len(s), m = len(0.5), f = 70 + r() * 40; for (let i = 0; i < m && i0 + i < n; i++) a[i0 + i] += Math.sign(Math.sin(2 * Math.PI * f * i / RATE)) * Math.sin(Math.PI * i / m) * 0.006; }
  }
  if (kind === 'river') {
    // running water: a steady broadband rush + brighter babble
    const rush = lowpass(noise(sec, 61), 1400); norm(rush, 1); const bab = highpass(lowpass(noise(sec, 67), 3200), 900); norm(bab, 1);
    for (let i = 0; i < n; i++) { const t = i / RATE; a[i] += rush[i] * 0.045 + bab[i] * 0.012 * (0.6 + 0.4 * Math.sin(t * 2.3) * Math.sin(t * 0.7)); }
  }
  if (kind === 'hospital') {
    // fluorescent hum + a far monitor beep every ~2.4 s
    for (let i = 0; i < n; i++) a[i] += Math.sin(2 * Math.PI * 120 * i / RATE) * 0.007 + Math.sin(2 * Math.PI * 360 * i / RATE) * 0.002;
    for (let s = 1.2; s < sec; s += 2.4) { const i0 = len(s), m = len(0.12); for (let i = 0; i < m && i0 + i < n; i++) a[i0 + i] += Math.sin(2 * Math.PI * 980 * i / RATE) * 0.01; }
  }
  for (let i = 0; i < n; i++) { const t = i / RATE; a[i] += (Math.sin(2 * Math.PI * 49 * t) + 0.5 * Math.sin(2 * Math.PI * 73.4 * t)) * 0.012 * (0.4 + 0.6 * t / sec); }
  return a;
}

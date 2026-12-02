// SOUNDS MADE IN CODE for Scary Stories (owner 2026-12-03: each story its own sounds, free). Every function returns a
// Float32Array at RATE. Deterministic (seeded noise), so a re-render sounds the same.
export const RATE = 48000;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const len = (sec) => Math.round(sec * RATE);
const env = (i, n, attack, release) => Math.min(1, i / Math.max(1, len(attack)), (n - i) / Math.max(1, len(release)));

/** one-pole filters, in place */
function lowpass(a, hz) { const k = 1 - Math.exp(-2 * Math.PI * hz / RATE); let y = 0; for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] = y; } return a; }
function highpass(a, hz) { const k = 1 - Math.exp(-2 * Math.PI * hz / RATE); let y = 0; for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] -= y; } return a; }
const bandpass = (a, lo, hi) => highpass(lowpass(a, hi), lo);
function noise(sec, seed = 1) { const r = rng(seed); const a = new Float32Array(len(sec)); for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; return a; }
function normalize(a, peak = 0.9) { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < a.length; i++) a[i] *= peak / m; return a; }

// ---------------------------------------------------------------- one-shots
export function creak(sec = 1.4, seed = 3, pitch = 1) {
  // a door or floorboard creak: a rough sawtooth whose pitch wanders, through a wooden band
  const r = rng(seed);
  const a = new Float32Array(len(sec));
  let phase = 0;
  let f = (90 + r() * 50) * pitch;
  for (let i = 0; i < a.length; i++) {
    if (i % 600 === 0) f = Math.max(50, f + (r() - 0.45) * 30 * pitch);
    phase += f / RATE;
    const saw = (phase % 1) * 2 - 1;
    const stick = Math.sin(phase * Math.PI * 2 * 7) > 0.6 ? 1 : 0.4;
    a[i] = saw * stick * env(i, a.length, 0.08, 0.3);
  }
  return normalize(bandpass(a, 300, 2400), 0.7);
}

export function knock(strength = 1, seed = 5) {
  const n = len(0.45);
  const body = new Float32Array(n);
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    body[i] = (Math.sin(2 * Math.PI * 95 * t) * 0.8 + Math.sin(2 * Math.PI * 190 * t) * 0.3) * Math.exp(-t * 18) + (r() * 2 - 1) * Math.exp(-t * 90) * 0.6;
  }
  return normalize(lowpass(body, 2200), 0.85 * strength);
}

export function footstep(seed = 7, soft = false) {
  const n = len(0.3);
  const r = rng(seed);
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / RATE; a[i] = (r() * 2 - 1) * Math.exp(-t * (soft ? 30 : 45)) + Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 25) * 0.6; }
  return normalize(lowpass(a, soft ? 900 : 1800), soft ? 0.45 : 0.7);
}

export function boom(sec = 1.6) {
  // the jump-scare hit: a falling sub boom with a noise crack on top and a reversed swell into it
  const n = len(sec);
  const a = new Float32Array(n);
  const r = rng(11);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    phase += (55 - 30 * Math.min(1, t / 0.8)) / RATE;
    a[i] = Math.sin(2 * Math.PI * phase) * Math.exp(-t * 2.4) + (r() * 2 - 1) * Math.exp(-t * 35) * 0.7;
  }
  return normalize(lowpass(a, 3000), 0.95);
}

export function zap(sec = 0.3, seed = 13) {
  // a digital glitch burst: bit-crushed noise and a buzzing square
  const r = rng(seed);
  const a = new Float32Array(len(sec));
  let hold = 0;
  for (let i = 0; i < a.length; i++) {
    if (i % 90 === 0) hold = Math.round((r() * 2 - 1) * 4) / 4;
    a[i] = (hold * 0.6 + (Math.sin(2 * Math.PI * 220 * i / RATE) > 0 ? 0.3 : -0.3)) * env(i, a.length, 0.002, 0.05);
  }
  return normalize(highpass(a, 200), 0.5);
}

export function buzz(sec = 0.5) {
  const a = new Float32Array(len(sec));
  for (let i = 0; i < a.length; i++) { const t = i / RATE; a[i] = Math.sin(2 * Math.PI * 154 * t) * (Math.sin(2 * Math.PI * 24 * t) > 0 ? 1 : 0.2) * Math.min(1, (a.length - i) / 800); }
  return normalize(a, 0.4);
}

export function chime(notes = [659, 523], gap = 0.55) {
  // a doorbell, a train door chime or a PA ding: soft bell partials
  const a = new Float32Array(len(gap * notes.length + 1.4));
  notes.forEach((f, k) => {
    const o = len(gap * k);
    for (let i = 0; o + i < a.length; i++) {
      const t = i / RATE;
      a[o + i] += (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 2.76 * t) + 0.2 * Math.sin(2 * Math.PI * f * 5.4 * t)) * Math.exp(-t * 2.8);
    }
  });
  return normalize(a, 0.5);
}

export function musicBox(notes = [988, 880, 784, 659, 784, 880, 659, 587], step = 0.42, detune = 0.985) {
  // a nursery music box, slightly out of tune and slowing
  const a = new Float32Array(len(step * notes.length * 1.25 + 1.5));
  let at = 0;
  notes.forEach((f, k) => {
    const o = len(at);
    const g = f * (k % 3 === 2 ? detune : 1);
    for (let i = 0; o + i < a.length && i < len(1.6); i++) {
      const t = i / RATE;
      a[o + i] += (Math.sin(2 * Math.PI * g * t) + 0.25 * Math.sin(2 * Math.PI * g * 4 * t)) * Math.exp(-t * 3.5);
    }
    at += step * (1 + k * 0.035);
  });
  return normalize(a, 0.45);
}

export function crackle(sec = 1.2, seed = 17) {
  // a baby monitor / radio crackle: hiss with random pops
  const a = noise(sec, seed);
  highpass(a, 1500);
  const r = rng(seed + 1);
  for (let i = 0; i < a.length; i++) { a[i] *= 0.25; if (r() > 0.9993) for (let k = 0; k < 120 && i + k < a.length; k++) a[i + k] += (r() * 2 - 1) * (1 - k / 120); }
  for (let i = 0; i < a.length; i++) a[i] *= env(i, a.length, 0.05, 0.15);
  return normalize(a, 0.5);
}

export function wiper() {
  const a = noise(0.6, 19);
  bandpass(a, 600, 3000);
  for (let i = 0; i < a.length; i++) a[i] *= Math.sin(Math.PI * i / a.length) ** 2;
  return normalize(a, 0.3);
}

export function tick() {
  const a = new Float32Array(len(0.05));
  for (let i = 0; i < a.length; i++) a[i] = Math.sin(2 * Math.PI * 2400 * i / RATE) * Math.exp(-i / RATE * 120);
  return normalize(a, 0.4);
}

export function clack() {
  // rail joint: two low knocks close together
  const a = new Float32Array(len(0.3));
  for (const o of [0, len(0.09)]) for (let i = 0; o + i < a.length; i++) { const t = i / RATE; a[o + i] += Math.sin(2 * Math.PI * 80 * t) * Math.exp(-t * 40); }
  return normalize(lowpass(a, 700), 0.6);
}

export function squeal(sec = 1.4) {
  const a = new Float32Array(len(sec));
  let phase = 0;
  for (let i = 0; i < a.length; i++) { phase += (2600 + Math.sin(i / RATE * 9) * 120) / RATE; a[i] = Math.sin(2 * Math.PI * phase) * env(i, a.length, 0.2, 0.4); }
  return normalize(a, 0.18);
}

export function breathIn(sec = 0.8, seed = 23) {
  const a = noise(sec, seed);
  bandpass(a, 700, 2600);
  for (let i = 0; i < a.length; i++) a[i] *= Math.sin(Math.PI * i / a.length);
  return normalize(a, 0.35);
}

export function siren(sec = 6) {
  const a = new Float32Array(len(sec));
  let phase = 0;
  for (let i = 0; i < a.length; i++) { const t = i / RATE; phase += (Math.floor(t * 1.6) % 2 ? 960 : 720) / RATE; a[i] = Math.sin(2 * Math.PI * phase) * Math.min(1, t / 1.5, (sec - t) / 0.8); }
  return normalize(a, 0.25);
}

export const ONE_SHOTS = { creak, knock, footstep, softstep: (s) => footstep(s, true), boom, zap, buzz, chime, doorbell: () => chime([784, 622]), traindoor: () => chime([880, 740, 587], 0.32), musicbox: () => musicBox(), crackle, wiper, tick, clack, squeal, breath: breathIn, siren };

// ---------------------------------------------------------------- beds (a loop under the whole story)
export function bed(kind, sec) {
  const n = len(sec);
  const a = new Float32Array(n);
  const r = rng(29);
  const add = (b, g) => { for (let i = 0; i < n; i++) a[i] += b[i % b.length] * g; };
  if (kind === 'house') {
    // a quiet house: fridge hum, a clock ticking somewhere, faint wind
    for (let i = 0; i < n; i++) a[i] += Math.sin(2 * Math.PI * 100 * i / RATE) * 0.006;
    const wind = lowpass(noise(sec, 31), 300); add(normalize(wind, 1), 0.02);
    const t = tick(); for (let s = 0; s < sec; s += 1) for (let i = 0; i < t.length && len(s) + i < n; i++) a[len(s) + i] += t[i] * 0.05;
  }
  if (kind === 'rain-house') {
    const rain = highpass(noise(sec, 37), 900); add(normalize(lowpass(rain, 5000), 1), 0.035);
    for (let k = 0; k < sec * 25; k++) { const o = Math.floor(r() * n); for (let i = 0; i < 200 && o + i < n; i++) a[o + i] += (r() * 2 - 1) * 0.08 * Math.exp(-i / 40); }
  }
  if (kind === 'car') {
    for (let i = 0; i < n; i++) { const t = i / RATE; a[i] += Math.sin(2 * Math.PI * 42 * t) * 0.03 + Math.sin(2 * Math.PI * 84 * t + Math.sin(t * 2)) * 0.014; }
    const road = lowpass(noise(sec, 41), 400); add(normalize(road, 1), 0.04);
    const rain = highpass(noise(sec, 43), 2000); add(normalize(rain, 1), 0.012);
    const w = wiper(); for (let s = 0.4; s < sec; s += 1.3) for (let i = 0; i < w.length && len(s) + i < n; i++) a[len(s) + i] += w[i] * 0.35;
  }
  if (kind === 'train') {
    const roar = lowpass(noise(sec, 47), 260); add(normalize(roar, 1), 0.06);
    for (let i = 0; i < n; i++) a[i] += Math.sin(2 * Math.PI * 38 * i / RATE) * 0.02;
    const c = clack(); for (let s = 0.2; s < sec; s += 0.92) for (let i = 0; i < c.length && len(s) + i < n; i++) a[len(s) + i] += c[i] * 0.14;
  }
  if (kind === 'nursery') {
    for (let i = 0; i < n; i++) a[i] += Math.sin(2 * Math.PI * 60 * i / RATE) * 0.004;
    const hiss = highpass(noise(sec, 53), 3000); add(normalize(hiss, 1), 0.01);
  }
  // a low drone that swells toward the end: dread
  for (let i = 0; i < n; i++) { const t = i / RATE; a[i] += (Math.sin(2 * Math.PI * 49 * t) + 0.5 * Math.sin(2 * Math.PI * 73.4 * t)) * 0.012 * (0.4 + 0.6 * t / sec); }
  return a;
}

export function heartbeat() {
  const a = new Float32Array(len(0.5));
  for (const [o, g] of [[0, 1], [len(0.16), 0.7]]) for (let i = 0; o + i < a.length; i++) { const t = i / RATE; a[o + i] += Math.sin(2 * Math.PI * 52 * t) * Math.exp(-t * 22) * g; }
  return normalize(a, 0.8);
}
ONE_SHOTS.heartbeat = heartbeat;

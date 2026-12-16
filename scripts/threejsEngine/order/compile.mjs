// THE COMPILER: the planner's rows (menu picks only) + the voice's word times -> engine shots -> one job per segment (a run
// of shots in the same set + time; the engine holds one set per job). Built places (base place + kit prims) are written
// as new payloads. Everything is data: the same rows always give the same jobs.
import fs from "node:fs";
import path from "node:path";
import { SETS, TALL, ROOT } from "./menu.mjs";
import { actingFor } from "../page/acting.js";
import { assertCastable } from "../page/blocked.js";
import { BACKGROUND, groupPeople, groupSpots } from "./extras.mjs";
import { buildPlaceSpec, saveBuilt } from "./placeKit.mjs";
import { placeEntry } from "./menu.mjs";
import { fillOf } from "./planner.mjs";
import { lensFov } from "../page/coords.js";

const FPS = 30, CUT = 0.03;
const fr = (t) => Math.round(t * FPS) / FPS;
const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']/g, "");

/** script words -> the voice's word indexes (greedy, monotonic; a miss takes the next voice word) */
export function alignLines(lines, W) {
  const map = [], starts = [];
  let j = 0;
  lines.forEach((l, li) => {
    const ws = String(l).split(/\s+/).filter(Boolean);
    ws.forEach((w, wi) => {
      const n = norm(w);
      let hit = -1;
      for (let k = j; k < Math.min(W.length, j + 5); k++) if (norm(W[k].word) === n) { hit = k; break; }
      const g = hit >= 0 ? hit : Math.min(j, W.length - 1);
      if (wi === 0) starts[li] = g;
      map.push(g);
      j = Math.max(j, g + 1);
    });
    if (!ws.length) starts[li] = Math.min(j, W.length - 1);
  });
  return { starts };
}

/** the set with any built places (rows may name a built id) */
export function setOf(id, built = {}) { return SETS[id] ?? built[id]?.menu ?? null; }

/** a built place (placeKit.mjs: a room / outdoor ground / a dressed place + props), saved to the library for reuse */
export function buildPlace(b) {
  const base = b.kind === "dress" ? SETS[b.base] : null;
  if (b.kind === "dress" && (!base || base.kind !== "place")) throw new Error(`build ${b.id}: base ${b.base} is not a place`);
  const basePay = base ? JSON.parse(fs.readFileSync(path.join(ROOT, base.payload.slice(1)), "utf8")) : null;
  const pay = buildPlaceSpec(b, basePay);
  const f = saveBuilt(ROOT, pay);
  const rel = "/" + path.relative(ROOT, f).split(path.sep).join("/");
  return { ...b, spec: b, payload: rel, menu: placeEntry(b.id, pay, rel) };
}

const faceTo = (at, p) => (Math.atan2(p[0] - at[0], -(p[1] - at[1])) * 180) / Math.PI;

/** rows -> shots on the word times (global times, frame-aligned) */
export function compileShots(rows, { lines, W, built = {}, tail = 0.6, monster = null }) {
  const { starts } = alignLines(lines, W);
  const R = rows.map((r, i) => ({ ...r, i, g: Math.min(W.length - 1, (starts[r.line - 1] ?? 0) + Math.max(0, r.from_word ?? 0)) }))
    .sort((a, b) => a.g - b.g || a.i - b.i);
  // two rows on the same word: the later one moves a word on (never a 0-length shot)
  for (let k = 1; k < R.length; k++) if (R[k].g <= R[k - 1].g) R[k].g = Math.min(W.length - 1, R[k - 1].g + 1);
  const END = fr(W.at(-1).end + tail);
  const shots = [];
  R.forEach((r, k) => {
    const t0 = k === 0 ? 0 : fr(W[r.g].start + CUT), t1 = k + 1 < R.length ? fr(W[R[k + 1].g].start + CUT) : END;
    if (t1 - t0 < 1 / FPS) return;
    const S = setOf(r.set, built), cam = S.cameras[r.cam];
    const sw = W.filter((w) => w.start >= t0 - 1e-6 && w.start < t1).map((w) => ({ word: w.word, t: +(w.start - t0).toFixed(3) }));
    const all = (r.people ?? []).map((p) => ({ ...p, pos: (S.spots[p.spot] ?? S.creature_spots[p.spot])?.at }));
    const actors = [];
    for (const p of all) {
      if (!p.pos) continue;
      assertCastable(p.id);
      const other = all.find((q) => q !== p && q.pos);
      const look = p.facing === "camera" || !p.facing ? cam.loc : p.facing === "other" && other ? other.pos : (S.spots[p.facing]?.at ?? S.creature_spots[p.facing]?.at ?? all.find((q) => q.id === p.facing)?.pos ?? cam.loc);
      const base = p.face ?? "neutral";
      const auto = p.id === "me" || p.id === "sister" ? actingFor(sw, { size: cam.shot, base }) : { faces: [[0, base]], gestures: [] };
      const gw = p.gesture && p.gesture_word != null ? sw[Math.min(sw.length - 1, Math.max(0, p.gesture_word))]?.t ?? 0.2 : 0.2;
      const gestures = p.gesture ? [[Math.max(0, gw - 0.05), p.gesture]] : auto.gestures;
      const spec = { id: p.id, at: p.pos, rot: faceTo(p.pos, look), clips: [[0, p.clip ?? "idle"]], faces: p.face ? [[0, p.face]] : auto.faces, gestures, lookAt: look };
      if (p.grow) spec.scale = [[0, p.grow[0]], [Math.max(0.3, (t1 - t0) * 0.85), p.grow[1]]];
      actors.push(spec);
    }
    // a GROUP of the background cast around the camera's first spot (or what it looks at), facing the camera
    if (r.group) {
      const c0 = cam.people[0] ? S.spots[cam.people[0]]?.at : null, centre = c0 ?? [cam.tgt[0], cam.tgt[1], S.kind === "street" ? 0.25 : 0];
      const ids = groupPeople(r.group.kind, r.group.n, r.i * 7 + r.line), pos = groupSpots(centre, cam.loc, ids.length, { aroundMain: actors.length > 0 });
      ids.forEach((id, j) => { const B = BACKGROUND[id]; actors.push({ id, asset: B.asset, variant: B.variant, at: pos[j], rot: faceTo(pos[j], cam.loc) + (j % 2 ? 8 : -8), clips: [[0, r.group.clip ?? "idle"]], faces: [[0, r.group.face ?? "neutral"]], gestures: [], seed: j + r.i }); });
    }
    // the story's MONSTER on the camera's creature spot
    const monsters = [];
    if (r.monster && monster?.needed && S.creature_spots[r.monster.spot]) {
      const at = S.creature_spots[r.monster.spot].at, mainAt = actors[0]?.at;
      monsters.push({ id: "monster", at, rot: faceTo(at, mainAt && r.monster.anim !== "idle" ? mainAt : cam.loc), anim: /roof/.test(r.monster.spot) && ["sit", "crouch"].includes(r.monster.anim) ? "loom" : r.monster.anim });   // sitting on a roof hides it behind the slope
    }
    // a face camera when the planner asked for a close-up of a person (the engine finds the head)
    const c = { loc: cam.loc, tgt: cam.tgt, lens: cam.lens, move: r.move ?? "push_in" };
    // a close-up: head and shoulders from in front of the head (the engine finds it); test 1's 2.4 / 45 mm filled the frame
    if (cam.shot === "close" && actors[0] && !TALL[actors[0].id] && cam.people.length) Object.assign(c, { face: actors[0].id, side: 12, dist: 5.2, lens: 40, up: 0.3 });
    // THE 25% FILL (plan check): a medium / two shot whose main person is under 25% of the frame moves in (same aim)
    let moved = null;
    if (["medium", "two", "over_shoulder"].includes(cam.shot) && actors[0] && !c.face) {
      const h = { me: 3.04, sister: 2.28, mom: 3.35, dad: 3.5, grandpa: 3.4, mayor: 3.6 }[actors[0].id] ?? 3.0, f = fillOf(c, actors[0].at, h);
      if (f < 0.25) { const k = f / 0.3; const tgt = [actors[0].at[0], actors[0].at[1], actors[0].at[2] + h * 0.55]; c.loc = tgt.map((v, j) => v + (c.loc[j] - v) * k); c.tgt = tgt; moved = +f.toFixed(2); }
    }
    // A GROUP MUST FIT: the camera backs out (same aim) until every person is inside 88% of the frame width
    if (r.group && actors.length > 1 && !c.face) {
      const fwd = [c.tgt[0] - c.loc[0], c.tgt[1] - c.loc[1]], fl = Math.hypot(...fwd) || 1, f = [fwd[0] / fl, fwd[1] / fl], sd = [-f[1], f[0]];
      const hf = Math.tan(((lensFov(c.lens) * Math.PI) / 360)) * (9 / 16);
      let need = 1;
      for (const a of actors) { const v = [a.at[0] - c.loc[0], a.at[1] - c.loc[1]], depth = v[0] * f[0] + v[1] * f[1], lat = Math.abs(v[0] * sd[0] + v[1] * sd[1]) + 1.1; if (depth > 0.5) need = Math.max(need, lat / (0.88 * hf * depth)); }
      if (need > 1.02) { const d = c.loc.map((v, j) => v - c.tgt[j]); const k = Math.min(3, need); c.loc = c.tgt.map((v, j) => v + d[j] * k); }
    }
    shots.push({ name: `s${shots.length + 1}`, row: r.i, line: r.line, set: r.set, time: r.time, t0, t1, size: cam.shot === "top" ? "wide" : cam.shot, angle: cam.shot === "low" ? "low" : cam.shot === "top" ? "high" : "eye",
      light: r.light ?? "lit", event: r.event ?? null, words: sw.map((x) => x.word).join(" "), visual: r.visual, cam: c, actors, monsters, fillMovedFrom: moved });
  });
  return { shots, END };
}

/** shots -> segment jobs (one set + time each); the street's light events land on the shots that ask for them */
export function segmentJobs(shots, { W, built = {}, captions = true, monster = null }) {
  const segs = [];
  for (const s of shots) {
    const last = segs.at(-1);
    if (last && last.set === s.set && last.time === s.time) last.shots.push(s); else segs.push({ set: s.set, time: s.time, shots: [s] });
  }
  const C = "/reference/blocky-worlds/threejs/cast";
  return segs.map((g, k) => {
    const T0 = g.shots[0].t0, T1 = g.shots.at(-1).t1, S = setOf(g.set, built);
    const shotsL = g.shots.map((s) => ({ ...s, t0: +(s.t0 - T0).toFixed(4), t1: +(s.t1 - T0).toFixed(4) }));
    const ids = [...new Set(shotsL.flatMap((s) => s.actors.map((a) => a.asset ?? a.id)))];
    const events = [];
    for (const s of shotsL) {
      const at = s.t0 + Math.min(0.5, (s.t1 - s.t0) * 0.3);
      if (s.event === "flicker_ours") events.push({ t: s.t0 + 0.1, kind: "flicker", house: 8, dur: Math.max(0.6, s.t1 - s.t0 - 0.2) });
      if (s.event === "ours_off") events.push({ t: at, kind: "off", house: 8 });
      if (s.event === "street_off_wave") events.push({ t: at, kind: "wave_off", until: s.t1 - 0.1, dir: -1, skip: [8] });
      if (s.event === "all_off") events.push({ t: at, kind: "wave_off", until: s.t1 - 0.1, dir: 1, all: true });
    }
    const set = S.kind === "street" ? { kind: "suburb", time: g.time, events } : { kind: "place", payload: S.payload, time: g.time };
    const words = W.filter((w) => w.end > T0 && w.start < T1).map((w) => ({ ...w, start: +(w.start - T0).toFixed(3), end: +(w.end - T0).toFixed(3) }));
    return { seg: k + 1, T0, T1, job: { width: 1080, height: 1920, fps: FPS, duration: +(T1 - T0).toFixed(4), assets: Object.fromEntries(ids.map((id) => [id, { glb: `${C}/${id}.glb`, meta: `${C}/${id}.json` }])), ...(monster?.needed && shotsL.some((s) => s.monsters?.length) ? { monsters: { monster } } : {}), set, shots: shotsL, words, captions } };
  });
}

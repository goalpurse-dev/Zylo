// CAMERA RECIPES from the style bible (push-in 10.7 %/s median, then tilt, locked, track; whip / orbit / handheld rare)
// and the camera check: never inside a wall, never behind a prop. Positions are Blender units; pure functions of t.
import * as THREE from "three";
import { b2t, lensFov, rng, smooth } from "./coords.js";

export const BIBLE_CAM = { pushPctPerS: 10.7, pushRange: [5.0, 28.0], pullPctPerS: 17.2 };
const sub = (a, b) => a.map((x, i) => x - b[i]), addv = (a, b) => a.map((x, i) => x + b[i]), mul = (a, k) => a.map((x) => x * k);
const len = (a) => Math.hypot(...a);

/** cam spec: {loc, tgt, lens, move: "push_in"|"pull_out"|"locked"|"handheld"|"whip"|"orbit"|"tilt_up"|"tilt_down"|"track",
 *  rate (% per s for push/pull, deg/s for orbit, units/s for track), seed} -> {loc, tgt, lens} at local time u (s) */
export function camAt(c, u, dur) {
  let loc = [...(c.loc ?? c.keys[0][1])], tgt = [...(c.tgt ?? c.keys[0][2])], lens = c.lens ?? c.keys?.[0]?.[3] ?? 35, roll = c.roll ?? 0;
  // a keyed path (a continuous flight): keys [[fraction 0..1, loc, tgt, lens, roll]], eased between keys
  if (c.keys) {
    const f = Math.min(1, Math.max(0, u / dur)), K = c.keys;
    let i = 0; while (i + 1 < K.length - 1 && K[i + 1][0] <= f) i++;
    const [f0, l0, t0, n0, r0] = K[i], [f1, l1, t1, n1, r1] = K[Math.min(i + 1, K.length - 1)];
    const e = f1 > f0 ? smooth((f - f0) / (f1 - f0)) : 1, L = (a, b) => a.map((x, j) => x + (b[j] - x) * e);
    loc = L(l0, l1); tgt = L(t0, t1); lens = (n0 ?? lens) + ((n1 ?? lens) - (n0 ?? lens)) * e; roll = (r0 ?? 0) + ((r1 ?? 0) - (r0 ?? 0)) * e;
  }
  roll += (c.rollRate ?? 0) * u;   // a dutch angle that turns during the shot (deg/s)
  const mv = c.move ?? "locked";
  if (mv === "push_in" || mv === "pull_out") {
    // a dolly: the subject's size ~ 1 / distance, so growth g per second -> distance d0 / (1 + g u)
    const g = (c.rate ?? (mv === "push_in" ? BIBLE_CAM.pushPctPerS : BIBLE_CAM.pullPctPerS)) / 100;
    const d = sub(loc, tgt), d0 = len(d);
    const dist = mv === "push_in" ? d0 / (1 + g * u) : d0 * (1 + g * u);
    loc = addv(tgt, mul(d, dist / d0));
  } else if (mv === "pan") {
    // a pan: the lens stays, the view turns about the vertical (rate deg/s, + = to the right)
    const a = (-(c.rate ?? 12) * u * Math.PI) / 180, d = sub(tgt, loc);
    tgt = addv(loc, [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a), d[2]]);
  } else if (mv === "orbit") {
    const a = ((c.rate ?? 8) * u * Math.PI) / 180, d = sub(loc, tgt);
    loc = addv(tgt, [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a), d[2]]);
  } else if (mv === "tilt_up" || mv === "tilt_down") {
    const dz = (c.rate ?? 0.6) * u * (mv === "tilt_up" ? 1 : -1);
    tgt = [tgt[0], tgt[1], tgt[2] + dz];
  } else if (mv === "track") {
    const d = sub(tgt, loc), side = [d[1], -d[0], 0], sl = len(side) || 1, k = ((c.rate ?? 0.8) * u) / sl;
    loc = addv(loc, mul(side, k)); tgt = addv(tgt, mul(side, k));
  } else if (mv === "whip") {
    // a fast pan into the shot: 90% of the turn in the first 0.2 s
    const a = ((c.whipDeg ?? 35) * (1 - smooth(u / 0.22)) * Math.PI) / 180, d = sub(tgt, loc);
    tgt = addv(loc, [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a), d[2]]);
  }
  if (mv === "handheld" || c.shake) {
    const r = rng(c.seed ?? 7), ph = [r() * 6.3, r() * 6.3, r() * 6.3], amp = c.shake ?? 0.04;
    const n = (k) => Math.sin(u * 1.7 + ph[k]) * 0.6 + Math.sin(u * 3.1 + ph[k] * 2) * 0.3 + Math.sin(u * 6.3 + ph[k] * 3) * 0.1;
    loc = addv(loc, [n(0) * amp, n(1) * amp, n(2) * amp * 0.6]);
    tgt = addv(tgt, [n(1) * amp * 0.5, n(2) * amp * 0.5, n(0) * amp * 0.3]);
  }
  // (owner 2026-11-29) an IMPACT on its word: a short hard shake that dies in 0.4 s (c.impactAt = s into the shot)
  for (const ia of [].concat(c.impactAt ?? [])) { const k = u - ia; if (k >= 0 && k < 0.4) { const a = (c.impactAmp ?? 0.16) * (1 - k / 0.4); loc = addv(loc, [Math.sin(k * 90) * a, Math.cos(k * 77) * a * 0.6, Math.sin(k * 63) * a * 0.5]); tgt = addv(tgt, [Math.sin(k * 71) * a * 0.5, 0, Math.cos(k * 59) * a * 0.4]); } }
  return { loc, tgt, lens, roll };
}

export function applyCam(cam, s) {
  cam.position.copy(b2t(s.loc));
  cam.up.set(0, 1, 0);
  cam.lookAt(b2t(s.tgt));
  if (s.roll) cam.rotateZ((s.roll * Math.PI) / 180);   // the dutch angle (deg, + = counter-clockwise)
  cam.fov = lensFov(s.lens);
  cam.updateProjectionMatrix();
}

/** THE CAMERA CHECK: the lens inside a solid (any set box contains it, 0.15 margin) or a solid between the lens and the
 * subject's head (a ray from the subject to the lens hits a set mesh first). Characters and the sky never count. */
export function camCheck(scene, s, subjects = []) {
  const p = b2t(s.loc), out = { inside: [], blocked: [] };
  const solids = [];
  scene.traverseVisible((o) => { if (o.isMesh && o.userData.solid) solids.push(o); });   // hidden things (an army off-screen) never count
  for (const o of solids) {
    if (!o.userData.box) o.userData.box = new THREE.Box3().setFromObject(o).expandByScalar(0.15);
    if (o.userData.box.containsPoint(p)) out.inside.push(o.name);
  }
  const rc = new THREE.Raycaster();
  for (const sp of subjects) {
    const h = b2t(sp), dir = p.clone().sub(h), d = dir.length();
    rc.set(h, dir.normalize()); rc.far = d - 0.2;
    const hit = rc.intersectObjects(solids, false)[0];
    if (hit) out.blocked.push(hit.object.name);
  }
  return out;
}

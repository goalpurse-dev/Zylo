// PORT (v2 -> Three.js): THE FRAMING GATE of a still, a straight port of stage_v2.py zv_gate + set_v2.py zv_frame_gate +
// darkCheck.py (same thresholds). A failing still fails its shot; a story cannot pass with a failing shot.
//   in frame / body not too small (12% of the height; a reveal camera exempt) / head not cut and above the captions
//   (v 0.62) / nothing between the lens and a head or a chest / a creature not a lens wall (70%) and its eyes in frame /
//   indoors at most 36% empty wall or void / a text the line reads above the captions / every object the line names
//   in frame and readable / the entity seen at 14%+ of the height / no face filling a hand close-up / subjects bright
//   enough (p90 luma 0.30; no subject: the picture p90 0.24, mean 0.06) / NEW: no legs-only medium or close.
import * as THREE from "three";

const CAP = 0.62;
export function spanOf(cam, pts) {
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, any = false;
  const v = new THREE.Vector3();
  for (const p of pts) { v.copy(p).project(cam); if (v.z > 1 || v.z < -1) continue; any = true; const u = (v.x + 1) / 2, w = (1 - v.y) / 2; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, w); v1 = Math.max(v1, w); }
  return any ? [u0, u1, v0, v1] : null;
}
function boxPts(o, out = []) {
  if (!o.geometry) return out;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  const b = o.geometry.boundingBox;
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new THREE.Vector3(x, y, z).applyMatrix4(o.matrixWorld));
  return out;
}
function groupPts(g) { const out = []; g.traverse((o) => { if (o.isMesh && o.visible) boxPts(o, out); }); return out; }
// visible only if it and every parent are visible (a hidden monster / actor group must never block or fill)
const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
const ownedBy = (o, who) => { for (let q = o; q; q = q.parent) { if (q.userData?.who === who) return true; } return false; };

/** E = the engine; meta = { subjects: [actor ids], creature: id (monster / thing) | null, indoor, cam (name), reveal,
 *  read: bool, need: [prop recipe ids], entity: bool, hand: bool, size } */
export function gate(E, meta) {
  const cam = E.cam, scene = E.scene, fails = [], boxes = [];
  const ray = new THREE.Raycaster(), o = cam.position.clone(); ray.camera = cam;   // sprites (glow halos) need the camera to be ray-tested
  const firstHit = (to, maxD) => { const d = to.clone().sub(o), L = d.length(); ray.set(o, d.normalize()); ray.far = maxD ?? L; const hs = ray.intersectObjects(scene.children, true).filter((h) => h.object.isMesh && shown(h.object) && !h.object.userData.noGate && h.object.material?.visible !== false); return hs[0] ?? null; };
  scene.updateMatrixWorld(true);
  // the people
  for (const id of meta.subjects ?? []) {
    const A = E.actors[id]; if (!A || !A.group.visible) continue;
    // (owner 2026-11-29) over the shoulder: the near person is a shoulder and the back of a head (cut by the frame, on purpose)
    if (meta.size === "over_shoulder" && meta.facing && id !== meta.facing) continue;
    const sp = spanOf(cam, groupPts(A.group));
    if (!sp) { fails.push(`${id}: out_of_frame (behind the lens)`); continue; }
    const [u0, u1, v0, v1] = sp;
    if (u1 < 0.05 || u0 > 0.95 || v1 < 0.05 || v0 > 0.95) { fails.push(`${id}: out_of_frame`); continue; }
    if (v1 - v0 < 0.12 && !meta.reveal) fails.push(`${id}: small (body ${(v1 - v0).toFixed(2)} of the frame height)`);
    // (owner 2026-11-26) a medium / two shot: the main body at least a quarter of the frame height, not a tiny figure
    else if (id === meta.subjects[0] && ["medium", "two", "over_shoulder"].includes(meta.size) && !meta.reveal && !meta.grow && Math.min(1, v1) - Math.max(0, v0) < 0.24) fails.push(`${id}: small for a ${meta.size} (body ${(Math.min(1, v1) - Math.max(0, v0)).toFixed(2)} of the frame height; 0.25 wanted)`);
    // (owner 2026-11-29) no tiny figure on a big empty floor: the subject of a wide is at least a sixth of the frame height
    else if (id === meta.subjects[0] && ["wide", "low"].includes(meta.size) && !meta.reveal && !meta.grow && !meta.opener && !meta.crowd && !(meta.bigProps ?? []).length && !(meta.need ?? []).length && !meta.entity && Math.min(1, v1) - Math.max(0, v0) < 0.16) fails.push(`${id}: small for a ${meta.size} (body ${(Math.min(1, v1) - Math.max(0, v0)).toFixed(2)} of the frame height; 0.16 wanted)`);
    const hs = spanOf(cam, boxPts(A.J.head));
    // (owner 2026-11-29) a close-up: the face big with the eyes near the middle, so the chin may touch the captions' top
    const capH = meta.size === "close" ? 0.68 : CAP;
    if (hs && !meta.hand && (hs[0] < 0 || hs[1] > 1 || hs[2] < 0 || hs[3] > capH)) {   // (pass A: a hand close-up frames the hands; its head is meant to be cut)
      if (hs[3] < 0 || hs[2] > 1 || hs[1] < 0 || hs[0] > 1) { if (["medium", "close", "two"].includes(meta.size)) fails.push(`${id}: legs_only (the head is out of the picture)`); else fails.push(`${id}: head_cut`); }
      else fails.push(`${id}: head_cut (head v ${hs[2].toFixed(2)}-${hs[3].toFixed(2)}, captions below ${capH})`);
    }
    // (owner 2026-11-29) a head tag must read: its top inside the picture
    const TG = E.tagSprites?.[id];
    if (TG?.sp.visible) { const tt = spanOf(cam, [TG.sp.position.clone().add(new THREE.Vector3(0, TG.sp.scale.y * 0.95, 0))]); if (tt && (tt[2] < 0 || tt[0] < 0 || tt[0] > 1)) fails.push(`${id}: tag_cut (the tag above the head is out of the picture)`); }
    const g = A.J.head.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const hc = g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(A.J.head.matrixWorld);
    const h = firstHit(hc, o.distanceTo(hc) - 0.5);
    if (h && !ownedBy(h.object, id) && !h.object.userData.prop) fails.push(`${id}: blocked (${h.object.name.slice(0, 24)} between the lens and the head)`);
    // (owner 2026-11-28) the subject's own raised arm / hand in front of their face
    else if (h && ownedBy(h.object, id) && /arm|hand/i.test(h.object.name) && id === (meta.subjects ?? [])[0]) fails.push(`${id}: own arm covers the face (${h.object.name.slice(0, 20)})`);
    // the chest
    const tw = new THREE.Vector3(); A.J.torso.getWorldPosition(tw);
    const chest = tw.clone().add(new THREE.Vector3(0, 0.6 * (A.meta.spec.body?.torso_h ?? 1.8) * A.k * (A.scaleNow ?? 1), 0));
    const cs = spanOf(cam, [chest]);
    if (cs && cs[0] > 0 && cs[0] < 1 && cs[2] > 0 && cs[2] < 1) { const hh = firstHit(chest, o.distanceTo(chest) - 0.4); if (hh && !ownedBy(hh.object, id) && !hh.object.userData.prop && meta.size !== "over_shoulder") fails.push(`${id}: chest_hidden (${hh.object.name.slice(0, 24)})`); }
    const b2 = spanOf(cam, [...boxPts(A.J.head), ...boxPts(A.J.torso)]);
    if (b2) boxes.push([Math.max(0, b2[0]), Math.min(1, b2[1]), Math.max(0, b2[2]), Math.min(1, b2[3])]);
  }
  // (owner 2026-11-26) a creature the line names must be built and seen (test 1's roof monster was never on screen)
  if (meta.entity && !meta.creature) fails.push("entity: the creature the line names is not in the shot");
  // (owner 2026-11-27) "everybody waves": at least meta.crowd.need townspeople in the picture, each big enough to read
  if (meta.crowd) {
    let seen = 0;
    for (const id of meta.crowd.ids ?? []) { const A = E.actors[id]; if (!A || !A.group.visible) continue; const sp = spanOf(cam, groupPts(A.group)); if (sp && sp[1] > 0.04 && sp[0] < 0.96 && sp[3] > 0.04 && sp[2] < 0.96 && sp[3] - sp[2] > 0.05) seen++; }
    if (seen < meta.crowd.need) fails.push(`crowd: only ${seen} of the townspeople are in the picture (${meta.crowd.need} wanted, ${meta.crowd.action})`);
  }
  // GROW IS MEASURABLE: the grown person clearly taller than the person beside them (1.4x) or than a door (4.2 units)
  if (meta.grow && E.actors[meta.grow.id]) {
    const A = E.actors[meta.grow.id], h = (A.meta.spec.height ?? 3.04) * (A.scaleNow ?? 1);
    const others = Object.values(E.actors).filter((B) => B !== A && B.group.visible).map((B) => (B.meta.spec.height ?? 3.04) * (B.scaleNow ?? 1));
    const ref = others.length ? Math.max(...others) * 1.4 : 4.2;
    if (meta.grow.to > 1 && h < ref) fails.push(`grow: ${meta.grow.id} is ${h.toFixed(1)} tall, not clearly taller than ${others.length ? "the person beside them" : "a door"} (${ref.toFixed(1)} wanted)`);
    if (meta.grow.to < 1 && others.length && h > Math.min(...others) * 0.7) fails.push(`grow: ${meta.grow.id} has not visibly shrunk`);
  }
  // the creature (a monster of the kit or an entity GLB)
  if (meta.creature) {
    const G = E.monsters?.[meta.creature]?.group ?? E.things?.[meta.creature]?.group;
    if (G?.visible) {
      const pts = groupPts(G), sp = spanOf(cam, pts);
      if (!sp || sp[1] < 0.02 || sp[0] > 0.98 || sp[3] < 0.02 || sp[2] > CAP) fails.push("entity: out_of_frame (the creature is not in the picture)");
      else {
        const zs = pts.map((p) => p.y), lo = Math.min(...zs), hi = Math.max(...zs), top = spanOf(cam, pts.filter((p) => p.y > lo + 0.78 * (hi - lo)));
        if (top && top[2] < 0 && !["eyes", "reveal_face", "legs"].includes(meta.cam)) fails.push("entity: head_cut (its eyes are above the frame)");
        const cov = Math.max(0, Math.min(1, sp[1]) - Math.max(0, sp[0])) * Math.max(0, Math.min(1, sp[3]) - Math.max(0, sp[2]));
        if (cov > 0.7 && !["eyes", "reveal_face", "legs"].includes(meta.cam)) fails.push(`entity: lens_wall (covers ${Math.round(cov * 100)}% of the frame)`);
        const hgt = Math.min(CAP, sp[3]) - Math.max(0, sp[2]);
        if (meta.entity && hgt < 0.14) fails.push(`entity: too_small (${Math.round(hgt * 100)}% of the height; 14 wanted)`);
        boxes.push([Math.max(0, sp[0]), Math.min(1, sp[1]), Math.max(0, sp[2]), Math.min(CAP, sp[3])]);
      }
    } else if (meta.entity) fails.push("entity: not built in this shot");
  }
  // EMPTY: 9 x 12 rays above the captions; indoors a miss (the void) or a square-on wall counts as empty
  if (meta.cam !== "screens") {
    let n = 0, empty = 0;
    const ndc = new THREE.Vector2(), by = new Map(), ph = new Map();
    const headOf = (o) => { for (let q = o; q; q = q.parent) { if (/head/i.test(q.name)) return true; } return false; };
    for (let i = 0; i < 9; i++) for (let j = 0; j < 12; j++) {
      ndc.set(((i + 0.5) / 9) * 2 - 1, 1 - ((j + 0.5) / 16) * 2);
      ray.setFromCamera(ndc, cam); ray.far = 400;
      const h = ray.intersectObjects(scene.children, true).find((x) => x.object.isMesh && shown(x.object) && !x.object.userData.noGate);
      n++;
      { let pr = null; for (let q = h?.object; q; q = q.parent) if (q.userData?.prop) { pr = q.userData.prop; break; } if (pr) ph.set(pr, (ph.get(pr) ?? 0) + 1); }
      if ((!h && meta.indoor) || (h && /wall/.test(h.object.name) && h.face && Math.abs(h.face.normal.clone().transformDirection(h.object.matrixWorld).dot(ray.ray.direction)) > 0.8)) empty++;
      // what fills the frame: a person's body part (not the head of a close-up), or one object
      const up = h?.face ? Math.abs(h.face.normal.clone().transformDirection(h.object.matrixWorld).y) > 0.85 : false;   // floors, roads, roofs from above: ground
      if (h && !up) { let who = null; for (let q = h.object; q; q = q.parent) if (q.userData?.who) { who = q.userData.who; break; } const key = who ? (headOf(h.object) ? null : `${who}'s body`) : h.object.userData.prop || h.object.userData.obj || meta.size === "insert" ? null : h.object.name; if (key) by.set(key, (by.get(key) ?? 0) + 1); }
    }
    // (owner 2026-11-27: "the frame is a yellow wall") a big story thing over half the picture: too close, its whole front or
    // side must fit with the street around it
    for (const rid of meta.bigProps ?? []) if ((ph.get(rid) ?? 0) / n > 0.5) fails.push(`frame: the ${rid} fills ${Math.round((100 * (ph.get(rid) ?? 0)) / n)}% of the picture (too close: its whole front or side must fit)`);
    if (empty / n > 0.36) fails.push(`frame: empty (${Math.round((100 * empty) / n)}% of the picture is empty wall or void)`);
    // (owner 2026-11-26) no frame filled by a leg or a wall (test 3's shots 19 and 45): one thing over half the picture
    for (const [k, c] of by) {
      const own = meta.subjects?.[0] && k === `${meta.subjects[0]}'s body`, lim = /'s body$/.test(k) ? (own && meta.size === "close" ? 0.7 : meta.size === "over_shoulder" ? 0.6 : 0.45) : 0.55;
      if (c / n > lim && !/ground|floor|zw_lawn|sky|road|grass|backdrop/.test(k)) fails.push(`frame: filled by ${k.slice(0, 30)} (${Math.round((100 * c) / n)}%)`);
    }
  }
  // TEXT the line reads: above the captions
  if (meta.read) scene.traverse((m) => { if (m.isMesh && m.visible && m.userData.textKey != null && (meta.read === true || meta.read.includes(m.userData.textKey))) { const sp = spanOf(cam, [m.getWorldPosition(new THREE.Vector3())]); if (sp && sp[0] > 0 && sp[0] < 1 && sp[2] > CAP && sp[2] < 1) fails.push(`text: under_captions (${m.userData.textKey} at v ${sp[2].toFixed(2)})`); } });
  // OBJECTS the line names: in frame, not hidden, readable
  for (const rid of meta.need ?? []) {
    let best = 0, bb = null;
    scene.traverse((m) => {
      if (!m.isMesh || !shown(m) || m.userData.prop !== rid && m.userData.obj !== rid) return;
      const sp = spanOf(cam, boxPts(m)); if (!sp) return;
      const u0 = Math.max(0, sp[0]), u1 = Math.min(1, sp[1]), v0 = Math.max(0, sp[2]), v1 = Math.min(CAP, sp[3]); if (u1 <= u0 || v1 <= v0) return;
      const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()), h = firstHit(c, o.distanceTo(c) + 0.5);
      const clear = !h || h.object === m || h.object.userData.prop === rid || h.object.userData.obj === rid || h.distance > o.distanceTo(c) - 0.3;
      const a = clear ? (u1 - u0) * (v1 - v0) : 0;
      if (a > best) { best = a; bb = [u0, u1, v0, v1]; }
    });
    if (!bb || best <= 0) fails.push(`object ${rid}: not visible`);
    else if (!["wide", "top", "low"].includes(meta.size) && best < 0.0006 && Math.max(bb[1] - bb[0], bb[3] - bb[2]) < 0.035) fails.push(`object ${rid}: too small to read`);
  }
  // THE HAND CLOSE: no face filling it
  if (meta.hand && meta.subjects?.[0] && E.actors[meta.subjects[0]]) { const sp = spanOf(cam, boxPts(E.actors[meta.subjects[0]].J.head)); if (sp) { const a = Math.max(0, Math.min(1, sp[1]) - Math.max(0, sp[0])) * Math.max(0, Math.min(1, sp[3]) - Math.max(0, sp[2])); if (a > 0.1) fails.push(`hand: face_in_frame (${Math.round(a * 100)}%)`); } }
  return { fails, boxes };
}

/** DARKNESS (darkCheck.py): from the rendered 2D canvas; subjects' boxes p90 luma >= 0.30, else the picture above the
 *  captions p90 >= 0.24 and mean >= 0.06 */
export function darkness(ctx, W, H, boxes) {
  const lum = (u0, u1, v0, v1) => {
    const x = Math.floor(u0 * W), y = Math.floor(v0 * H), w = Math.max(1, Math.floor((u1 - u0) * W)), h = Math.max(1, Math.floor((v1 - v0) * H));
    const d = ctx.getImageData(x, y, w, h).data, step = Math.max(1, Math.floor((w * h) / 6000)), L = [];
    for (let i = 0; i < w * h; i += step) { const k = i * 4; L.push((0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]) / 255); }
    L.sort((a, b) => a - b); return { p90: L[Math.floor(0.9 * (L.length - 1))] ?? 0, mean: L.reduce((a, b) => a + b, 0) / Math.max(1, L.length) };
  };
  // (owner 2026-11-27) a BLOWN-OUT area over a third of the picture fails (a glowing window filling the frame)
  { const W0 = Math.floor(W), H0 = Math.floor(H), d = ctx.getImageData(0, 0, W0, H0).data, step = Math.max(1, Math.floor((W0 * H0) / 9000)); let hot = 0, all = 0;
    for (let i = 0; i < W0 * H0; i += step) { const k = i * 4; all++; if ((0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]) / 255 > 0.96) hot++; }
    if (hot / Math.max(1, all) > 0.33) return `blown: ${Math.round((100 * hot) / all)}% of the picture is blown out (over a third)`; }
  const B = boxes.filter((b) => (b[1] - b[0]) * (b[3] - b[2]) > 0.0004);
  if (B.length) { const worst = Math.min(...B.map((b) => lum(...b).p90)); return worst >= 0.30 ? null : `dark: subject p90 ${worst.toFixed(2)}`; }
  const f = lum(0, 1, 0, CAP);
  return f.p90 < 0.24 || f.mean < 0.06 ? `dark: frame p90 ${f.p90.toFixed(2)} mean ${f.mean.toFixed(2)}` : null;
}

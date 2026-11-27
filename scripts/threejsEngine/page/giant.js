// THE GIANT (a reusable entity): a very tall, thin, white blocky figure with long arms and a big boxy head (wider at
// the top), a drawn face with a grin that can widen (smile 0..1), pivots for the arms and legs. Poses: stand,
// cover_eyes (counting), peek (fingers apart), crouch (all fours), turn_head (deg). Blender units, z up; pure f(u).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { b2t, bEulerQuat, smooth } from "./coords.js";

const D2R = Math.PI / 180;
function faceTex(smile) {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 512;
  const g = cv.getContext("2d");
  g.fillStyle = "#f3f3f0"; g.fillRect(0, 0, 512, 512);
  // the eyes: small dark squares with a thin outline, wide apart
  g.fillStyle = "#1a1a1a";
  for (const x of [150, 362]) { g.fillRect(x - 22, 170, 44, 44); g.fillStyle = "#f3f3f0"; g.fillRect(x - 14, 178, 28, 28); g.fillStyle = "#1a1a1a"; g.fillRect(x - 8, 184, 16, 16); }
  // the grin: a wide curve, wider and deeper with smile, small teeth marks
  const w = 150 + 150 * smile, depth = 60 + 70 * smile, y0 = 300;
  g.lineWidth = 14; g.lineCap = "round"; g.strokeStyle = "#1a1a1a";
  g.beginPath(); g.moveTo(256 - w, y0 - 10 - 30 * smile); g.quadraticCurveTo(256, y0 + depth * 1.6, 256 + w, y0 - 10 - 30 * smile); g.stroke();
  g.lineWidth = 5;
  for (let k = -5; k <= 5; k++) { const x = 256 + k * (w / 6.2), yy = y0 - 10 + depth * 0.78 * (1 - (k / 6.2) ** 2) - 30 * smile * (k / 6.2) ** 2; g.beginPath(); g.moveTo(x, yy - 16); g.lineTo(x, yy + 10); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildGiant(scene, { at = [0, 0, 0], height = 62, rot = 0 } = {}) {
  const k = height / 62;   // built at 62 units (8 stories at our town scale), scaled
  const M = new THREE.MeshStandardMaterial({ color: new THREE.Color("#eeeeea"), roughness: 0.75 });
  const root = new THREE.Group(); root.name = "giant"; scene.add(root);
  const box = (parent, size, loc, r = 0.4) => { const [x, y, z] = size; const m = new THREE.Mesh(new RoundedBoxGeometry(x, z, y, 2, Math.min(r, x / 2 - 0.01, y / 2 - 0.01, z / 2 - 0.01)), M); m.position.copy(b2t(loc)); m.castShadow = m.receiveShadow = true; m.userData.solid = true; parent.add(m); return m; };
  const piv = (parent, loc) => { const p = new THREE.Group(); p.position.copy(b2t(loc)); parent.add(p); return p; };
  const hip = piv(root, [0, 0, 28]);
  const J = { hip };
  for (const [s, side] of [[1, "L"], [-1, "R"]]) {
    const th = (J["thigh" + side] = piv(hip, [s * 2.4, 0, 0]));
    box(th, [3.2, 3.2, 14.5], [0, 0, -7.2]);
    const kn = (J["knee" + side] = piv(th, [0, 0, -14]));
    box(kn, [3.0, 3.0, 14.5], [0, 0, -7]);
    box(kn, [3.6, 5.2, 1.6], [0, -1.0, -14]);
  }
  const torso = (J.torso = piv(hip, [0, 0, 0]));
  box(torso, [7.5, 3.8, 14], [0, 0, 7]);
  for (const [s, side] of [[1, "L"], [-1, "R"]]) {
    const sh = (J["shoulder" + side] = piv(torso, [s * 5.2, 0, 13]));
    box(sh, [2.4, 2.4, 13.5], [0, 0, -6.6]);
    const el = (J["elbow" + side] = piv(sh, [0, 0, -13]));
    box(el, [2.2, 2.2, 13], [0, 0, -6.3]);
    box(el, [3.0, 1.6, 4.0], [0, -0.3, -14]);   // the hand
  }
  const neck = (J.neck = piv(torso, [0, 0, 14.5]));
  box(neck, [2.2, 2.2, 2.5], [0, 0, 1]);
  const headP = (J.head = piv(neck, [0, 0, 2.2]));
  // the head: a box wider at the top (a tapered block), the face drawn on its front
  const hg = new THREE.BoxGeometry(11, 11, 9.5, 1, 1, 1), pos = hg.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); const f = y > 0 ? 1.18 : 0.86; pos.setX(i, pos.getX(i) * f); pos.setZ(i, pos.getZ(i) * (y > 0 ? 1.08 : 0.9)); }
  hg.translate(0, 5.5, 0); hg.computeVertexNormals();
  const head = new THREE.Mesh(hg, M); head.castShadow = head.receiveShadow = true; head.userData.solid = true; headP.add(head);
  let smileQ = -1;
  const faceM = new THREE.MeshStandardMaterial({ map: faceTex(0.3), roughness: 0.75, transparent: false });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 10.4), faceM);
  face.position.set(0, 5.6, 5.35);   // just in front of the tapered front (Blender -y = Three +z)
  headP.add(face);
  root.position.copy(b2t(at)); root.scale.setScalar(k);
  root.quaternion.copy(bEulerQuat(0, 0, rot * D2R));
  const set = (j, r) => J[j].quaternion.copy(bEulerQuat((r[0] ?? 0) * D2R, (r[1] ?? 0) * D2R, (r[2] ?? 0) * D2R));
  const POSES = {
    stand: { shoulderL: [0, -6, 0], shoulderR: [0, 6, 0], elbowL: [-4, 0, 0], elbowR: [-4, 0, 0] },
    // solved (recreate/tune): upper arm up-forward-out to beside the face, the forearm laid inward across the eyes
    cover_eyes: { shoulderL: [-138, 25.5, 0], shoulderR: [-138, -25.5, 0], elbowL: [-105, 0, -96], elbowR: [-105, 0, 96], neck: [6, 0, 0], torso: [4, 0, 0] },
    peek: { shoulderL: [-136, 30, 0], shoulderR: [-136, -30, 0], elbowL: [-100, 0, -80], elbowR: [-100, 0, 80], neck: [6, 0, 0], torso: [4, 0, 0] },
    crouch: { thighL: [-80, 0, 0], thighR: [-80, 0, 0], kneeL: [120, 0, 0], kneeR: [120, 0, 0], torso: [-60, 0, 0], shoulderL: [-70, 0, 0], shoulderR: [-70, 0, 0], neck: [50, 0, 0], hip_dz: -14 },
  };
  return {
    root, J,
    /** spec: {pose, from, blend (s), smile 0..1, smileTo, turnHead deg, rot deg, at} at local shot time u */
    update(spec, u) {
      const P = spec.pose === "test" ? spec.test : POSES[spec.pose ?? "stand"], A = spec.pose === "test" ? spec.test : POSES[spec.from ?? spec.pose ?? "stand"], b = spec.blend ? smooth(u / spec.blend) : 1;
      for (const j of ["thighL", "thighR", "kneeL", "kneeR", "torso", "shoulderL", "shoulderR", "elbowL", "elbowR", "neck"]) {
        const a = A[j] ?? [0, 0, 0], c = P[j] ?? [0, 0, 0];
        set(j, a.map((x, i) => x + (c[i] - x) * b));
      }
      hip.position.copy(b2t([0, 0, 28 + ((A.hip_dz ?? 0) + ((P.hip_dz ?? 0) - (A.hip_dz ?? 0)) * b)]));
      // breathing (it is frozen by day, but the reference shows a tiny sway) and the head turn
      if (spec.turnHead) J.neck.quaternion.multiply(bEulerQuat(0, 0, spec.turnHead * D2R * (spec.turnBlend ? smooth(u / spec.turnBlend) : 1)));
      const sm = spec.smileTo != null ? spec.smile + (spec.smileTo - spec.smile) * Math.min(1, u / (spec.smileDur ?? 2)) : spec.smile ?? 0.3;
      const q = Math.round(sm * 20) / 20;
      if (q !== smileQ) { smileQ = q; faceM.map = faceTex(q); faceM.needsUpdate = true; }
      if (spec.rot != null) root.quaternion.copy(bEulerQuat(0, 0, spec.rot * D2R));
      if (spec.at) root.position.copy(b2t(spec.at));
      root.visible = spec.hidden !== true;
    },
  };
}

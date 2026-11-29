// THINGS THAT MOVE ON THE WORD (owner 2026-11-29: "in both references the THINGS move on the word, and people do things
// WITH things"). A prop in a shot may carry act = { kind, at (s into the shot: the word), dur (s), ...params }; the engine
// places the prop as usual (pos / path / who) and this module moves it on top, every frame.
//   things:  fall, drop_bounce, slide, spin, grow, shrink, pop_in, fly_across, glow (lights change colour), open / close
//            (a state swap: act.to), drive_in (path + stop, engine), page (a sheet with text, recipe "_page")
//   with people: pickup (ground -> the hand), hand_over (from -> to), hide_under (into the jacket), eat (to the mouth, bites),
//            hold_up (above the head), push_with (in front of the body, moving with it), bounce_ball (a ball bouncing beside
//            a runner), carry (in the hands: pose hold_box)
import * as THREE from "three";

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const HELD = new Set(["carry", "hold_up", "eat", "pickup", "hand_over", "hide_under"]);
const easeIn = (k) => k * k, easeOut = (k) => 1 - (1 - k) * (1 - k), smooth = (k) => k * k * (3 - 2 * k);
export const ACT_KINDS = ["swing", "shake", "fall", "drop_bounce", "slide", "spin", "grow", "shrink", "pop_in", "fly_across", "glow", "open", "close", "drive_in", "page",
  "pickup", "hand_over", "hide_under", "eat", "hold_up", "push_with", "bounce_ball", "carry", "ride"];

/** the world point of an actor's hand / torso / head front / the ground in front of it (three.js coordinates) */
export function bodyPoint(A, where) {
  A.group.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  if (where === "mouth") { const g = A.J.head.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; v.set(0, b.min.y + (b.max.y - b.min.y) * 0.22, b.max.z + 0.12).applyMatrix4(A.J.head.matrixWorld); return v; }
  if (where === "head") { const g = A.J.head.geometry; if (!g.boundingBox) g.computeBoundingBox(); v.set(0, (g.boundingBox.min.y + g.boundingBox.max.y) * 0.4, g.boundingBox.max.z).applyMatrix4(A.J.head.matrixWorld); return v; }
  if (where === "torso") { A.J.torso.getWorldPosition(v); v.y += 0.5; v.x += Math.sin(A.yaw) * 0.45; v.z += Math.cos(A.yaw) * 0.45; return v; }
  if (where === "front") { A.root.getWorldPosition(v); v.x += Math.sin(A.yaw) * 1.1; v.z += Math.cos(A.yaw) * 1.1; v.y = 0.02; return v; }
  if (where === "side") { A.root.getWorldPosition(v); v.x += Math.cos(A.yaw) * 0.9 + Math.sin(A.yaw) * 0.5; v.z += -Math.sin(A.yaw) * 0.9 + Math.cos(A.yaw) * 0.5; v.y = 0.02; return v; }
  (A.J.handR ?? A.J.elbowR).getWorldPosition(v); v.y -= 0.15; return v;
}
/** a prop's act at u seconds into the shot, on top of where the engine placed it (P.g at its base position) */
export function applyAct(P, u, actors, cam) {
  const a = P.pr.act; if (!a) return;
  const g = P.g, at = a.at ?? 0, dur = Math.max(0.15, a.dur ?? 0.6), k = clamp01((u - at) / dur), base = g.position.clone();
  if (P.base0 == null) {
    P.base0 = { s: g.scale.clone(), r: g.rotation.clone() };
    if (HELD.has(a.kind) && a.handSize !== false) { const bb = new THREE.Box3().setFromObject(g), sz = bb.getSize(new THREE.Vector3()), m = Math.max(sz.x, sz.y, sz.z); if (m > (a.maxSize ?? 0.9)) P.base0.s.multiplyScalar((a.maxSize ?? 0.9) / m); }
  }
  g.scale.copy(P.base0.s); g.visible = true;
  const A = (id) => actors?.[id] ?? null;
  switch (a.kind) {
    case "fall": { const h = a.h ?? 4; g.position.y = base.y + h * (1 - easeIn(k)); if (u < at) { g.position.y = base.y + h; g.visible = !!a.showBefore; } break; }
    case "drop_bounce": {
      const h = a.h ?? 3.5, t1 = at + dur;
      if (u < t1) g.position.y = base.y + h * (1 - easeIn(clamp01((u - at) / dur))) * (u < at ? 1 : 1);
      else { const b = u - t1, amp = h * 0.28 * Math.exp(-b * 4); g.position.y = base.y + Math.abs(Math.sin(b * 9)) * amp; }
      if (u < at) { g.position.y = base.y + h; g.visible = !!a.showBefore; }   // (a falling thing comes in from above, unseen before its word)
      break;
    }
    case "shake": { if (u >= at && u < at + dur) { const q = (u - at) / dur, amp = (a.amp ?? 0.06) * (1 - q); g.rotation.z = P.base0.r.z + Math.sin(u * 70) * amp; g.position.x = base.x + Math.sin(u * 53) * amp * 0.6; } break; }   // a door rattling on a knock
    case "slide": { const [dx, dz] = a.from ?? [-3.5, 0]; const e = easeOut(k); g.position.x = base.x + dx * (1 - e); g.position.z = base.z + dz * (1 - e); break; }
    case "swing": { if (u >= at) { const q = u - at; g.rotation.z = P.base0.r.z + Math.sin(q * 4.2) * (a.amp ?? 0.45) * Math.exp(-q * 0.3); } break; }   // (2026-11-29) a bell ringing: it hangs from its top, so it swings
    case "spin": {
      const turns = a.turns ?? 2, ang = turns * Math.PI * 2 * smooth(k);
      if (a.axis === "face") {
        // (owner 2026-11-29: "the clock jumps around the wall") the clock stays; two hands on its face turn
        if (!P.hands) {
          const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()), r = Math.min(sz.x, sz.y) * 0.4, inv = g.matrixWorld.clone().invert();
          const front = c.clone(); front.z = bb.max.z + 0.03;
          const hub = new THREE.Group(); hub.position.copy(front.applyMatrix4(inv)); g.add(hub);
          const mat = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.5 });
          const mk = (len, w) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.04), mat); m.position.y = len / 2; const p = new THREE.Group(); p.add(m); hub.add(p); return p; };
          P.hands = { min: mk(r * 0.95, r * 0.09), hr: mk(r * 0.6, r * 0.13) };
        }
        P.hands.min.rotation.z = -ang; P.hands.hr.rotation.z = -ang / 12;
      } else g.rotation.y = P.base0.r.y + ang;
      break;
    }
    case "grow": case "shrink": { const s0 = a.from ?? (a.kind === "grow" ? 0.45 : 1), s1 = a.to ?? (a.kind === "grow" ? 1.7 : 0.35), s = s0 + (s1 - s0) * smooth(k); g.scale.copy(P.base0.s).multiplyScalar(s); break; }
    case "pop_in": { if (u < at) { g.visible = false; break; } const q = clamp01((u - at) / 0.3), s = q < 0.7 ? (q / 0.7) * 1.18 : 1.18 - 0.18 * ((q - 0.7) / 0.3); g.scale.copy(P.base0.s).multiplyScalar(Math.max(0.001, s)); break; }
    case "fly_across": { const [dx0, dx1] = a.across ?? [-7, 7], e = smooth(k); g.position.x = base.x + dx0 + (dx1 - dx0) * e; g.position.y = base.y + (a.lift ?? 1.5) + Math.sin(e * Math.PI) * (a.arc ?? 1.2); g.rotation.z = -0.25 * Math.sin(u * 6); break; }
    case "glow": {
      // the thing itself turns the colour and throws that light on what is around it (a red room, a green glow)
      if (!P.glowMats) { P.glowMats = []; g.traverse((o) => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); P.glowMats.push({ m: o.material, c0: o.material.color.clone() }); } }); P.glowLight = new THREE.PointLight(new THREE.Color(a.color ?? "#ff3b3b"), 0, 14, 1.4); g.add(P.glowLight); P.glowLight.position.set(0, 1.6, 0.6); }
      const on = u >= at, c = new THREE.Color(a.color ?? "#ff3b3b"), r = on ? Math.min(1, (u - at) / 0.12 + 0.2) : 0;
      for (const { m, c0 } of P.glowMats) { m.color.copy(c0).lerp(c, 0.6 * r); if (m.emissive) { m.emissive.copy(c); m.emissiveIntensity = (a.strength ?? 1.6) * r; } }
      P.glowLight.intensity = 14 * (a.strength ?? 1.6) * r;
      // (owner 2026-11-29: "the light in the room turns red") the place's OWN lights take the colour (brighter would wash the
      // room out): each light's colour and the sky / ambient fill lerp toward it
      if (!P.roomLights) { let sc = g; while (sc.parent) sc = sc.parent; P.roomLights = []; sc.traverse((o) => { if (o.isLight && o !== P.glowLight) P.roomLights.push({ L: o, c0: o.color.clone(), g0: o.groundColor?.clone?.() ?? null }); }); }
      for (const x of P.roomLights) { x.L.color.copy(x.c0).lerp(c, 0.8 * r); if (x.g0) x.L.groundColor.copy(x.g0).lerp(c, 0.6 * r); }
      break;
    }
    case "open": case "close": { if (P.g2) { const after = u >= at; g.visible = !after; P.g2.visible = after; P.g2.position.copy(g.position); P.g2.rotation.copy(g.rotation); } break; }
    case "page": { const e = easeOut(k); g.position.y = base.y - (1 - e) * 1.2; g.scale.copy(P.base0.s).multiplyScalar(0.3 + 0.7 * e); if (u < at) g.visible = false; break; }
    // ---- with people
    case "pickup": { const B = A(a.who); if (!B) break; if (u >= at) { const h = bodyPoint(B, "hand"), e = smooth(clamp01((u - at) / 0.3)); g.position.lerpVectors(base, h, e); } break; }
    case "hand_over": { const F = A(a.from), T = A(a.to); if (!F || !T) break; const p0 = bodyPoint(F, "hand"), p1 = bodyPoint(T, "hand"), e = smooth(clamp01((u - at) / dur)); g.position.lerpVectors(p0, p1, u < at ? 0 : e); break; }
    case "hide_under": { const B = A(a.who); if (!B) break; const h = bodyPoint(B, "hand"), t = bodyPoint(B, "torso"), e = smooth(k); g.position.lerpVectors(h, t, u < at ? 0 : e); g.scale.copy(P.base0.s).multiplyScalar(u < at ? 1 : Math.max(0.001, 1 - e * 0.95)); break; }
    case "eat": { const B = A(a.who); if (!B) break; const h = bodyPoint(B, "hand"), m = bodyPoint(B, "mouth"), lift = u < at ? 0 : smooth(clamp01((u - at) / 0.35)); g.position.lerpVectors(h, m, lift); g.position.y -= 0.18 * lift; const bites = u < at ? 0 : Math.min(3, Math.floor((u - at) / 0.45)); g.scale.copy(P.base0.s).multiplyScalar(1 - bites * 0.18); break; }
    case "hold_up": { const B = A(a.who); if (!B) break; const h = bodyPoint(B, "hand"); g.position.set(h.x, h.y + 0.25, h.z); break; }
    case "push_with": { const B = A(a.who); if (!B) break; g.position.copy(bodyPoint(B, "front")); g.rotation.y = B.yaw; break; }
    case "bounce_ball": { const B = A(a.who); if (!B) break; const p = bodyPoint(B, "side"); g.position.set(p.x, 0.25 + Math.abs(Math.sin(u * Math.PI * (a.rate ?? 2.6))) * (a.h ?? 1.3), p.z); break; }
    case "ride": { const B = A(a.who); if (!B) break; const v = new THREE.Vector3(); B.root.getWorldPosition(v); g.rotation.y = B.yaw; g.position.set(v.x + Math.sin(B.yaw) * 0.38, 0.02, v.z + Math.cos(B.yaw) * 0.38); break; }   // the seat under the rider
    case "carry": { const B = A(a.who); if (!B) break; const h = bodyPoint(B, "hand"); g.position.copy(h); g.rotation.y = B.yaw; break; }
  }
}
/** a sheet with text on it (the recipe "_page"): white paper, black words, a thin frame */
export function pageGroup(text, { w = 2.2, h = 1.6, color = "#ffffff", ink = "#1b1b1b" } = {}) {
  const c = document.createElement("canvas"); c.width = 512; c.height = Math.round(512 * (h / w));
  const g2 = c.getContext("2d"); g2.fillStyle = color; g2.fillRect(0, 0, c.width, c.height); g2.strokeStyle = "#c8c2b4"; g2.lineWidth = 10; g2.strokeRect(5, 5, c.width - 10, c.height - 10);
  const words = String(text ?? "").split(/\s+/), lines = []; let cur = "";
  let fs = 64; g2.font = `${fs}px "Archivo Black", Arial Black, sans-serif`;
  for (const wd of words) { if (g2.measureText(`${cur} ${wd}`.trim()).width > c.width - 70) { lines.push(cur); cur = wd; } else cur = `${cur} ${wd}`.trim(); }
  if (cur) lines.push(cur);
  g2.fillStyle = ink; g2.textAlign = "center"; g2.textBaseline = "middle";
  lines.slice(0, 4).forEach((l, i) => g2.fillText(l, c.width / 2, c.height / 2 + (i - (Math.min(4, lines.length) - 1) / 2) * fs * 1.2));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide }));
  m.position.y = h / 2; m.castShadow = true; m.name = "page";
  const grp = new THREE.Group(); grp.add(m); return grp;
}

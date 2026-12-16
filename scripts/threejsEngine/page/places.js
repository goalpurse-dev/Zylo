// THE V2 PLACES in Three.js: one builder for every place payload (scripts/blockyWorlds/v2/places -> export/
// exportPlaces.mjs). A straight port of set_v2.py zv_build_set + zv_prims: the same light tables (ZV_TIMES outdoor,
// ZV_INDOOR indoor), primitives centre-located with rotations in degrees, lights only at their time, "only" state
// switches, indoor windows showing the time outside, night-only glow, text signs. A new place = a new data file.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { b2t, bEulerQuat } from "./coords.js";
import { CAL } from "./lights.js";
import { sunDir } from "./mood.js";
import { skyDome } from "./city.js";
import { PARTS } from "./things.js";

const D2R = Math.PI / 180;
export const ZV_TIMES = {
  day: { sun: [1.0, 0.96, 0.9], sun_e: 2.5, el: 52, az: -32, sky: [0.42, 0.62, 0.95], sky_s: 0.75, night: false, char: "day" },
  morning: { sun: [1.0, 0.84, 0.66], sun_e: 2.8, el: 20, az: -62, sky: [0.72, 0.8, 0.95], sky_s: 0.8, night: false, char: "morning" },
  golden: { sun: [1.0, 0.7, 0.4], sun_e: 2.9, el: 12, az: 55, sky: [0.95, 0.74, 0.52], sky_s: 0.75, night: false, char: "sunset" },
  dusk: { sun: [0.95, 0.5, 0.42], sun_e: 1.1, el: 5, az: 68, sky: [0.1, 0.055, 0.13], sky_s: 1.0, night: true, char: "sunset" },
  night: { sun: [0.45, 0.55, 1.0], sun_e: 0.5, el: 38, az: 20, sky: [0.018, 0.026, 0.065], sky_s: 1.0, night: true, char: "night" },
};
export const ZV_INDOOR = {
  day: { lamp: [1.0, 0.93, 0.82], lamp_w: 900, fill_w: 700, world: [0.3, 0.3, 0.32], win: "#BFE3FF", night: false, char: "day" },
  morning: { lamp: [1.0, 0.88, 0.74], lamp_w: 700, fill_w: 700, world: [0.3, 0.28, 0.27], win: "#FFD9B0", night: false, char: "morning" },
  golden: { lamp: [1.0, 0.8, 0.6], lamp_w: 750, fill_w: 600, world: [0.3, 0.24, 0.2], win: "#FFB070", night: false, char: "sunset" },
  dusk: { lamp: [1.0, 0.78, 0.55], lamp_w: 850, fill_w: 450, world: [0.05, 0.04, 0.07], win: "#5A4A7A", night: true, char: "sunset" },
  night: { lamp: [1.0, 0.7, 0.42], lamp_w: 700, fill_w: 200, world: [0.008, 0.012, 0.03], win: "#3A62C8", night: true, char: "night" },
};
// char_v2 ZC_CHAR_LIGHT (key, rim watts)
const CHAR_LIGHT = { day: [60, 40], morning: [80, 60], sunset: [110, 90], night: [215, 175], storm: [170, 170] };   // (2026-11-26: night faces always readable under the stronger night look)

function envOf(renderer, rgb) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), side: THREE.BackSide })));
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return tex;
}
/** a Blender area light (it shines down its -Z, or at a target) ~ a soft wide spot of P/pi candela */
function area(scene, loc, watts, rgb, target = null, cast = false, k = 1) {
  const L = new THREE.SpotLight(new THREE.Color(...rgb), (watts / Math.PI) * CAL.area * k, 0, 80 * D2R, 1, 2);
  L.position.copy(b2t(loc));
  L.target.position.copy(b2t(target ?? [loc[0], loc[1], loc[2] - 5]));
  L.castShadow = cast;
  if (cast) { L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -0.0005; L.shadow.normalBias = 0.02; }
  scene.add(L, L.target);
  return L;
}
function textPlane(body, size, colorHex) {
  const cv = document.createElement("canvas"), g = cv.getContext("2d"), fs = 128;
  g.font = `900 ${fs}px 'Arial Black', sans-serif`;
  const w = Math.ceil(g.measureText(body).width) + 16;
  cv.width = w; cv.height = Math.ceil(fs * 1.25);
  g.font = `900 ${fs}px 'Arial Black', sans-serif`; g.fillStyle = colorHex; g.textBaseline = "middle"; g.fillText(body, 8, cv.height / 2);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const h = size * 1.0, m = new THREE.Mesh(new THREE.PlaneGeometry((h * cv.width) / cv.height, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6 }));
  return m;
}

export function buildPlace(renderer, scene, P, set) {
  const time = set.time ?? "day", indoor = !!P.indoor;
  const L = (indoor ? ZV_INDOOR : ZV_TIMES)[time] ?? (indoor ? ZV_INDOOR : ZV_TIMES).day;
  const night = L.night, states = { ...(P.states ?? {}), ...(set.states ?? {}) }, texts = { ...(set.texts ?? {}) };
  const root = new THREE.Group(); root.name = "place"; scene.add(root);
  if (set.primsOnly) {
    // PORT (set_v2.py: the suburb = Stage A's street + our own additions): the light, sky and ground come from the
    // base set already built (engine.js); only this payload's own pieces are added here
  } else if (indoor) {
    // EEVEE's raytraced bounce fills a room far more than three lamps: CAL.indoor (measured vs the Blender stills)
    const K = CAL.indoor ?? 1, wl = L.world.map((x) => x + 0.25 * (K - 1) * 0.1 * L.lamp_w / 900);
    scene.environment = envOf(renderer, wl); scene.environmentIntensity = 1.0 * CAL.env * (CAL.indoorEnv ?? 1);
    scene.background = new THREE.Color(...L.world);
    const lt = P.light ?? {};
    area(scene, lt.lamp_at ?? [0, 0, 6.8], L.lamp_w, L.lamp, null, true, K);
    area(scene, lt.fill_at ?? [1.5, -9.0, 4.5], L.fill_w, [1.0, 0.95, 0.9], lt.fill_tgt ?? [0, 0, 1.8], false, K);
    area(scene, [0, -2, 7.5], L.fill_w * 0.5, L.lamp, null, false, K);
    texts._window ??= L.win;
  } else {
    // (2026-11-28) A STAGE'S OWN SKY (placeKit MOODS -> P.look): storm, red sky, dusk haze, fog ... set the sky's top and
    // horizon, the sun's tint and strength, the clouds and the haze; without a look, the time of day decides as before
    const LK = P.look ?? null, hex3 = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
    const sky = LK ? hex3(LK.horizon) : L.sky.map((x) => x * L.sky_s);
    scene.environment = envOf(renderer, LK ? hex3(LK.ambient ?? LK.horizon) : sky); scene.environmentIntensity = 1.0 * CAL.env * (LK?.env ?? 1);
    scene.background = new THREE.Color(...sky);
    // THE LOOK (owner 2026-11-26: "daytime sets are flat grey"): a sky gradient (deep at the top, pale at the horizon)
    if (LK) { const D = skyDome(scene); D.paint(LK.top, LK.horizon); }
    else { const top = new THREE.Color(...sky).multiplyScalar(night ? 0.55 : 0.78), hor = new THREE.Color(...sky).lerp(new THREE.Color(night ? 0x1a2448 : 0xf3f7ff), night ? 0.35 : 0.55); const D = skyDome(scene); D.paint(`#${top.getHexString()}`, `#${hor.getHexString()}`); }
    // a fog mood: real scene fog (things fade with distance); set or cleared every time (the page reuses one scene)
    scene.fog = LK?.fog ? new THREE.Fog(new THREE.Color(LK.fog.color ?? LK.horizon), LK.fog.near ?? 8, LK.fog.far ?? 60) : null;
    const d = sunDir(90 - (LK?.el ?? L.el), L.az), S = new THREE.DirectionalLight(LK?.sun ? new THREE.Color(LK.sun) : new THREE.Color(...L.sun), L.sun_e * CAL.sun * (LK?.sun_k ?? 1));
    S.position.copy(b2t(d.map((x) => x * 120))); S.target.position.set(0, 0, 0); S.castShadow = true;
    S.shadow.mapSize.set(4096, 4096); Object.assign(S.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 400 });
    S.shadow.bias = -0.0003; S.shadow.normalBias = 0.03; S.shadow.radius = 4; S.shadow.blurSamples = 12;   // soft shadows
    scene.add(S, S.target);
    const g = new THREE.Mesh(new THREE.BoxGeometry(600, 0.2, 600), new THREE.MeshStandardMaterial({ color: (() => { const c0 = new THREE.Color((P.ground ?? {}).c ?? "#8DBF63"), o = {}; c0.getHSL(o); if (!night && o.h > 0.04 && o.h < 0.16 && o.l < 0.8) c0.setHSL(o.h, Math.min(o.s, 0.22), 0.84); return c0; })().offsetHSL(0, 0.12, -0.03), roughness: 0.9 }));
    g.position.copy(b2t([0, 0, -0.2])); g.receiveShadow = true; root.add(g);
    if (LK?.clouds) {
      // the look's clouds: n puffs in a band (low = a heavy storm deck in the upper frame), their own colour and glow
      const C = LK.clouds, rnd = (i) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
      const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(C.color), roughness: 1, emissive: new THREE.Color(C.color), emissiveIntensity: C.glow ?? 0.2 });
      for (let i = 0; i < (C.n ?? 8); i++) {
        const x = -170 + rnd(i) * 340, y = 90 + rnd(i + 50) * 140, z = (C.low ? 34 : 70) + rnd(i + 90) * (C.low ? 22 : 35), r = (C.size ?? 16) * (0.7 + rnd(i + 130) * 0.7);
        const c = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8), mat); c.position.copy(b2t([x, y, z])); c.scale.set(2.4, C.flat ?? 0.5, 1.1); c.userData.noGate = true; root.add(c);
      }
    } else if (!night) for (const [x, y, z, r] of [[-60, 150, 70, 14], [10, 170, 85, 18], [70, 140, 75, 12], [-20, 190, 95, 16]]) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.35 }));
      c.position.copy(b2t([x, y, z])); c.scale.set(2.2, 0.55, 1.0); root.add(c);
    }
  }
  // the primitives (zv_prims)
  const mats = new Map();
  const matOf = (p) => {
    let c = p.c ?? "#CCCCCC", e = p.e;
    if (p.win && texts._window) { c = texts._window; e = texts._window; }
    if (p.glow === "night" && !night) e = null;
    const es = e ? p.es ?? 1.0 : 0;
    const key = [c, p.rough ?? 0.6, p.metal ?? 0, e, es, p.alpha ?? 1].join("|");
    if (!mats.has(key)) {
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: p.rough ?? 0.6, metalness: p.metal ?? 0 });
      if (e && es > 0) { m.emissive = new THREE.Color(e); m.emissiveIntensity = es; }
      if ((p.alpha ?? 1) < 1) { m.transparent = true; m.opacity = p.alpha; }
      mats.set(key, m);
    }
    return mats.get(key);
  };
  // (owner 2026-11-29) BRIGHTER, MORE COLOURFUL DAYTIME: a big upright beige / brown box (a wall, a house front) gets a bright
  // colour (white, mint, sky, butter, coral, lilac: picked by where it stands, so a street varies); a lawn gets greener.
  // Doors, furniture and small pieces keep theirs; the night look is unchanged.
  const BRIGHT = ["#FFFFFF", "#A8E6CF", "#9ED8F0", "#FFE08A", "#FFB3A7", "#C9B6F2", "#F7F3EA"];
  const hsl = (c) => { const o = {}; new THREE.Color(c).getHSL(o); return o; };
  const brighten = (p) => {
    if (night || p.t !== "box" || !p.s || p.e || p.win || p.part) return p;
    const H = hsl(p.c ?? "#CCCCCC"), [sx, sy, sz] = p.s, face = Math.max(sx, sy) * sz;
    // (indoors only the coloured ones: a white room blew the picture out, 2026-11-29 kitchen long take)
    const pal = P.indoor ? BRIGHT.filter((c) => !["#FFFFFF", "#F7F3EA"].includes(c)) : BRIGHT;
    if (sz >= 1.5 && face >= 6 && H.h > 0.04 && H.h < 0.16 && H.s > 0.12 && H.s < 0.75 && H.l > 0.25 && H.l < 0.9) { const n = Math.abs(Math.round((p.at?.[0] ?? 0) * 0.37 + (p.at?.[1] ?? 0) * 0.61)) % pal.length; return { ...p, c: pal[n] }; }
    if (sz < 0.5 && Math.max(sx, sy) > 4 && H.h > 0.2 && H.h < 0.42 && H.s > 0.15) { const c = new THREE.Color(p.c); c.setHSL(H.h, Math.min(0.75, H.s + 0.18), Math.max(0.48, H.l)); return { ...p, c: `#${c.getHexString()}` }; }
    return p;
  };
  const PUBLIC = /townhall|town_hall|school|library|museum|police|hospital|bank|castle/;
  if (PUBLIC.test(String(P.id ?? "")) || PUBLIC.test(String(P.name ?? "").toLowerCase().replace(/ /g, "_"))) {
    // bunting across the front of the biggest building (its top edge, facing the street)
    const bx = (P.prims ?? []).filter((q) => q.t === "box" && q.s && q.at && q.s[2] > 3 && q.at[1] > -2).sort((a, b) => b.s[0] * b.s[2] - a.s[0] * a.s[2])[0];
    if (bx) {
      const cols = ["#E74C3C", "#F1C40F", "#3498DB", "#2ECC71", "#FFFFFF", "#FF7AB6"], w = bx.s[0], y = bx.at[1] - bx.s[1] / 2 - 0.15;
      for (const [row, z] of [[0, bx.at[2] + bx.s[2] / 2 - 0.5], [1, bx.at[2] + bx.s[2] / 2 - 1.6]]) {
        const n = Math.max(6, Math.round(w / 0.9));
        const line = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, w, 6), new THREE.MeshStandardMaterial({ color: 0x555555 })); line.rotation.z = Math.PI / 2; line.position.copy(b2t([bx.at[0], y, z])); line.userData.noGate = true; root.add(line);
        for (let i = 0; i < n; i++) {
          const x = bx.at[0] - w / 2 + ((i + 0.5) / n) * w, sag = Math.sin(((i + 0.5) / n) * Math.PI) * 0.35;
          const f = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 3), new THREE.MeshStandardMaterial({ color: new THREE.Color(cols[(i + row * 3) % cols.length]), roughness: 0.8 }));
          f.rotation.x = Math.PI; f.scale.set(1, 1, 0.18); f.position.copy(b2t([x, y, z - sag - 0.3])); f.userData.noGate = true; root.add(f);
        }
      }
    }
  }
  let lights = 0;
  for (const [k, p0] of (P.prims ?? []).entries()) {
    const p = brighten(p0);
    if ((p.when === "night" && !night) || (p.when === "day" && night)) continue;
    if (p.only) { const [nm, vals] = p.only.split("="); if (!vals.split("|").includes(states[nm] ?? "")) continue; }
    const rot = [p.rx ?? 0, p.ry ?? 0, p.rz ?? 0];
    if (p.t === "light") {
      const kind = p.kind ?? "POINT", rgb = new THREE.Color(p.c);
      if (kind === "POINT") { const Lp = new THREE.PointLight(rgb, (p.w / (4 * Math.PI)) * CAL.point, 0, 2); Lp.position.copy(b2t(p.at)); scene.add(Lp); }
      else area(scene, p.at, p.w, [rgb.r, rgb.g, rgb.b]);
      lights++;
      continue;
    }
    let mesh;
    if (p.t === "box") {
      const [x, y, z] = p.s, bev = Math.min(p.bev ?? 0.04, x / 2 - 1e-3, y / 2 - 1e-3, z / 2 - 1e-3);
      mesh = new THREE.Mesh(bev > 0.005 ? new RoundedBoxGeometry(x, z, y, 2, bev) : new THREE.BoxGeometry(x, z, y), matOf(p));
    } else if (p.t === "cyl") {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(p.r2 ?? p.r, p.r, p.h, p.v ?? 24), matOf(p));
    } else if (p.t === "sph") {
      const seg = p.v ?? 16, m = matOf(p);
      const mm = m;   // smooth shading, as Blender renders the v2 spheres (owner 2026-11-26)
      mesh = new THREE.Mesh(new THREE.SphereGeometry(p.r, seg, Math.max(3, seg >> 1)), mm);
      const sc = p.sc ?? [1, 1, 1];
      mesh.scale.set(sc[0], sc[2], sc[1]);
    } else if (p.t === "text") {
      const body = p.key ? texts[p.key] ?? p.body : p.body;
      mesh = textPlane(String(body), p.size ?? 1.0, p.c ?? "#222222");
      rot[0] += 0;   // Blender rotates the text up by 90 deg about X: a plane already stands in Three.js
    } else if (p.t === "part") {
      // a PARTS LIBRARY model (loaded by the engine before the place is built); h = wanted height, k = extra scale
      const src = PARTS.get(p.id); if (!src) continue;
      mesh = src.scene.clone(true); mesh.scale.setScalar((p.h ? p.h / Math.max(1e-3, src.h) : 1) * (p.k ?? 1));
      if (p.c) mesh.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color = new THREE.Color(p.c); } });
      const backdrop = /cliff|hill|mountain|backdrop/.test(`${p.tag ?? ""} ${p.id}`);
      mesh.traverse((o) => { if (o.isMesh) { o.castShadow = !backdrop; o.receiveShadow = true; o.userData.solid = p.solid !== false; if (backdrop) o.name = `backdrop_${o.name}`; if (String(p.tag ?? "").startsWith("obj_")) o.userData.obj = String(p.tag).slice(4); } });
    } else continue;
    mesh.name = `zs${k}_${p.tag ?? p.t}`;
    if (p.t === "text") mesh.userData.textKey = p.key ?? null;
    if (String(p.tag ?? "").startsWith("obj_")) mesh.userData.obj = String(p.tag).slice(4);
    mesh.position.copy(b2t(p.at));
    mesh.quaternion.copy(bEulerQuat(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R));
    if (p.sc && p.t !== "sph" && p.t !== "part") mesh.scale.set(p.sc[0], p.sc[2], p.sc[1]);
    mesh.castShadow = p.t !== "text"; mesh.receiveShadow = true;
    mesh.userData.solid = p.solid !== false && p.t !== "text";
    if (/tree|pine|bush|palm|leaf|foliage/.test(String(p.tag ?? "")) && (p.at?.[2] ?? 0) > 1.2) mesh.userData.bend = { p: mesh.position.clone(), ph: (p.at[0] + p.at[1]) % 6.28, k: Math.min(0.6, (p.at[2] ?? 0) * 0.08) };   // bends in the wind
    root.add(mesh);
  }
  // night: a glow around the lights (the selective bloom: only emitters); day: a soft haze toward the horizon
  const LKfx = !indoor ? P.look ?? null : null;
  const fx = () => (LKfx?.haze ? { haze: { color: (() => { const c = new THREE.Color(LKfx.haze.color); return [c.r, c.g, c.b]; })(), density: LKfx.haze.density ?? 0.006, base: 0, falloff: 0.05, sky: LKfx.haze.sky ?? 0.3 }, ...(night ? { bloom: { strength: 0.95, radius: 0.55, min: 1.0 } } : {}) }
    : night ? { bloom: { strength: 0.95, radius: 0.55, min: 1.0 } } : indoor ? {} : { haze: { color: [0.86, 0.9, 0.97], density: 0.004, base: 0, falloff: 0.05, sky: 0.25 } });
  return { fx, look: { toneMapping: "linear", exposure: 1.0, sat: 1.12, con: 1.06 }, charLight: CHAR_LIGHT[L.char] ?? CHAR_LIGHT.day, place: P.id, lights, update: null, indoor, spots: P.spots, cameras: P.cameras };
}

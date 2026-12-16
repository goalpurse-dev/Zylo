// THE PLACE BUILDER + PROPS KIT (order runner 2026-11-26). A place the menu lacks is built from kit parts: a room shell
// (floor, walls, ceiling, windows, a door) or an outdoor ground with a backdrop, plus props from the kit placed on named
// slots (no free coordinates from the model). "dress" adds props to an existing place. Every built place is saved to the
// library (reference/blocky-worlds/threejs/places_built) with the standard spots and cameras, so later orders reuse it.
import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------- props: prims around the prop's floor centre (z up, front -y)
const P = (t, at, o) => ({ t, at, solid: false, rough: 0.7, ...o });
const box = (at, s, c, o = {}) => P("box", at, { s, c, ...o });
/** a hex colour made darker (k < 1) or lighter (k > 1) */
const shade = (hex, k) => (/^#[0-9a-f]{6}$/i.test(hex) ? `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, "0")).join("")}` : hex);
const cyl = (at, r, h, c, o = {}) => P("cyl", at, { r, h, c, ...o });
const sph = (at, r, c, o = {}) => P("sph", at, { r, c, ...o });
const light = (at, c, w) => ({ t: "light", at, c, w, kind: "POINT" });
export const PROPS = {
  bed: (c = "#E8505B") => [box([0, 0, 0.35], [2.8, 5.2, 0.7], "#8A5A3A"), box([0, 0.1, 0.88], [2.7, 4.6, 0.35], "#FFFFFF"), box([0, -0.4, 1.1], [2.8, 3.6, 0.18], c), box([0, 2.0, 1.25], [1.9, 0.9, 0.35], "#F4F0E6")],
  blankets: (c = "#5B8FD9") => [box([0, 0, 0.14], [2.4, 1.8, 0.28], c), box([0.2, 0.1, 0.4], [2.0, 1.5, 0.24], "#E8A040"), box([-0.1, -0.1, 0.62], [1.7, 1.3, 0.2], "#6FBF73")],
  pillows: (c = "#F4E3F0") => [box([-0.7, 0, 0.25], [1.2, 0.8, 0.5], c, { bev: 0.2 }), box([0.7, 0.2, 0.25], [1.2, 0.8, 0.5], "#BFD9E8", { bev: 0.2 }), box([0, 0.1, 0.7], [1.1, 0.75, 0.45], "#FFE7A8", { bev: 0.2 })],
  soup_pot: () => [box([0, 0, 0.7], [1.8, 1.8, 1.4], "#8A5A3A"), cyl([0, 0, 1.8], 0.62, 0.8, "#6E7780", { metal: 0.6, rough: 0.35 }), cyl([0, 0, 2.2], 0.66, 0.08, "#59616A", { metal: 0.6 }), cyl([0, 0, 2.15], 0.56, 0.04, "#E0803A", { e: "#E0803A", es: 0.4 }), box([-0.75, 0, 2.0], [0.2, 0.12, 0.12], "#333333"), box([0.75, 0, 2.0], [0.2, 0.12, 0.12], "#333333"), sph([0, 0, 2.9], 0.3, "#FFFFFF", { alpha: 0.35 }), sph([0.2, 0.1, 3.4], 0.24, "#FFFFFF", { alpha: 0.25 })],
  campfire: () => [...Array.from({ length: 8 }, (_, i) => sph([Math.cos(i * 0.785) * 0.9, Math.sin(i * 0.785) * 0.9, 0.2], 0.28, "#7A7A7A")), cyl([0, 0, 0.25], 0.12, 1.5, "#6B4423", { rx: 90, rz: 30 }), cyl([0, 0, 0.25], 0.12, 1.5, "#6B4423", { rx: 90, rz: -40 }),
    { t: "cyl", at: [0, 0, 0.8], r: 0.45, r2: 0.02, h: 1.1, c: "#FF8A1E", e: "#FF8A1E", es: 4, solid: false }, { t: "cyl", at: [0.15, 0.1, 0.65], r: 0.3, r2: 0.02, h: 0.8, c: "#FFD23A", e: "#FFD23A", es: 5, solid: false }, light([0, 0, 1.4], "#FF9A40", 900)],
  board_game: () => [box([0, 0, 0.3], [2.4, 2.4, 0.6], "#A0703A"), box([0, 0, 0.63], [1.6, 1.6, 0.06], "#F4F0E4"), ...Array.from({ length: 16 }, (_, i) => ((i + Math.floor(i / 4)) % 2 ? box([(i % 4 - 1.5) * 0.4, (Math.floor(i / 4) - 1.5) * 0.4, 0.67], [0.4, 0.4, 0.02], "#2A6FB0") : null)).filter(Boolean),
    cyl([-0.4, -0.4, 0.78], 0.1, 0.25, "#E74C3C"), cyl([0.4, 0.4, 0.78], 0.1, 0.25, "#F1C40F"), box([1.0, -0.9, 0.66], [0.5, 0.7, 0.04], "#FFFFFF")],
  string_lights: () => [...Array.from({ length: 15 }, (_, i) => sph([(i - 7) * 1.0, 0, 6.6 - Math.sin((i / 14) * Math.PI) * 0.7], 0.14, ["#FFD27A", "#FF7A7A", "#7AD0FF", "#9CFF7A"][i % 4], { e: ["#FFD27A", "#FF7A7A", "#7AD0FF", "#9CFF7A"][i % 4], es: 5 })), light([-3, -0.5, 6], "#FFD8A0", 260), light([3, -0.5, 6], "#FFD8A0", 260)],
  toys: () => [sph([-0.8, 0, 0.55], 0.55, "#B5763A"), sph([-0.8, 0, 1.35], 0.4, "#B5763A"), sph([-1.12, 0, 1.68], 0.15, "#8A5A2A"), sph([-0.48, 0, 1.68], 0.15, "#8A5A2A"), sph([0.6, -0.4, 0.4], 0.4, "#E74C3C"), box([0.9, 0.6, 0.25], [0.5, 0.5, 0.5], "#3498DB"), box([1.3, 0.3, 0.25], [0.5, 0.5, 0.5], "#F1C40F"), box([1.1, 0.45, 0.75], [0.5, 0.5, 0.5], "#2ECC71")],
  boxes: () => [box([0, 0, 0.6], [1.6, 1.4, 1.2], "#C49A6C"), box([0.2, 0.1, 1.75], [1.3, 1.1, 1.1], "#B88A5A"), box([-1.4, 0.3, 0.5], [1.2, 1.0, 1.0], "#C49A6C")],
  ladder: () => [box([-0.55, 0, 3], [0.15, 0.15, 6], "#8A6A4A"), box([0.55, 0, 3], [0.15, 0.15, 6], "#8A6A4A"), ...Array.from({ length: 8 }, (_, i) => box([0, 0, 0.5 + i * 0.72], [1.1, 0.12, 0.1], "#8A6A4A"))],
  table: (c = "#A0703A") => [box([0, 0, 1.4], [3.2, 2.0, 0.15], c), ...[[-1.4, -0.8], [1.4, -0.8], [-1.4, 0.8], [1.4, 0.8]].map(([x, y]) => box([x, y, 0.68], [0.15, 0.15, 1.36], c))],
  chair: (c = "#8A5A3A") => [box([0, 0, 0.9], [1.0, 1.0, 0.12], c), box([0, 0.45, 1.6], [1.0, 0.1, 1.3], c), ...[[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].map(([x, y]) => box([x, y, 0.45], [0.1, 0.1, 0.9], c))],
  sofa: (c = "#5B7FA8") => [box([0, 0, 0.5], [4.2, 1.8, 1.0], c), box([0, 0.75, 1.4], [4.2, 0.4, 1.6], c), box([-2.0, 0, 1.1], [0.4, 1.8, 0.9], c), box([2.0, 0, 1.1], [0.4, 1.8, 0.9], c)],
  shelf: () => [box([0, 0, 2.2], [2.8, 0.8, 4.4], "#8A5A3A"), ...Array.from({ length: 12 }, (_, i) => box([(i % 6 - 2.5) * 0.4, -0.1, 0.9 + Math.floor(i / 6) * 1.6], [0.3, 0.6, 1.0], ["#C0392B", "#2F6FD0", "#27AE60", "#F1C40F", "#8E44AD", "#E67E22"][i % 6]))],
  lamp: () => [cyl([0, 0, 0.05], 0.4, 0.1, "#333333"), cyl([0, 0, 2.0], 0.06, 4.0, "#333333"), cyl([0, 0, 4.1], 0.7, 0.8, "#FFE7B0", { r2: 0.45, e: "#FFD27A", es: 1.5 }), light([0, 0, 4.0], "#FFD8A0", 300)],
  lantern: () => [cyl([0, 0, 0.45], 0.3, 0.9, "#FFD27A", { e: "#FFB040", es: 3 }), cyl([0, 0, 0.95], 0.35, 0.1, "#333333"), light([0, 0, 0.6], "#FFB060", 220)],
  rug: (c = "#C0504D") => [cyl([0, 0, 0.03], 2.6, 0.05, c), cyl([0, 0, 0.04], 1.8, 0.05, "#F1D2A0")],
  tv: () => [box([0, 0, 0.7], [3.4, 1.0, 1.4], "#5A4030"), box([0, 0, 2.6], [3.0, 0.2, 1.8], "#111111"), box([0, -0.11, 2.6], [2.8, 0.02, 1.6], "#6FA8FF", { e: "#6FA8FF", es: 1.5 })],
  crates: () => [box([0, 0, 0.7], [1.4, 1.4, 1.4], "#9A7448"), box([1.5, 0.2, 0.6], [1.2, 1.2, 1.2], "#8A6A40")],
  tree: () => [cyl([0, 0, 2.2], 0.45, 4.4, "#6B4423"), sph([0, 0, 5.6], 2.3, "#2E7D32"), sph([0.9, 0.4, 4.8], 1.5, "#388E3C")],
  pine: () => [cyl([0, 0, 1.2], 0.35, 2.4, "#6B4423"), { t: "cyl", at: [0, 0, 3.6], r: 2.0, r2: 0.05, h: 4.2, c: "#1F5A2A", solid: false }, { t: "cyl", at: [0, 0, 5.6], r: 1.4, r2: 0.05, h: 3.0, c: "#24693A", solid: false }],
  rock: () => [sph([0, 0, 0.5], 1.0, "#8A8A8A", { sc: [1.4, 1, 0.7] }), sph([1.0, 0.4, 0.35], 0.6, "#7A7A7A")],
  bush: () => [sph([0, 0, 0.7], 1.0, "#3E8E41"), sph([0.9, 0.2, 0.55], 0.7, "#4CA050")],
  tent: (c = "#E67E22") => [box([-0.85, 0, 1.25], [0.12, 3.6, 2.9], c, { ry: 32 }), box([0.85, 0, 1.25], [0.12, 3.6, 2.9], c, { ry: -32 }), box([0, -1.75, 1.0], [1.2, 0.05, 1.9], "#5A3A1A")],
  fence: () => [...Array.from({ length: 7 }, (_, i) => box([(i - 3) * 1.2, 0, 0.8], [0.18, 0.18, 1.6], "#F4EEE2")), box([0, 0, 1.2], [7.6, 0.12, 0.2], "#F4EEE2"), box([0, 0, 0.6], [7.6, 0.12, 0.2], "#F4EEE2")],
  cage: () => [...Array.from({ length: 10 }, (_, i) => cyl([Math.cos(i * 0.628) * 1.4, Math.sin(i * 0.628) * 1.4, 1.8], 0.06, 3.6, "#555555", { metal: 0.7 })), cyl([0, 0, 3.65], 1.5, 0.12, "#444444"), cyl([0, 0, 0.06], 1.5, 0.12, "#444444")],
};
export const PROP_KINDS = Object.keys(PROPS);
// named slots in a room (x, y on the floor); a prop's slot is chosen by the planner, never a coordinate
export const SLOTS = { back_left: [-5, 3.2], back: [0, 4.2], back_right: [5, 3.2], left: [-6, -0.5], right: [6, -0.5], centre: [0, 1.8], front_left: [-4.5, -4], front_right: [4.5, -4], beside_hero: [2.6, -1.2], far_left: [-9, 6], far_right: [9, 6], far_back: [0, 10] };
function placeProp(kind, slot, color, rot = 0, k = 1, extra = {}) {
  // the props kit, or a story's own built recipe (storyBuild.mjs)
  const f = PROPS[kind] ?? (extra[kind]?.prims ? () => extra[kind].prims : null); if (!f) return [];
  const [x0, y0] = SLOTS[slot] ?? SLOTS.centre, a = (rot * Math.PI) / 180;
  return f(color).map((p) => {
    const q = { ...p, tag: `prop_${kind}` };
    const [x, y, z] = p.at, X = x * Math.cos(a) - y * Math.sin(a), Y = x * Math.sin(a) + y * Math.cos(a);
    q.at = kind === "string_lights" ? [X * k, y0 > 2 ? 5.9 : Y, z] : [x0 + X * k, y0 + Y * k, z * k];
    if (q.s) q.s = q.s.map((v) => v * k); if (q.r) q.r *= k; if (q.h) q.h *= k;
    if (p.t !== "light") q.rz = (p.rz ?? 0) + rot;
    return q;
  });
}

// ---------------------------------------------------------------- the place builder
const STD_SPOTS = { hero: { at: [0, -1.8, 0], tag: "" }, two_a: { at: [-1.6, -1.2, 0], tag: "" }, two_b: { at: [1.6, -1.2, 0], tag: "" } };
const STD_CAMS = {
  wide: { loc: [0, -16.8, 6.5], tgt: [0, 1.2, 2.2], lens: 18, shot: "wide", people: ["hero"] },
  medium: { loc: [2.02, -16.92, 3.4], tgt: [0, -1.8, 0.25], lens: 30, shot: "medium", people: ["hero"] },
  two: { loc: [0, -15.6, 3.2], tgt: [0, -1.2, 0], lens: 26, shot: "two", people: ["two_a", "two_b"] },
  close: { loc: [0.84, -13.02, 3], tgt: [0, -1.8, 1.25], lens: 40, shot: "close", people: ["hero"] },
  monster_wide: { loc: [0, -17.5, 4.2], tgt: [0, 2.5, 3.6], lens: 18, shot: "wide", people: ["hero"], creature: "cr_back" },
  props: { loc: [0, -9, 4.5], tgt: [0, 3, 1.2], lens: 24, shot: "insert", people: [] },
};
const LIGHTS = { warm: { c: "#FFD8A0", w: 900 }, cold: { c: "#BFD8FF", w: 700 }, dim: { c: "#FFB070", w: 350 }, dark: { c: "#8090C0", w: 120 } };
// (2026-11-28) AN OUTDOOR STAGE'S MOOD: its own sky (top / horizon), sun tint and strength, clouds, haze and ground, so
// "a stormy sky" and "a red sky" are not the same white park. sky = what the frame's top must look like (the name check)
export const MOODS = {
  clear: { top: "#3D7BD9", horizon: "#BFD9F5", sun: "#FFF4E0", sun_k: 1, el: 52, clouds: { n: 5, color: "#FFFFFF", glow: 0.35, size: 15 }, haze: { color: "#DCE8F7", density: 0.004 }, ground: "#5E8F4A", words: /\b(sunny|clear|bright|summer|day)\b/ },
  storm: { top: "#1E222B", horizon: "#4A505C", ambient: "#3A3F4A", sun: "#B8C2D6", sun_k: 0.45, el: 40, env: 0.8, clouds: { n: 26, color: "#2A2E36", glow: 0.05, size: 24, low: true, flat: 0.6 }, haze: { color: "#5A606C", density: 0.009 }, ground: "#3F5A3A", words: /\b(storm\w*|thunder|black cloud|dark cloud|rain\w*)\b/ },
  red_sky: { top: "#5A0B0B", horizon: "#D8402A", ambient: "#8A2A1E", sun: "#FF8A5A", sun_k: 0.8, el: 14, clouds: { n: 14, color: "#7A1A14", glow: 0.3, size: 20, flat: 0.45 }, haze: { color: "#B8452E", density: 0.008 }, ground: "#5A3A2A", words: /\b(red sky|crimson sky|red clouds|fire sky|burning sky|sky (is|turns|goes) red)\b/ },
  dusk_haze: { top: "#2E2A5A", horizon: "#F2A86A", ambient: "#8A6A70", sun: "#FFB070", sun_k: 0.7, el: 8, clouds: { n: 8, color: "#E79A7A", glow: 0.35, size: 16, flat: 0.4 }, haze: { color: "#E8B08A", density: 0.008 }, ground: "#6A7A3A", words: /\b(dusk|sunset|evening|haz\w*|twilight)\b/ },
  golden: { top: "#4F7FD0", horizon: "#FFD39A", sun: "#FFC27A", sun_k: 1.1, el: 14, clouds: { n: 6, color: "#FFE2B8", glow: 0.4, size: 15 }, haze: { color: "#FFE0B0", density: 0.005 }, ground: "#7A9A3A", words: /\b(golden|warm light|late afternoon)\b/ },
  overcast: { top: "#7D8592", horizon: "#B9BEC6", ambient: "#9AA0AA", sun: "#E6E9EE", sun_k: 0.6, el: 50, clouds: { n: 22, color: "#A9AFB8", glow: 0.15, size: 22, flat: 0.55 }, haze: { color: "#BFC4CC", density: 0.007 }, ground: "#5C7550", words: /\b(overcast|grey|gray|cloudy|gloomy)\b/ },
  fog: { top: "#9AA3AD", horizon: "#C9CED4", ambient: "#B0B6BE", sun: "#E8ECF0", sun_k: 0.5, el: 40, clouds: { n: 4, color: "#D6DADF", glow: 0.2, size: 18 }, haze: { color: "#C9CED4", density: 0.03, sky: 0.6 }, fog: { color: "#C3C9D0", near: 6, far: 38 }, ground: "#56684E", words: /\b(fog\w*|mist\w*)\b/ },
  eerie_green: { top: "#0E2418", horizon: "#5C8A5A", ambient: "#3E6A48", sun: "#B8F0B0", sun_k: 0.55, el: 30, clouds: { n: 12, color: "#2E4A34", glow: 0.25, size: 20, flat: 0.5 }, haze: { color: "#4E7A56", density: 0.01 }, ground: "#2E4A2A", words: /\b(eerie|toxic|green sky|strange glow)\b/ },
  snow: { top: "#8FA8C8", horizon: "#E4ECF5", ambient: "#D0DCEA", sun: "#F4F8FF", sun_k: 0.8, el: 30, clouds: { n: 16, color: "#A9B8CC", glow: 0.15, size: 20, flat: 0.5 }, haze: { color: "#E8EEF5", density: 0.008 }, ground: "#EEF2F7", words: /\b(snow\w*|winter|ice|frozen)\b/ },
};
/** the mood a stage's name asks for (storm in the name -> storm), or null */
export const moodOfName = (name) => Object.entries(MOODS).find(([, m]) => m.words.test(String(name ?? "").toLowerCase()))?.[0] ?? null;
const lum = (h) => (/^#[0-9a-f]{6}$/i.test(h ?? "") ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0) : 0.5);
/** an outdoor ground: its own colour, but never near-white unless the mood is snow (the "white park" stages) */
function groundOf(spec) {
  const m = MOODS[spec.mood], g = spec.ground ?? m?.ground ?? "#5E8F4A";
  return lum(g) > 0.78 && spec.mood !== "snow" ? m?.ground ?? "#5E8F4A" : g;
}
/** spec: {id, what, kind: room | outdoor | dress, base (dress), size: small|medium|big, wall, floor, ground, light, windows, door, props: [{kind, slot, color, rot}]} */
export function buildPlaceSpec(spec, basePayload = null, extra = {}) {
  const prims = [];
  const sz = { small: [14, 7], medium: [17, 8], big: [22, 10] }[spec.size ?? "medium"] ?? [17, 8];
  const [W, H] = sz, back = 6.15;
  if (spec.kind === "room") {
    const wall = spec.wall ?? "#C9B79C", floor = spec.floor ?? "#9A7A58";
    prims.push(box([0, -8, -0.1], [W + 8, 36, 0.2], floor), box([0, back, H / 2], [W + 0.6, 0.3, H], wall, { tag: "wall" }), box([-(W / 2 + 0.15), -6, H / 2], [0.3, 24, H], wall, { tag: "wall" }), box([W / 2 + 0.15, -6, H / 2], [0.3, 24, H], wall, { tag: "wall" }),
      box([0, -6, H + 0.1], [W + 0.6, 24, 0.2], wall, { tag: "wall" }), box([0, back - 0.2, 0.25], [W, 0.12, 0.5], "#F4EEE2"));
    for (let i = 0; i < (spec.windows ?? 1); i++) { const x = ((i + 1) / ((spec.windows ?? 1) + 1) - 0.5) * W; prims.push(box([x, back - 0.18, H * 0.55], [2.4, 0.1, 2.0], "#BFE3FF", { win: true, e: "#BFE3FF", es: 0.6 }), box([x, back - 0.22, H * 0.55], [2.6, 0.06, 0.12], "#F4EEE2"), box([x, back - 0.22, H * 0.55], [0.12, 0.06, 2.2], "#F4EEE2")); }
    if (spec.door) prims.push(box([W / 2 - 2.2, back - 0.2, 2.1], [2.0, 0.12, 4.2], "#7A4A2A"), sph([W / 2 - 1.5, back - 0.3, 2.1], 0.12, "#D4AF37"));
    // (2026-11-28) set dressing: a built room is never a bare box (its shots failed as "empty wall"): two framed pictures
    // on the back wall (clear of the window and the door) and a rug under the middle (unless the room lists its own rug)
    if (spec.dress !== false) {
      const canvases = ["#5E8F4A", "#6FA8DC", "#E8A15A", "#B07AA1"], at = (spec.door ? [-0.36, -0.2] : [-0.34, 0.34]).map((f) => f * W);
      at.forEach((x, i) => prims.push(box([x, back - 0.2, H * 0.62], [2.4, 0.12, 1.9], "#6B4A2E", { tag: "decor" }), box([x, back - 0.27, H * 0.62], [2.05, 0.04, 1.55], canvases[(i + String(spec.what ?? "").length) % canvases.length], { tag: "decor" })));
      // a panelled lower wall (two-tone, like most toy-style rooms) with a rail on top
      prims.push(box([0, back - 0.12, 1.1], [W, 0.1, 2.2], shade(spec.wall ?? "#C9B79C", 0.82), { tag: "decor" }), box([0, back - 0.2, 2.22], [W, 0.14, 0.12], "#F4EEE2", { tag: "decor" }));
      if (!(spec.props ?? []).some((p) => p.kind === "rug")) prims.push(box([0, -0.5, 0.02], [W * 0.42, 6.5, 0.04], "#B5654A", { tag: "decor" }));
    }
    const L = LIGHTS[spec.light ?? "warm"] ?? LIGHTS.warm;
    prims.push(light([0, -2, H - 0.8], L.c, L.w), light([0, 3, H - 0.8], L.c, L.w * 0.6));
  } else if (spec.kind === "outdoor") {
    prims.push(box([0, 0, -0.1], [80, 80, 0.2], groundOf(spec), { tag: "ground" }));
    for (const [k, x, y] of [["pine", -11, 9], ["tree", -7, 14], ["pine", 9, 10], ["tree", 13, 15], ["pine", 0, 18], ["bush", -6, 6], ["bush", 7, 6], ["rock", 4, 9]]) prims.push(...placeProp(k, "centre", null, 0, 1).map((p) => ({ ...p, at: [p.at[0] - SLOTS.centre[0] + x, p.at[1] - SLOTS.centre[1] + y, p.at[2]] })));
  }
  for (const pr of spec.props ?? []) prims.push(...placeProp(pr.kind, pr.slot, pr.color, pr.rot ?? 0, pr.scale ?? 1, extra));
  const base = spec.kind === "dress" && basePayload ? basePayload : null;
  const pay = base ? { ...base, id: spec.id, name: spec.what, prims: [...base.prims, ...prims.filter((p) => p.tag?.startsWith("prop_"))] }
    : { id: spec.id, name: spec.what, kind: "side", base: null, states: null, background: {}, big: null, ground: spec.kind === "outdoor" ? { c: groundOf(spec) } : null, indoor: spec.kind === "room", light: null, times: ["day", "dusk", "night"],
      ...(spec.kind === "outdoor" && MOODS[spec.mood] ? { look: { mood: spec.mood, ...(({ words, ...m }) => m)(MOODS[spec.mood]), ...(spec.sky_top ? { top: spec.sky_top } : {}), ...(spec.sky_horizon ? { horizon: spec.sky_horizon } : {}) } } : {}),
      spots: STD_SPOTS, creature_spots: { cr_back: { at: [0, 2.8, 0] } }, cameras: STD_CAMS, prims };
  if (base) { pay.creature_spots = { ...(base.creature_spots ?? {}), cr_back: { at: [0, 2.8, 0] } }; pay.cameras = { ...base.cameras, monster_wide: STD_CAMS.monster_wide, props: STD_CAMS.props }; }
  pay.built = { spec, at: new Date().toISOString() };
  return pay;
}
export const LIB = (root) => path.join(root, "reference", "blocky-worlds", "threejs", "places_built");
export function saveBuilt(root, pay) { const d = LIB(root); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, `${pay.id}.json`); fs.writeFileSync(f, JSON.stringify(pay)); return f; }

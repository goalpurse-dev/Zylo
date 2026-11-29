// PORT: props the v2 recipe library lacks, in its exact format (props.mjs: box / cyl / sph / light prims in local units,
// base at z 0, front -y, "only" states, about 1.5x real size so they read in a medium shot; a kid is 3.04 tall).
// The v2 raining things (key, frog, pillow) were built in Blender's things_v2.py; here they are recipes so the engine
// can rain them. The action props of the 2026-11-26 round: padlock, bell, pie, pancakes, spider, letters (a stack).
const n = (o = {}) => ({ solid: false, ...o });
const box = (at, s, c, o) => ({ t: "box", at, s, c, ...n(o) });
const cyl = (at, r, h, c, o) => ({ t: "cyl", at, r, h, c, ...n(o) });
const sph = (at, r, c, o) => ({ t: "sph", at, r, c, ...n(o) });
const lit = (at, w, c, o) => ({ t: "light", at, w, c, ...n(o) });
export const PROPS_EXTRA = {
  // (owner 2026-11-29: "ride a bike" had no model) a kid's bike in our toy style: two black wheels, a red frame
  bike: { what: "a bicycle", h: 1.9, attach: ["ground"], states: ["plain"], prims: [
    cyl([0, 1.0, 0.7], 0.7, 0.16, "#222222", { ry: 90 }), cyl([0, -1.0, 0.7], 0.7, 0.16, "#222222", { ry: 90 }),
    cyl([0, 1.0, 0.7], 0.22, 0.2, "#C8CCD2", { ry: 90 }), cyl([0, -1.0, 0.7], 0.22, 0.2, "#C8CCD2", { ry: 90 }),
    box([0, 0, 1.3], [0.16, 1.6, 0.16], "#E0302F"), box([0, -0.35, 0.98], [0.16, 1.3, 0.16], "#E0302F", { rx: 30 }),
    box([0, 0.55, 1.25], [0.14, 0.14, 0.9], "#E0302F"), box([0, 0.55, 1.78], [0.42, 0.7, 0.14], "#1B1B1B"),
    box([0, -0.9, 1.45], [0.14, 0.14, 0.9], "#E0302F"), box([0, -0.9, 1.92], [1.0, 0.14, 0.14], "#9AA4B0"),
    box([0, 0.05, 0.62], [0.5, 0.22, 0.08], "#555555") ] },
  // (2026-11-28, c1 "everyone goes to work": the main thing "phone" had no recipe in any shot)
  // (owner 2026-11-29) the mirror really mirrors: the oval frame on its stand, its glass a planar reflector
  mirror: { what: "a tall mirror on a stand that really reflects", h: 3.2, attach: ["ground"], states: ["normal", "glowing", "eyes"], prims: [
    { t: "box", at: [0, 0.2, 0.06], s: [1.4, 0.8, 0.12], c: "#6B4A32", solid: false }, { t: "box", at: [0, 0.06, 1.85], s: [1.5, 0.12, 2.3], c: "#C9A24A" },
    { t: "mirror", at: [0, -0.03, 1.85], w: 1.25, h: 2.05, only: "normal|" },
    { t: "box", at: [0, -0.04, 1.85], s: [1.25, 0.04, 2.05], c: "#C8F0FF", solid: false, e: "#9FE7FF", es: 4, only: "glowing" },
    { t: "box", at: [0, -0.04, 1.85], s: [1.25, 0.04, 2.05], c: "#0B0D14", solid: false, only: "eyes" }, { t: "sph", at: [-0.22, -0.1, 2], r: 0.1, c: "#FFF6B0", solid: false, e: "#FFF06A", es: 9, only: "eyes" }, { t: "sph", at: [0.22, -0.1, 2], r: 0.1, c: "#FFF6B0", solid: false, e: "#FFF06A", es: 9, only: "eyes" }] },
  phone: { what: "a smartphone", h: 0.75, attach: ["hand", "ground", "table"], states: ["plain", "lit"],
    prims: [box([0, 0, 0.375], [0.4, 0.06, 0.75], "#222222", { bev: 0.04, rough: 0.4 }), box([0, -0.032, 0.39], [0.34, 0.01, 0.62], "#2F6FD0", { e: "#7AB8FF", es: 0.6 }), box([0, -0.032, 0.39], [0.34, 0.01, 0.62], "#BFE3FF", { e: "#BFE3FF", es: 2.5, only: "lit" }), sph([0, -0.034, 0.05], 0.03, "#555555")] },
  key: { what: "a big golden key", h: 0.9, attach: ["hand", "ground", "place"], states: ["plain", "glowing"],
    prims: [cyl([0, 0, 0.72], 0.2, 0.07, "#E8B830", { rx: 90, metal: 0.8, rough: 0.3 }), cyl([0, 0, 0.72], 0.1, 0.09, "#6B4A10", { rx: 90 }), box([0, 0, 0.32], [0.07, 0.07, 0.6], "#E8B830", { metal: 0.8, rough: 0.3 }),
      box([0.08, 0, 0.1], [0.16, 0.06, 0.07], "#E8B830", { metal: 0.8 }), box([0.07, 0, 0.22], [0.12, 0.06, 0.06], "#E8B830", { metal: 0.8 }), sph([0, 0, 0.5], 0.55, "#FFE27A", { alpha: 0.25, e: "#FFD54A", es: 3, only: "glowing" })] },
  frog: { what: "a green frog", h: 0.6, attach: ["hand", "ground", "head"], states: ["sit"],
    prims: [sph([0, 0, 0.22], 0.3, "#4CAF50", { sc: [1.1, 1.2, 0.75] }), sph([-0.14, -0.18, 0.42], 0.1, "#4CAF50"), sph([0.14, -0.18, 0.42], 0.1, "#4CAF50"), sph([-0.14, -0.25, 0.44], 0.05, "#111111"), sph([0.14, -0.25, 0.44], 0.05, "#111111"),
      box([0, -0.32, 0.18], [0.3, 0.02, 0.03], "#1B5E20"), sph([-0.3, 0.05, 0.08], 0.12, "#388E3C", { sc: [1, 1.6, 0.5] }), sph([0.3, 0.05, 0.08], 0.12, "#388E3C", { sc: [1, 1.6, 0.5] })] },
  pillow: { what: "a soft white pillow", h: 0.5, attach: ["hand", "ground", "head"], states: ["plain"],
    prims: [box([0, 0, 0.22], [1.2, 0.8, 0.44], "#F4F0E6", { bev: 0.2, rough: 0.9 }), box([0, -0.41, 0.22], [1.0, 0.02, 0.05], "#D8D0C0")] },
  padlock: { what: "a heavy padlock", h: 0.8, attach: ["hand", "ground", "place"], states: ["locked", "open"],
    prims: [box([0, 0, 0.28], [0.56, 0.3, 0.5], "#B0B6BE", { metal: 0.7, rough: 0.35, bev: 0.06 }), cyl([0, -0.16, 0.26], 0.06, 0.04, "#222222", { rx: 90 }),
      cyl([-0.17, 0, 0.66], 0.05, 0.3, "#8A9099", { metal: 0.8, only: "locked" }), cyl([0.17, 0, 0.66], 0.05, 0.3, "#8A9099", { metal: 0.8, only: "locked" }), cyl([0, 0, 0.8], 0.2, 0.08, "#8A9099", { rz: 90, rx: 90, metal: 0.8, only: "locked" }),
      cyl([-0.17, 0, 0.75], 0.05, 0.45, "#8A9099", { metal: 0.8, only: "open" }), cyl([0.05, 0, 0.98], 0.22, 0.08, "#8A9099", { rx: 90, metal: 0.8, only: "open" })] },
  bell: { what: "a brass bell with a handle", h: 1.0, attach: ["hand", "ground", "place"], states: ["still", "ringing"],
    prims: [cyl([0, 0, 0.35], 0.42, 0.55, "#D4A83A", { r2: 0.2, metal: 0.8, rough: 0.3 }), sph([0, 0, 0.64], 0.2, "#D4A83A", { metal: 0.8 }), cyl([0, 0, 0.9], 0.06, 0.4, "#6B4423"), sph([0, 0, 0.08], 0.09, "#8A6A20"),
      ...[-1, 1].map((s) => box([s * 0.62, 0, 0.5], [0.04, 0.04, 0.3], "#FFE27A", { rz: s * 20, e: "#FFE27A", es: 2, only: "ringing" }))] },
  pie: { what: "a round pie with a golden crust", h: 0.45, attach: ["hand", "ground", "place"], states: ["whole", "slice"],
    prims: [cyl([0, 0, 0.1], 0.62, 0.2, "#D9A35B", { r2: 0.55 }), cyl([0, 0, 0.21], 0.56, 0.04, "#E8B86A"), ...[0, 60, 120].map((a) => box([0, 0, 0.24], [1.0, 0.04, 0.02], "#C98A3E", { rz: a })),
      cyl([0, 0, 0.02], 0.7, 0.03, "#FFFFFF"), box([0.4, -0.25, 0.12], [0.3, 0.3, 0.2], "#7A2A3A", { rz: 30, only: "slice" })] },
  pancakes: { what: "a stack of pancakes with syrup on a plate", h: 0.6, attach: ["hand", "ground", "place"], states: ["stack"],
    prims: [cyl([0, 0, 0.02], 0.7, 0.04, "#FFFFFF"), ...[0, 1, 2, 3].map((i) => cyl([0, 0, 0.09 + i * 0.1], 0.5 - i * 0.01, 0.09, "#E0A45A")), cyl([0, 0, 0.47], 0.36, 0.03, "#8A4A12", { e: "#8A4A12", es: 0.2 }), box([0, 0, 0.52], [0.18, 0.12, 0.08], "#FFF2A0")] },
  spider: { what: "a big black spider", h: 0.6, attach: ["ground", "place", "head"], states: ["still"],
    prims: [sph([0, 0, 0.3], 0.28, "#1A1A1A", { sc: [1, 1.3, 0.8] }), sph([0, -0.35, 0.3], 0.17, "#222222"), sph([-0.07, -0.5, 0.34], 0.04, "#FF2020", { e: "#FF2020", es: 2 }), sph([0.07, -0.5, 0.34], 0.04, "#FF2020", { e: "#FF2020", es: 2 }),
      ...[-1, 1].flatMap((s) => [-0.2, -0.05, 0.1, 0.25].map((y, i) => box([s * 0.42, y, 0.28], [0.5, 0.04, 0.04], "#111111", { rz: s * (20 - i * 12), ry: s * -30 })))] },
  letters: { what: "a bundle of letters tied with string", h: 0.6, attach: ["hand", "ground"], states: ["tied"],
    prims: [...[0, 1, 2, 3].map((i) => box([i * 0.03, -i * 0.02, 0.05 + i * 0.07], [0.8, 0.56, 0.06], i % 2 ? "#FAF6EC" : "#F3E6C8", { rz: (i - 1.5) * 6 })), box([0, 0, 0.18], [0.05, 0.6, 0.34], "#A0522D"), box([0, 0, 0.18], [0.84, 0.05, 0.34], "#A0522D")] },
  flashlight_on: { what: "a flashlight shining", h: 0.9, attach: ["hand"], states: ["on"],
    prims: [cyl([0, 0, 0.35], 0.12, 0.7, "#333333", { rx: 90 }), cyl([0, -0.38, 0.35], 0.17, 0.12, "#555555", { rx: 90 }), cyl([0, -0.45, 0.35], 0.15, 0.02, "#FFF6C0", { rx: 90, e: "#FFF6C0", es: 6 }), lit([0, -1.2, 0.35], 320, "#FFF2C0")] },
};

// VEHICLES BUILT TO THEIR REAL SIZE (owner 2026-11-27: "a bus is bigger than a car and a car is bigger than a kid"). The
// parts library has cars and a minibus but no bus (the minibus at a bus's height is half a bus long), so the bus is
// built here from boxes, at the size of things.mjs KINDS.bus. Recipe axes: x = width, y = length (its front is -y,
// faceTo's 0), z = up. Doors on both sides (the kerb side is always one of them).
import { KINDS } from "./things.mjs";

export function busRecipe({ body = "#D9A521", roof = "#C49018", glass = "#26364A", what = "a bus" } = {}) {
  const [W, L, H] = KINDS.bus.size, hw = W / 2, hl = L / 2, prims = [];
  return busPrims({ W, L, H, hw, hl, prims, body, roof, glass, what });
}
// (owner 2026-11-27: "give the bus wheels, a front window, side windows and a door that opens, so it reads as a bus")
function busPrims({ W, L, H, hw, hl, prims, body, roof, glass, what }) {
  const z0 = 1.25, bh = H - z0 - 0.4;   // the body sits above the wheels' middle: the wheels show below it
  prims.push({ t: "box", at: [0, 0, z0 + bh / 2], s: [W, L, bh], c: body });                                  // the body
  prims.push({ t: "box", at: [0, 0, H - 0.2], s: [W - 0.25, L - 0.5, 0.4], c: roof });                          // the roof
  prims.push({ t: "box", at: [0, 0, z0 + 0.25], s: [W + 0.06, L + 0.06, 0.18], c: "#2B2B30" });                 // the black stripe
  for (const sy of [-1, 1]) prims.push({ t: "box", at: [0, sy * (hl + 0.12), 0.95], s: [W - 0.2, 0.3, 0.45], c: "#3A3A40" });   // bumpers
  // the wheels, OUTSIDE the body sides, with hubs
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const y = sy * (hl - 4.4); prims.push({ t: "cyl", at: [sx * (hw + 0.05), y, 1.0], r: 1.0, h: 0.55, ry: 90, c: "#1C1C20" }, { t: "cyl", at: [sx * (hw + 0.34), y, 1.0], r: 0.45, h: 0.06, ry: 90, c: "#B8B8C0" }); }
  // the side windows (dark: nobody inside), and their glow when the door is open (the light inside)
  const n = 6, win = (L - 7.5) / n;
  for (const sx of [-1, 1]) for (let k = 0; k < n; k++) { const y = -hl + 5.6 + k * win + win / 2; prims.push({ t: "box", at: [sx * (hw + 0.02), y, H * 0.68], s: [0.06, win - 0.45, H * 0.24], c: glass, only: "closed" }, { t: "box", at: [sx * (hw + 0.02), y, H * 0.68], s: [0.06, win - 0.45, H * 0.24], c: "#FFE2A8", e: "#FFC870", only: "open" }); }
  // the doors, by the front on both sides: closed = two glass leaves in a dark frame; open = the lit doorway + steps
  for (const sx of [-1, 1]) {
    const y = -hl + 2.9;
    prims.push({ t: "box", at: [sx * (hw + 0.03), y, z0 + 1.7], s: [0.07, 2.4, 3.5], c: "#1E242C" });
    prims.push({ t: "box", at: [sx * (hw + 0.06), y - 0.58, z0 + 1.9], s: [0.04, 1.0, 2.8], c: "#3D5570", only: "closed" }, { t: "box", at: [sx * (hw + 0.06), y + 0.58, z0 + 1.9], s: [0.04, 1.0, 2.8], c: "#3D5570", only: "closed" });
    prims.push({ t: "box", at: [sx * (hw + 0.06), y, z0 + 1.8], s: [0.05, 2.1, 3.2], c: "#FFE6B0", e: "#FFD27A", only: "open" });
    prims.push({ t: "box", at: [sx * (hw + 0.45), y, 0.45], s: [0.8, 2.0, 0.25], c: "#5A5A60", only: "open" });   // the step out
    prims.push({ t: "light", at: [sx * (hw + 1.8), y, 2.6], c: "#FFD9A0", w: 1800, only: "open" });              // light spilling out
  }
  prims.push({ t: "light", at: [0, 0, H * 0.6], c: "#FFE0A8", w: 900, only: "open" });                          // the light inside
  // the front: a big windscreen (a little lit, so it reads at night), the destination sign, a grille, the headlights
  prims.push({ t: "box", at: [0, -hl - 0.03, H * 0.64], s: [W - 0.5, 0.06, H * 0.34], c: "#46637F", e: "#16222E" });
  prims.push({ t: "box", at: [0, -hl - 0.04, H - 0.75], s: [W - 1.2, 0.06, 0.55], c: "#FFB347", e: "#7A4A10" });
  prims.push({ t: "box", at: [0, -hl - 0.04, 2.1], s: [W - 2.2, 0.06, 0.9], c: "#2A2A30" });
  for (const sx of [-1, 1]) prims.push({ t: "sph", at: [sx * (hw - 0.65), -hl - 0.08, 2.0], r: 0.42, c: "#FFF4C0", e: "#FFE9A0" }, { t: "box", at: [sx * (hw - 0.55), hl + 0.05, 2.1], s: [0.55, 0.06, 0.35], c: "#C0392B", e: "#5A0E08" });
  prims.push({ t: "box", at: [0, hl + 0.03, H * 0.66], s: [W - 1.0, 0.06, H * 0.22], c: glass });            // the rear window
  prims.push({ t: "light", at: [0, -hl - 3, 1.8], c: "#FFF1C8", w: 1600 });                                      // the headlights' glow ahead
  return { what, h: H, attach: ["ground"], states: ["closed", "open"], prims, fromKind: "bus" };
}

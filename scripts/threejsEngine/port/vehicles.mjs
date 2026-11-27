// VEHICLES BUILT TO THEIR REAL SIZE (owner 2026-11-27: "a bus is bigger than a car and a car is bigger than a kid"). The
// parts library has cars and a minibus but no bus (the minibus at a bus's height is half a bus long), so the bus is
// built here from boxes, at the size of things.mjs KINDS.bus. Recipe axes: x = width, y = length (its front is -y,
// faceTo's 0), z = up. Doors on both sides (the kerb side is always one of them).
import { KINDS } from "./things.mjs";

export function busRecipe({ body = "#D9A521", roof = "#C49018", glass = "#1B2230", what = "a bus" } = {}) {
  const [W, L, H] = KINDS.bus.size, hw = W / 2, hl = L / 2, prims = [];
  prims.push({ t: "box", at: [0, 0, 0.55 + (H - 1.3) / 2], s: [W, L, H - 1.3], c: body });               // the body (above the wheels' middle)
  prims.push({ t: "box", at: [0, 0, H - 0.35], s: [W - 0.2, L - 0.4, 0.5], c: roof });                    // the roof
  prims.push({ t: "box", at: [0, 0, 0.75], s: [W - 0.3, L - 1.0, 0.5], c: "#2A2A2E" });                    // the skirt between the wheels
  const n = 6, win = (L - 6.5) / n;
  for (const sx of [-1, 1]) for (let k = 0; k < n; k++) prims.push({ t: "box", at: [sx * (hw + 0.02), -hl + 4.6 + k * win + win / 2, H * 0.66], s: [0.06, win - 0.5, H * 0.26], c: glass });   // dark windows
  for (const sx of [-1, 1]) prims.push({ t: "box", at: [sx * (hw + 0.03), -hl + 2.4, H * 0.5], s: [0.07, 2.2, H * 0.62], c: "#20262F" });   // the doors, by the front
  prims.push({ t: "box", at: [0, -hl - 0.02, H * 0.62], s: [W - 0.6, 0.06, H * 0.32], c: glass });     // the windscreen
  prims.push({ t: "box", at: [0, hl + 0.02, H * 0.66], s: [W - 1.2, 0.06, H * 0.22], c: glass });      // the rear window
  prims.push({ t: "box", at: [0, -hl - 0.03, H - 0.75], s: [W - 1.4, 0.06, 0.55], c: "#FFB347" });    // the destination sign
  for (const sx of [-1, 1]) prims.push({ t: "sph", at: [sx * (hw - 0.6), -hl - 0.05, 1.5], r: 0.36, c: "#FFF4C0" }, { t: "box", at: [sx * (hw - 0.5), hl + 0.04, 1.6], s: [0.5, 0.06, 0.3], c: "#C0392B" });
  prims.push({ t: "light", at: [0, -hl - 2.5, 1.6], c: "#FFF1C8", w: 1600 });                          // the headlights' glow ahead
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) prims.push({ t: "cyl", at: [sx * (hw - 0.45), sy * (hl - 4.2), 0.95], r: 0.95, h: 0.7, ry: 90, c: "#1E1E22" });   // the wheels
  return { what, h: H, attach: ["ground"], states: ["plain"], prims, fromKind: "bus" };
}

// THE BACKGROUND CAST: 12 kids + 8 adults generated from our main-cast bodies (kids: me / sister; adults: mom / dad /
// grandpa) with seeded clothes, hair, skin, height and accessories (page/cast.js Actor variant). Same seed = same people.
// Groups: the planner asks for { kind: kids | adults | parents | mixed, n } and the compiler places them around a spot.

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TOPS = [["#3FA34D", "#2E7A39"], ["#2F6FD0", "#2152A0"], ["#8E44AD", "#6C3483"], ["#F1C40F", "#C9A20B"], ["#E74C3C", "#B03A2E"], ["#1ABC9C", "#148F77"], ["#F39C12", "#C27C0E"], ["#EC87C0", "#C9679E"], ["#5D6D7E", "#434F5B"], ["#FFFFFF", "#D6D6D6"], ["#34495E", "#22303D"], ["#A0522D", "#7A3E22"]];
const LEGS = [["#2D4A7A", "#21385E"], ["#3B3B3B", "#262626"], ["#6B4F2A", "#4E3A1F"], ["#4A6B3A", "#36502A"], ["#7A2D3A", "#5C222C"], ["#C2B280", "#9E916A"]];
const HAIR = [["#1E1410", "#4A3426"], ["#4A2C1C", "#9A6440"], ["#7A3B22", "#C27A50"], ["#D9B25A", "#F2DA96"], ["#B5541F", "#E08A4E"], ["#9E9E9E", "#D8D8D8"], ["#2B1B12", "#5E4030"]];
const SKIN = [["#F3C9A1", "#E2AC84"], ["#E9B48C", "#D4966C"], ["#C98B5E", "#B07448"], ["#A56A43", "#8C5634"], ["#7A4A2C", "#633A22"], ["#FAD9BE", "#EDC0A0"]];
const SHOES = ["#F4F2EC", "#2B2B2B", "#8A4A2A", "#C0392B", "#2F6FD0"];
const ACC_KID = ["cap", "beanie", "headband", "bow", "glasses", "backpack", null, null];
const ACC_ADULT = ["glasses", "cap", "tophat", "beanie", null, null, null];
const ACC_COL = ["#C0392B", "#2F6FD0", "#27AE60", "#F1C40F", "#2B2B2B", "#8E44AD", "#FFFFFF"];

function person(id, base, r, kid) {
  const [top, top_dark] = TOPS[Math.floor(r() * TOPS.length)], [legs, legs_dark] = LEGS[Math.floor(r() * LEGS.length)];
  const [hair, hair_light] = HAIR[Math.floor(r() * (kid ? HAIR.length - 2 : HAIR.length))], [skin, skin_dark] = SKIN[Math.floor(r() * SKIN.length)];
  const acc = [], A = kid ? ACC_KID : ACC_ADULT;
  const a1 = A[Math.floor(r() * A.length)];
  if (a1) acc.push({ kind: a1, c: a1 === "glasses" ? "#222222" : ACC_COL[Math.floor(r() * ACC_COL.length)] });
  if (kid && r() < 0.3 && a1 !== "backpack") acc.push({ kind: "backpack", c: ACC_COL[Math.floor(r() * ACC_COL.length)] });
  const scale = +(kid ? 0.9 + r() * 0.22 : 0.92 + r() * 0.16).toFixed(3);
  return { id, asset: base, kid, desc: `${kid ? "a kid" : "an adult"} in ${top} with ${acc.map((x) => x.kind).join(" + ") || "nothing extra"}`,
    variant: { scale, colors: { top, top_dark, legs, legs_dark, hair, hair_light, skin, skin_dark, shoe: SHOES[Math.floor(r() * SHOES.length)], trim: "#FFF4E2" }, acc } };
}
export const BACKGROUND = (() => {
  const out = {};
  for (let i = 1; i <= 12; i++) out[`kid${i}`] = person(`kid${i}`, i % 2 ? "me" : "sister", rng(1000 + i), true);
  const AB = ["mom", "dad", "grandpa"];
  for (let i = 1; i <= 8; i++) out[`adult${i}`] = person(`adult${i}`, AB[i % 3], rng(2000 + i), false);
  return out;
})();
export const KIDS = Object.keys(BACKGROUND).filter((k) => BACKGROUND[k].kid), ADULTS = Object.keys(BACKGROUND).filter((k) => !BACKGROUND[k].kid);

/** a group's people (seeded per row so the same row always gets the same people; different rows mix them) */
export function groupPeople(kind, n, seed = 0) {
  const pool = kind === "kids" ? KIDS : kind === "adults" || kind === "parents" ? ADULTS : [...KIDS, ...ADULTS];
  const r = rng(77 + seed), list = [...pool];
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list.slice(0, Math.max(1, Math.min(n, 8)));
}
/** places for n people around a centre, between it and the camera's sides (an arc facing the camera), 1.7 apart */
export function groupSpots(centre, camLoc, n, { aroundMain = false } = {}) {
  const d = [camLoc[0] - centre[0], camLoc[1] - centre[1]], L = Math.hypot(...d) || 1, f = [d[0] / L, d[1] / L], s = [-f[1], f[0]];
  // beside the main person (never behind them: walls) when there is one, else an arc around the spot; 1.8 apart
  const ks = aroundMain ? Array.from({ length: n }, (_, i) => (i % 2 ? 1 : -1) * (Math.floor(i / 2) + 1)) : Array.from({ length: n }, (_, i) => i - (n - 1) / 2);
  return ks.map((k) => { const back = 0.3 + Math.abs(k) * 0.35; return [centre[0] + s[0] * k * 1.8 - f[0] * back, centre[1] + s[1] * k * 1.8 - f[1] * back, centre[2] ?? 0]; });
}

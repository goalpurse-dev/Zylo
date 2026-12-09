// REDDIT STORY CARD ART (owner 2026-12-09): our own drawings, no logos.
//   20 cartoon avatars (12 people + 8 creatures) on colourful backgrounds, 10 glossy award icons, the round community
//   icon for the "Classic post" card. Drawn as SVG here, rasterised to PNG in headless Chrome (free):
//     public/clipping/card/avatars/a01..a20.svg + .png (256 px)   public/clipping/card/awards/<id>.svg + .png (128 px)
//     public/clipping/card/community.svg + .png (192 px)
//   node scripts/clipping/cardArt.mjs          (then git add -f the PNGs; the worker image copies public/clipping/card)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = join(root, "public/clipping/card");

// ---------------------------------------------------------------- shared bits
let uid = 0;
const id = (p) => `${p}${++uid}`;
const lin = (a, b, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => { const i = id("l"); return { i, def: `<linearGradient id="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>` }; };
const rad = (a, b, cx = 0.35, cy = 0.3, r = 0.8) => { const i = id("r"); return { i, def: `<radialGradient id="${i}" cx="${cx}" cy="${cy}" r="${r}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>` }; };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))))); return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`; };

// ---------------------------------------------------------------- avatars
const SKINS = ["#f6d0b1", "#eab38f", "#c98d5e", "#a86b45", "#7b4a2c", "#f1c7a0"];
function background(bg, pattern) {
  const g = rad(shade(bg[0], 0.25), bg[1], 0.3, 0.25, 0.95);
  let pat = "";
  if (pattern === "dots") for (let y = 14; y < 256; y += 26) for (let x = (y / 26) % 2 ? 26 : 13; x < 256; x += 26) pat += `<circle cx="${x}" cy="${y}" r="3.2" fill="#fff" opacity=".16"/>`;
  if (pattern === "rays") for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, b = a + Math.PI / 16; pat += `<path d="M128 128 L${128 + 260 * Math.cos(a)} ${128 + 260 * Math.sin(a)} L${128 + 260 * Math.cos(b)} ${128 + 260 * Math.sin(b)}Z" fill="#fff" opacity=".07"/>`; }
  if (pattern === "stars") for (let k = 0; k < 14; k++) { const x = (k * 73) % 240 + 8, y = (k * 151) % 240 + 8; pat += `<path d="M${x} ${y - 6}l1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8z" fill="#fff" opacity=".35"/>`; }
  if (pattern === "waves") for (let y = 20; y < 256; y += 34) pat += `<path d="M-10 ${y} q 22 -12 44 0 t 44 0 t 44 0 t 44 0 t 44 0 t 44 0 t 44 0" stroke="#fff" stroke-width="5" fill="none" opacity=".12"/>`;
  return { defs: g.def, svg: `<rect width="256" height="256" fill="url(#${g.i})"/>${pat}<circle cx="128" cy="128" r="150" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="60"/>` };
}
function eyes({ x1 = 104, x2 = 152, y = 122, iris = "#3b2a20", look = 2, lash = false, closed = false }) {
  if (closed) return `<path d="M${x1 - 11} ${y + 2} q11 9 22 0 M${x2 - 11} ${y + 2} q11 9 22 0" stroke="#2a1c16" stroke-width="4.5" stroke-linecap="round" fill="none"/>`;
  const one = (x) => `<ellipse cx="${x}" cy="${y}" rx="11.5" ry="13" fill="#fff"/><circle cx="${x + look}" cy="${y + 1.5}" r="7.6" fill="${iris}"/><circle cx="${x + look}" cy="${y + 1.5}" r="3.8" fill="#120c0a"/><circle cx="${x + look + 2.8}" cy="${y - 2.2}" r="2.6" fill="#fff"/><circle cx="${x + look - 2.6}" cy="${y + 4}" r="1.2" fill="#fff" opacity=".8"/>${lash ? `<path d="M${x - 12} ${y - 6} q12 -12 24 0" stroke="#1d1410" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M${x + 10} ${y - 9} l5 -5" stroke="#1d1410" stroke-width="2.6" stroke-linecap="round"/>` : ""}`;
  return one(x1) + one(x2);
}
const brows = (c, y = 102, tilt = 0) => `<path d="M92 ${y + tilt} q12 -7 24 -2 M140 ${y - 2} q12 -5 24 ${2 + tilt}" stroke="${c}" stroke-width="5.5" stroke-linecap="round" fill="none"/>`;
const MOUTHS = {
  grin: `<path d="M108 150 q20 22 40 0 q-20 6 -40 0z" fill="#7a2230"/><path d="M111 151 q17 5 34 0 l-2 5 q-15 4 -30 0z" fill="#fff"/><path d="M118 162 q10 5 20 0 q-10 -6 -20 0z" fill="#e0607a"/>`,
  smile: `<path d="M110 152 q18 16 36 0" stroke="#5a1f22" stroke-width="5" stroke-linecap="round" fill="none"/>`,
  open: `<ellipse cx="128" cy="156" rx="12" ry="10" fill="#6e1e2c"/><path d="M118 160 q10 6 20 0 q-10 -5 -20 0z" fill="#e0607a"/><path d="M118 149 h20 v3 h-20z" fill="#fff"/>`,
  smirk: `<path d="M112 154 q16 8 32 -4" stroke="#5a1f22" stroke-width="5" stroke-linecap="round" fill="none"/>`,
  tongue: `<path d="M110 150 q18 18 36 0z" fill="#7a2230"/><path d="M122 156 q6 14 12 0z" fill="#ef6f86"/>`,
};
function person(p) {
  uid = 0;
  const skin = p.skin, bg = background(p.bg, p.pattern);
  const sk = lin(shade(skin, 0.12), shade(skin, -0.12), 0.2, 0, 0.8, 1), shirt = lin(shade(p.shirt, 0.15), shade(p.shirt, -0.25)), hair = lin(shade(p.hair, 0.2), shade(p.hair, -0.25), 0, 0, 0.6, 1);
  const defs = [bg.defs, sk.def, shirt.def, hair.def];
  const H = `url(#${hair.i})`, hairDark = shade(p.hair, -0.35);
  const back = { long: `<path d="M64 112 C58 40 198 40 192 112 L200 226 Q128 246 56 226Z" fill="${H}"/>`, braids: `<path d="M66 112 C60 44 196 44 190 112 L190 150 L66 150Z" fill="${H}"/>${[0, 1, 2, 3, 4].map((k) => `<ellipse cx="76" cy="${158 + k * 17}" rx="11" ry="10" fill="${H}" stroke="${hairDark}" stroke-width="2"/><ellipse cx="180" cy="${158 + k * 17}" rx="11" ry="10" fill="${H}" stroke="${hairDark}" stroke-width="2"/>`).join("")}`, afro: `<circle cx="128" cy="98" r="82" fill="${H}"/>${Array.from({ length: 22 }, (_, k) => { const a = (k / 22) * Math.PI * 2; return `<circle cx="${128 + 78 * Math.cos(a)}" cy="${98 + 74 * Math.sin(a)}" r="16" fill="${H}"/>`; }).join("")}`, pigtails: `<circle cx="58" cy="112" r="26" fill="${H}"/><circle cx="198" cy="112" r="26" fill="${H}"/><rect x="62" y="104" width="16" height="10" rx="4" fill="${p.accent ?? "#ff4f9a"}"/><rect x="178" y="104" width="16" height="10" rx="4" fill="${p.accent ?? "#ff4f9a"}"/>`, bun: `<circle cx="128" cy="42" r="26" fill="${H}"/>` }[p.style] ?? "";
  const front = {
    short: `<path d="M68 116 C62 52 194 48 190 114 C180 92 160 80 134 82 C112 84 90 92 68 116Z" fill="${H}"/><path d="M96 70 q20 -10 44 -4" stroke="#fff" stroke-opacity=".28" stroke-width="6" stroke-linecap="round" fill="none"/>`,
    curly: `${Array.from({ length: 13 }, (_, k) => { const a = Math.PI + (k / 12) * Math.PI; return `<circle cx="${128 + 62 * Math.cos(a)}" cy="${108 + 58 * Math.sin(a)}" r="${17 + (k % 3) * 2}" fill="${H}"/>`; }).join("")}<circle cx="128" cy="62" r="30" fill="${H}"/><circle cx="108" cy="58" r="6" fill="#fff" opacity=".25"/>`,
    long: `<path d="M70 118 C66 56 190 52 188 118 C172 96 150 72 120 76 C104 90 88 102 70 118Z" fill="${H}"/><path d="M104 70 q24 -8 50 2" stroke="#fff" stroke-opacity=".25" stroke-width="6" stroke-linecap="round" fill="none"/>`,
    bangs: `<path d="M68 120 C60 48 196 48 188 120 L186 100 Q128 112 70 100Z" fill="${H}"/><path d="M84 92 v14 M104 94 v14 M124 95 v14 M144 95 v14 M164 94 v13" stroke="${hairDark}" stroke-opacity=".5" stroke-width="3"/>`,
    spiky: `<path d="M68 116 L62 70 L86 82 L88 40 L110 66 L126 28 L140 64 L164 36 L166 76 L194 66 L188 116 C170 96 150 88 128 88 C106 88 86 96 68 116Z" fill="${H}"/>`,
    bun: `<path d="M68 116 C62 54 194 50 190 114 C176 90 156 80 128 80 C100 80 82 92 68 116Z" fill="${H}"/><path d="M106 34 q20 -10 40 2" stroke="#fff" stroke-opacity=".3" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    afro: ``,
    pigtails: `<path d="M68 118 C62 50 194 50 188 118 C174 94 154 82 128 82 C102 82 84 94 68 118Z" fill="${H}"/><path d="M128 66 v22" stroke="${hairDark}" stroke-width="3"/>`,
    buzz: `<path d="M70 108 C70 56 186 56 186 108 C170 86 150 78 128 78 C106 78 86 86 70 108Z" fill="${H}" opacity=".9"/>`,
    braids: `<path d="M68 118 C62 50 194 50 188 118 C174 94 154 82 128 82 C102 82 84 94 68 118Z" fill="${H}"/>${[96, 112, 128, 144, 160].map((x) => `<path d="M${x} 58 q-4 14 0 28" stroke="${hairDark}" stroke-opacity=".5" stroke-width="3" fill="none"/>`).join("")}`,
  }[p.style] ?? "";
  const hat = {
    beanie: `<path d="M64 108 C60 36 196 36 192 108Z" fill="${p.accent ?? "#e2453c"}"/><rect x="58" y="92" width="140" height="24" rx="12" fill="${shade(p.accent ?? "#e2453c", -0.2)}"/>${[70, 86, 102, 118, 134, 150, 166, 182].map((x) => `<path d="M${x} 94 v20" stroke="#000" stroke-opacity=".15" stroke-width="3"/>`).join("")}<circle cx="128" cy="34" r="14" fill="#fff"/><path d="M88 60 q30 -18 70 -6" stroke="#fff" stroke-opacity=".25" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    cap: `<path d="M66 104 C64 48 192 48 190 104Z" fill="${p.accent ?? "#e2453c"}"/><path d="M66 104 q62 -16 124 0" stroke="${shade(p.accent ?? "#e2453c", -0.3)}" stroke-width="5" fill="none"/><path d="M180 96 q34 -2 40 14 q-24 4 -42 -2z" fill="${shade(p.accent ?? "#e2453c", -0.25)}"/><circle cx="128" cy="52" r="5" fill="${shade(p.accent ?? "#e2453c", -0.3)}"/><text x="128" y="88" font-family="Arial Black, Arial" font-weight="900" font-size="22" fill="#fff" text-anchor="middle">Z</text>`,
  }[p.hat] ?? "";
  const acc = (p.acc ?? []).map((a) => ({
    glasses: `<g fill="none" stroke="#1d1d24" stroke-width="5"><rect x="86" y="108" width="38" height="30" rx="10" fill="#fff" fill-opacity=".18"/><rect x="132" y="108" width="38" height="30" rx="10" fill="#fff" fill-opacity=".18"/><path d="M124 120 h8 M86 118 l-14 -4 M170 118 l14 -4"/></g><path d="M92 114 l10 -4" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>`,
    headphones: `<path d="M66 128 C58 40 198 40 190 128" stroke="#2b2f3a" stroke-width="10" fill="none"/><rect x="52" y="112" width="26" height="42" rx="12" fill="${p.accent ?? "#e2453c"}"/><rect x="178" y="112" width="26" height="42" rx="12" fill="${p.accent ?? "#e2453c"}"/><rect x="56" y="118" width="8" height="28" rx="4" fill="#fff" opacity=".35"/>`,
    freckles: [[98, 140], [104, 145], [92, 146], [154, 140], [160, 145], [150, 146]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="${shade(skin, -0.35)}" opacity=".8"/>`).join(""),
    earrings: `<circle cx="70" cy="148" r="6" fill="#ffd23f" stroke="#c99a12" stroke-width="2"/><circle cx="186" cy="148" r="6" fill="#ffd23f" stroke="#c99a12" stroke-width="2"/>`,
    beard: `<path d="M76 132 C80 196 176 196 180 132 C170 160 150 172 128 172 C106 172 86 160 76 132Z" fill="${H}"/><path d="M110 150 q18 10 36 0" stroke="#5a1f22" stroke-width="5" stroke-linecap="round" fill="none"/>`,
    star: `<path d="M168 72 l5 11 12 1.5 -9 8 2.5 12 -10.5 -6 -10.5 6 2.5 -12 -9 -8 12 -1.5z" fill="#ffd23f" stroke="#e0a800" stroke-width="2"/>`,
    blush: `<ellipse cx="92" cy="146" rx="10" ry="6" fill="#ff6b8a" opacity=".35"/><ellipse cx="164" cy="146" rx="10" ry="6" fill="#ff6b8a" opacity=".35"/>`,
  }[a] ?? "")).join("");
  const body = `<path d="M40 262 C44 200 84 182 128 182 C172 182 212 200 216 262Z" fill="url(#${shirt.i})"/><path d="M104 184 q24 26 48 0" fill="${shade(p.shirt, -0.3)}"/><rect x="114" y="158" width="28" height="30" rx="10" fill="${shade(skin, -0.12)}"/>${p.hood ? `<path d="M60 230 C64 196 92 182 100 186 L112 226Z M196 230 C192 196 164 182 156 186 L144 226Z" fill="${shade(p.shirt, -0.15)}"/>` : ""}`;
  const face = `<ellipse cx="68" cy="128" rx="11" ry="15" fill="${shade(skin, -0.08)}"/><ellipse cx="188" cy="128" rx="11" ry="15" fill="${shade(skin, -0.08)}"/><ellipse cx="128" cy="120" rx="60" ry="64" fill="url(#${sk.i})"/><ellipse cx="108" cy="92" rx="22" ry="12" fill="#fff" opacity=".18"/>${eyes({ iris: p.iris, lash: p.lash, look: p.look ?? 2, closed: p.closed })}${brows(shade(p.hair, -0.2), 100, p.tilt ?? 0)}<path d="M124 128 q6 10 -2 14" stroke="${shade(skin, -0.3)}" stroke-width="3.5" stroke-linecap="round" fill="none"/>${MOUTHS[p.mouth ?? "smile"]}`;
  return svg256(defs.join(""), `${bg.svg}${back}${body}${face}${front}${acc}${hat}`);
}
const svg256 = (defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><defs>${defs}</defs>${body}</svg>`;

// creatures: their own heads, same backgrounds
function creature(kind, bgc, pattern) {
  uid = 0;
  const bg = background(bgc, pattern);
  const E = (x, y, r = 12, iris = "#1d1410") => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + 2}" cy="${y + 1}" r="${r * 0.6}" fill="${iris}"/><circle cx="${x + 4}" cy="${y - 3}" r="${r * 0.25}" fill="#fff"/>`;
  const g = (a, b) => lin(a, b, 0.2, 0, 0.8, 1);
  let defs = bg.defs, art = "";
  if (kind === "fox") { const f = g("#ff9a4a", "#e2601c"); defs += f.def; art = `<path d="M60 70 L84 128 L104 96Z M196 70 L172 128 L152 96Z" fill="url(#${f.i})"/><path d="M68 84 L86 120 L96 100Z M188 84 L170 120 L160 100Z" fill="#3b2218"/><path d="M128 210 C70 210 56 160 64 120 C72 86 100 78 128 78 C156 78 184 86 192 120 C200 160 186 210 128 210Z" fill="url(#${f.i})"/><path d="M128 210 C96 210 84 180 92 150 C104 166 116 170 128 170 C140 170 152 166 164 150 C172 180 160 210 128 210Z" fill="#fff6ec"/>${E(104, 132)}${E(152, 132)}<ellipse cx="128" cy="170" rx="11" ry="8" fill="#2a1810"/><path d="M118 186 q10 8 20 0" stroke="#2a1810" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M44 262 C50 222 90 210 128 210 C166 210 206 222 212 262Z" fill="#2bb0c9"/>`; }
  if (kind === "panda") art = `<circle cx="74" cy="72" r="26" fill="#1d1d24"/><circle cx="182" cy="72" r="26" fill="#1d1d24"/><ellipse cx="128" cy="128" rx="74" ry="70" fill="#fff"/><ellipse cx="128" cy="128" rx="74" ry="70" fill="none" stroke="#d8dbe6" stroke-width="4"/><ellipse cx="98" cy="124" rx="20" ry="26" transform="rotate(-25 98 124)" fill="#1d1d24"/><ellipse cx="158" cy="124" rx="20" ry="26" transform="rotate(25 158 124)" fill="#1d1d24"/>${E(100, 124, 9)}${E(156, 124, 9)}<ellipse cx="128" cy="156" rx="12" ry="8" fill="#1d1d24"/><path d="M116 172 q12 10 24 0" stroke="#1d1d24" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="92" cy="160" rx="10" ry="6" fill="#ff8fb1" opacity=".5"/><ellipse cx="164" cy="160" rx="10" ry="6" fill="#ff8fb1" opacity=".5"/><path d="M44 262 C50 216 90 198 128 198 C166 198 206 216 212 262Z" fill="#3cc47c"/>`;
  if (kind === "frog") { const f = g("#7fe06a", "#2e9e4a"); defs += f.def; art = `<circle cx="88" cy="84" r="30" fill="url(#${f.i})"/><circle cx="168" cy="84" r="30" fill="url(#${f.i})"/><ellipse cx="128" cy="140" rx="84" ry="62" fill="url(#${f.i})"/>${E(88, 82, 17)}${E(168, 82, 17)}<path d="M76 150 q52 44 104 0" stroke="#1f5e2a" stroke-width="6" fill="#c93b54" stroke-linecap="round"/><ellipse cx="128" cy="166" rx="22" ry="8" fill="#ff8fa3"/><circle cx="76" cy="140" r="9" fill="#ff8fb1" opacity=".45"/><circle cx="180" cy="140" r="9" fill="#ff8fb1" opacity=".45"/><path d="M44 262 C50 222 90 204 128 204 C166 204 206 222 212 262Z" fill="#ffd23f"/>`; }
  if (kind === "robot") { const m = g("#dfe6f2", "#8f9bb3"); defs += m.def; art = `<path d="M128 30 v26" stroke="#8f9bb3" stroke-width="6"/><circle cx="128" cy="28" r="10" fill="#ff4d5e"/><circle cx="125" cy="25" r="3" fill="#fff"/><rect x="58" y="56" width="140" height="130" rx="34" fill="url(#${m.i})" stroke="#6a7590" stroke-width="4"/><rect x="74" y="86" width="108" height="56" rx="20" fill="#1b2340"/><circle cx="104" cy="114" r="13" fill="#5cf2ff"/><circle cx="152" cy="114" r="13" fill="#5cf2ff"/><circle cx="108" cy="110" r="4" fill="#fff"/><circle cx="156" cy="110" r="4" fill="#fff"/><rect x="100" y="156" width="56" height="12" rx="6" fill="#6a7590"/>${[108, 120, 132, 144].map((x) => `<rect x="${x}" y="158" width="6" height="8" fill="#5cf2ff"/>`).join("")}<rect x="44" y="104" width="16" height="36" rx="6" fill="#ff8a3d"/><rect x="196" y="104" width="16" height="36" rx="6" fill="#ff8a3d"/><path d="M76 66 q40 -10 80 0" stroke="#fff" stroke-opacity=".6" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M44 262 C50 226 90 204 128 204 C166 204 206 226 212 262Z" fill="#6a5cff"/>`; }
  if (kind === "alien") { const a = g("#b6f28a", "#4cb848"); defs += a.def; art = `<path d="M96 52 q-20 -24 -10 -34 M160 52 q20 -24 10 -34" stroke="#4cb848" stroke-width="6" fill="none"/><circle cx="86" cy="18" r="9" fill="#ff5f7e"/><circle cx="170" cy="18" r="9" fill="#ff5f7e"/><path d="M128 202 C70 202 50 140 60 100 C70 62 100 48 128 48 C156 48 186 62 196 100 C206 140 186 202 128 202Z" fill="url(#${a.i})"/><ellipse cx="100" cy="120" rx="22" ry="30" transform="rotate(20 100 120)" fill="#141a2e"/><ellipse cx="156" cy="120" rx="22" ry="30" transform="rotate(-20 156 120)" fill="#141a2e"/><ellipse cx="94" cy="108" rx="7" ry="10" fill="#fff" opacity=".85"/><ellipse cx="150" cy="108" rx="7" ry="10" fill="#fff" opacity=".85"/><path d="M114 168 q14 10 28 0" stroke="#1f5e2a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M44 262 C50 226 90 206 128 206 C166 206 206 226 212 262Z" fill="#9b5de5"/>`; }
  if (kind === "cat") { const c = g("#9aa3b8", "#5d6680"); defs += c.def; art = `<path d="M62 60 L80 120 L112 86Z M194 60 L176 120 L144 86Z" fill="url(#${c.i})"/><path d="M70 74 L84 110 L102 90Z M186 74 L172 110 L154 90Z" fill="#ff9db6"/><ellipse cx="128" cy="136" rx="72" ry="66" fill="url(#${c.i})"/><path d="M100 80 l6 18 M128 76 v20 M156 80 l-6 18" stroke="#46506a" stroke-width="5" stroke-linecap="round"/>${E(102, 132, 13, "#2bb05a")}${E(154, 132, 13, "#2bb05a")}<path d="M120 160 l8 7 8 -7z" fill="#ff7fa0"/><path d="M128 167 q-8 10 -16 4 M128 167 q8 10 16 4" stroke="#2a2d38" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M84 164 h-30 M84 172 l-28 8 M172 164 h30 M172 172 l28 8" stroke="#fff" stroke-width="2.5" opacity=".8"/><path d="M44 262 C50 222 90 204 128 204 C166 204 206 222 212 262Z" fill="#ff8a3d"/>`; }
  if (kind === "pup") { const d = g("#f2c48a", "#c98d4a"); defs += d.def; art = `<ellipse cx="66" cy="120" rx="26" ry="50" transform="rotate(18 66 120)" fill="#7a4a24"/><ellipse cx="190" cy="120" rx="26" ry="50" transform="rotate(-18 190 120)" fill="#7a4a24"/><ellipse cx="128" cy="128" rx="66" ry="70" fill="url(#${d.i})"/><ellipse cx="150" cy="104" rx="24" ry="20" fill="#fff4e2"/>${E(104, 122)}${E(152, 118)}<ellipse cx="128" cy="152" rx="30" ry="22" fill="#fff4e2"/><ellipse cx="128" cy="146" rx="13" ry="9" fill="#2a1810"/><path d="M118 166 q10 8 20 0" stroke="#2a1810" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M124 168 q4 14 10 0z" fill="#ef6f86"/><path d="M44 262 C50 222 90 204 128 204 C166 204 206 222 212 262Z" fill="#e2453c"/><circle cx="128" cy="210" r="9" fill="#ffd23f"/>`; }
  if (kind === "owl") { const o = g("#b07a4a", "#6e4424"); defs += o.def; art = `<path d="M66 64 L92 96 L72 104Z M190 64 L164 96 L184 104Z" fill="#6e4424"/><ellipse cx="128" cy="138" rx="74" ry="76" fill="url(#${o.i})"/><circle cx="100" cy="124" r="28" fill="#fff4e2"/><circle cx="156" cy="124" r="28" fill="#fff4e2"/>${E(100, 124, 16, "#d98a12")}${E(156, 124, 16, "#d98a12")}<path d="M118 146 l10 16 10 -16z" fill="#ffb020"/>${[0, 1, 2].map((k) => `<path d="M${102 + k * 18} 182 q8 8 16 0" stroke="#e8c79a" stroke-width="3" fill="none"/>`).join("")}<path d="M44 262 C50 226 90 210 128 210 C166 210 206 226 212 262Z" fill="#2e7dd1"/>`; }
  return svg256(defs, bg.svg + art);
}

const PEOPLE = [
  { skin: SKINS[0], hair: "#e0702a", style: "curly", shirt: "#3cc47c", bg: ["#ffd23f", "#ff8a3d"], pattern: "dots", acc: ["freckles", "blush"], mouth: "grin", iris: "#2f7a3a" },
  { skin: SKINS[1], hair: "#5a3a22", style: "short", shirt: "#2e7dd1", bg: ["#7fd3c4", "#2bb0c9"], pattern: "waves", acc: ["glasses"], mouth: "smile", iris: "#3b2a20" },
  { skin: SKINS[2], hair: "#1d1410", style: "long", shirt: "#ff5f7e", bg: ["#f4a6c8", "#9b5de5"], pattern: "stars", acc: ["earrings", "blush"], mouth: "open", lash: true, iris: "#4a2a14" },
  { skin: SKINS[5], hair: "#f2c94c", style: "spiky", shirt: "#6a5cff", bg: ["#9b8cf2", "#3a3a9e"], pattern: "rays", acc: ["headphones"], accent: "#ff4d5e", mouth: "grin", iris: "#2a5fa8" },
  { skin: SKINS[3], hair: "#2a1a14", style: "bun", shirt: "#ffd23f", bg: ["#c9e86b", "#3cc47c"], pattern: "dots", acc: ["earrings"], mouth: "smile", lash: true, iris: "#3b2a20" },
  { skin: SKINS[1], hair: "#3b2a20", style: "short", hat: "beanie", accent: "#e2453c", shirt: "#2bb0c9", bg: ["#6fb7ff", "#2e5bd1"], pattern: "waves", mouth: "smirk", iris: "#3b2a20" },
  { skin: SKINS[0], hair: "#8f5cff", style: "long", shirt: "#1d1d24", bg: ["#3a3a9e", "#1b1446"], pattern: "stars", acc: ["star", "blush"], mouth: "smile", lash: true, iris: "#6a3ad1" },
  { skin: SKINS[4], hair: "#1d1410", style: "afro", shirt: "#ff8a3d", bg: ["#ffcf5c", "#e2453c"], pattern: "rays", acc: ["beard"], mouth: "smile", iris: "#2a1a14" },
  { skin: SKINS[5], hair: "#c9732a", style: "pigtails", accent: "#2bb0c9", shirt: "#ff5f7e", bg: ["#ffe0f0", "#ff8fb1"], pattern: "dots", acc: ["freckles", "blush"], mouth: "tongue", iris: "#2f7a3a" },
  { skin: SKINS[2], hair: "#1d1410", style: "buzz", hat: "cap", accent: "#3cc47c", shirt: "#e2453c", bg: ["#7fd3c4", "#1f8a7a"], pattern: "waves", mouth: "grin", iris: "#2a1a14" },
  { skin: SKINS[3], hair: "#3b2a20", style: "buzz", shirt: "#2e3a8c", hood: true, bg: ["#ffa25c", "#c9413c"], pattern: "rays", acc: ["glasses", "beard"], mouth: "smile", iris: "#2a1a14" },
  { skin: SKINS[4], hair: "#120c0a", style: "braids", shirt: "#ffd23f", bg: ["#ff9fd0", "#9b5de5"], pattern: "stars", acc: ["earrings", "blush"], mouth: "grin", lash: true, iris: "#2a1a14" },
];
const CREATURES = [["fox", ["#7fd3c4", "#1f8a7a"], "dots"], ["panda", ["#c9e86b", "#4cb848"], "waves"], ["frog", ["#6fb7ff", "#2e5bd1"], "rays"], ["robot", ["#ffcf5c", "#ff8a3d"], "stars"], ["alien", ["#3a3a9e", "#120f33"], "stars"], ["cat", ["#ffd23f", "#e2453c"], "dots"], ["pup", ["#9b8cf2", "#3a3a9e"], "waves"], ["owl", ["#ff9fd0", "#e2453c"], "rays"]];

// ---------------------------------------------------------------- glossy awards (128 px)
function award(kind) {
  uid = 0;
  const shine = `<ellipse cx="46" cy="38" rx="22" ry="12" transform="rotate(-30 46 38)" fill="#fff" opacity=".55"/><path d="M98 22 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill="#fff" opacity=".9"/>`;
  const G = (a, b, c) => { const i = id("g"); return { i, def: `<linearGradient id="${i}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>` }; };
  let defs = "", art = "";
  const add = (g) => { defs += g.def; return `url(#${g.i})`; };
  if (kind === "medal") { const r = add(G("#ff7a8a", "#e2453c", "#a8222f")), b = add(G("#6fb7ff", "#2e7dd1", "#1a4c94")), gold = add(G("#fff3a0", "#ffc61a", "#c98a00")); art = `<path d="M34 6 L58 60 L44 66 L22 14Z" fill="${r}"/><path d="M94 6 L70 60 L84 66 L106 14Z" fill="${b}"/><circle cx="64" cy="82" r="38" fill="${gold}" stroke="#a86e00" stroke-width="4"/><circle cx="64" cy="82" r="27" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3"/><path d="M64 62 l6 13 14 1.5 -10.5 9.5 3 14 -12.5 -7 -12.5 7 3 -14 -10.5 -9.5 14 -1.5z" fill="#fff8d0" stroke="#c98a00" stroke-width="2"/>`; }
  if (kind === "heart") { const h = add(G("#ff9db0", "#ff3d64", "#b8123a")); art = `<path d="M64 112 C20 80 8 56 14 38 C22 14 52 10 64 34 C76 10 106 14 114 38 C120 56 108 80 64 112Z" fill="${h}" stroke="#8e0f2e" stroke-width="4"/>`; }
  if (kind === "trophy") { const g = add(G("#fff3a0", "#ffc61a", "#b87800")); art = `<path d="M30 22 h68 v18 c0 30 -14 48 -34 52 c-20 -4 -34 -22 -34 -52z" fill="${g}" stroke="#946000" stroke-width="4"/><path d="M30 30 h-14 c0 20 8 30 20 32 M98 30 h14 c0 20 -8 30 -20 32" stroke="${g}" stroke-width="8" fill="none"/><path d="M30 30 h-14 c0 20 8 30 20 32 M98 30 h14 c0 20 -8 30 -20 32" stroke="#946000" stroke-width="3" fill="none"/><rect x="56" y="90" width="16" height="12" fill="#c98a00"/><rect x="38" y="100" width="52" height="18" rx="5" fill="#6e4424" stroke="#3b2214" stroke-width="3"/><rect x="50" y="104" width="28" height="6" rx="2" fill="#ffd23f"/>`; }
  if (kind === "rocket") { const w = add(G("#ffffff", "#dfe6f2", "#9aa6bd")), f = add(G("#ffe27a", "#ff8a1a", "#e2453c")); art = `<path d="M40 92 L20 108 L30 84Z M88 92 L108 108 L98 84Z" fill="#e2453c" stroke="#8e1f22" stroke-width="3"/><path d="M50 100 q14 30 28 0z" fill="${f}"/><path d="M64 8 C92 30 96 64 88 100 H40 C32 64 36 30 64 8Z" fill="${w}" stroke="#5d6680" stroke-width="4"/><circle cx="64" cy="54" r="14" fill="#2e7dd1" stroke="#5d6680" stroke-width="4"/><circle cx="60" cy="50" r="4" fill="#fff"/><path d="M50 22 q14 -10 28 0" stroke="#e2453c" stroke-width="8" fill="none" stroke-linecap="round"/>`; }
  if (kind === "gem") { const a = add(G("#bff2ff", "#3ab6ff", "#1a4fd1")); art = `<path d="M34 18 H94 L118 46 L64 116 L10 46Z" fill="${a}" stroke="#123a8e" stroke-width="4"/><path d="M10 46 H118 M34 18 L48 46 L64 116 L80 46 L94 18 M48 46 L64 18 L80 46" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" fill="none"/><path d="M34 18 L48 46 L10 46Z" fill="#fff" opacity=".35"/>`; }
  if (kind === "star") { const s = add(G("#fff6a8", "#ffd23f", "#e09a00")); art = `<path d="M64 8 l16 34 37 5 -27 25 7 37 -33 -18 -33 18 7 -37 -27 -25 37 -5z" fill="${s}" stroke="#a86e00" stroke-width="4" stroke-linejoin="round"/>`; }
  if (kind === "crown") { const c = add(G("#fff3a0", "#ffc61a", "#b87800")); art = `<path d="M14 40 L38 70 L64 24 L90 70 L114 40 L104 104 H24Z" fill="${c}" stroke="#946000" stroke-width="4" stroke-linejoin="round"/><rect x="22" y="94" width="84" height="14" rx="4" fill="#c98a00"/><circle cx="64" cy="76" r="9" fill="#ff3d64" stroke="#8e0f2e" stroke-width="2"/><circle cx="36" cy="82" r="6" fill="#3ab6ff"/><circle cx="92" cy="82" r="6" fill="#3cc47c"/><circle cx="14" cy="40" r="7" fill="#ffd23f" stroke="#946000" stroke-width="3"/><circle cx="64" cy="22" r="7" fill="#ffd23f" stroke="#946000" stroke-width="3"/><circle cx="114" cy="40" r="7" fill="#ffd23f" stroke="#946000" stroke-width="3"/>`; }
  if (kind === "flame") { const o = add(G("#ffd24a", "#ff7a1a", "#d62a1a")), y = add(G("#fff6c0", "#ffd23f", "#ff9a1a")); art = `<path d="M64 120 C28 120 18 92 26 68 C32 50 46 44 44 22 C62 32 70 48 68 62 C78 54 80 42 78 30 C100 48 112 74 104 96 C98 112 84 120 64 120Z" fill="${o}" stroke="#a8221a" stroke-width="4"/><path d="M64 116 C46 116 40 100 46 86 C50 76 58 74 58 62 C70 70 74 80 72 90 C78 86 80 80 80 74 C90 86 92 100 84 108 C80 114 72 116 64 116Z" fill="${y}"/>`; }
  if (kind === "bolt") { const b = add(G("#e6d4ff", "#9b5de5", "#5a22b8")); art = `<path d="M76 6 L26 72 H58 L46 122 L104 48 H70 L86 6Z" fill="${b}" stroke="#3d1580" stroke-width="4" stroke-linejoin="round"/>`; }
  if (kind === "clover") { const c = add(G("#b6f28a", "#3cc47c", "#1f7a3a")); art = `<path d="M64 64 q4 34 18 56" stroke="#1f7a3a" stroke-width="7" fill="none" stroke-linecap="round"/>${[[64, 36], [36, 62], [92, 62], [64, 88]].map(([x, y]) => `<circle cx="${x - 10}" cy="${y}" r="17" fill="${c}" stroke="#145a2a" stroke-width="3"/><circle cx="${x + 10}" cy="${y}" r="17" fill="${c}" stroke="#145a2a" stroke-width="3"/>`).join("")}<circle cx="64" cy="62" r="10" fill="#d9ff9a"/>`; }
  // the shine only on the shape (clipped to it), the sparkle outside it
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 128 128" width="128" height="128"><defs>${defs}<g id="art">${art}</g><clipPath id="cp"><use href="#art"/></clipPath></defs><use href="#art"/><g clip-path="url(#cp)">${shine.split("<path")[0]}<ellipse cx="64" cy="20" rx="60" ry="22" fill="#fff" opacity=".18"/></g><path${shine.split("<path")[1]}</svg>`;
}
export const AWARDS = ["medal", "heart", "trophy", "rocket", "gem", "star", "crown", "flame", "bolt", "clover"];

function community() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="192" height="192"><defs><radialGradient id="c" cx=".3" cy=".25" r=".9"><stop offset="0" stop-color="#ffb05c"/><stop offset=".6" stop-color="#ff5f3d"/><stop offset="1" stop-color="#d6264f"/></radialGradient></defs><circle cx="96" cy="96" r="96" fill="url(#c)"/><path d="M48 62 q0 -18 18 -18 h60 q18 0 18 18 v44 q0 18 -18 18 h-34 l-24 22 v-22 q-20 0 -20 -18z" fill="#fff"/><text x="96" y="104" font-family="Arial Black, Arial" font-weight="900" font-size="54" fill="#ff5f3d" text-anchor="middle">?</text><ellipse cx="62" cy="46" rx="26" ry="12" transform="rotate(-30 62 46)" fill="#fff" opacity=".25"/></svg>`;
}

// ---------------------------------------------------------------- write + rasterise
const jobs = [];
PEOPLE.forEach((p, i) => jobs.push({ file: `avatars/a${String(i + 1).padStart(2, "0")}`, svg: person(p), size: 256 }));
CREATURES.forEach(([k, bg, pat], i) => jobs.push({ file: `avatars/a${String(PEOPLE.length + i + 1).padStart(2, "0")}`, svg: creature(k, bg, pat), size: 256 }));
AWARDS.forEach((k) => jobs.push({ file: `awards/${k}`, svg: award(k), size: 128, transparent: true }));
jobs.push({ file: "community", svg: community(), size: 192, transparent: true });

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const d of ["avatars", "awards"]) mkdirSync(join(OUT, d), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const j of jobs) {
    writeFileSync(join(OUT, `${j.file}.svg`), j.svg);
    await page.setViewportSize({ width: j.size, height: j.size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${j.svg.replace(/width="\d+" height="\d+"/, `width="${j.size}" height="${j.size}"`)}</body></html>`);
    await page.locator("svg").screenshot({ path: join(OUT, `${j.file}.png`), omitBackground: true });
  }
  // a contact sheet to check them by eye
  const sheet = `<html><body style="margin:0;background:#2a2d33;display:flex;flex-wrap:wrap;gap:8px;padding:8px;width:1104px">${jobs.map((j) => `<img src="data:image/svg+xml;base64,${Buffer.from(j.svg).toString("base64")}" style="width:${j.size === 256 ? 128 : 64}px;height:${j.size === 256 ? 128 : 64}px;border-radius:${j.size === 256 ? "50%" : "0"}"/>`).join("")}</body></html>`;
  await page.setViewportSize({ width: 1120, height: 600 });
  await page.setContent(sheet);
  mkdirSync(join(root, "artifacts/clipping/r6"), { recursive: true });
  await page.screenshot({ path: join(root, "artifacts/clipping/r6/card_art_sheet.png"), fullPage: true });
  await browser.close();
  console.log(`card art: ${jobs.length} pictures in ${OUT}`);
}

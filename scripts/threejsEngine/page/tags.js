// HEAD TAGS (owner 2026-11-29): a flat bubble floating above a character's head, always facing the camera, with an icon and
// a value (a number or a word). Our own shape: a rounded pill with a white rim, a short stem to the head, the icon in a
// white disc on the left. Its value / colour / icon can change at a time in the shot (on a word): tag.changes =
// [[u (seconds into the shot), text, colour?, icon?], ...]. Several characters can each have one.
//   shot.actors[].tag = { text: "100%", icon: "heart" | "star" | "coin" | "clock" | "crown" | "bolt" | "skull" | "none", color: "green" | "red" | ... | "#hex", changes }
import * as THREE from "three";

export const TAG_COLORS = { green: "#2FBF71", red: "#E5484D", orange: "#F5A524", yellow: "#F2C94C", blue: "#3B82F6", purple: "#8B5CF6", pink: "#EC4899", grey: "#6B7280", gold: "#D4A017" };
export const TAG_ICONS = ["heart", "star", "coin", "clock", "crown", "bolt", "skull", "none"];
const W = 512, H = 256;

function icon(g, kind, x, y, r, col) {
  g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = r * 0.18; g.lineCap = "round"; g.lineJoin = "round";
  if (kind === "heart") { g.beginPath(); g.moveTo(0, r * 0.62); g.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.55, -r * 0.95, 0, -r * 0.38); g.bezierCurveTo(r * 0.55, -r * 0.95, r * 1.1, -r * 0.1, 0, r * 0.62); g.fill(); }
  else if (kind === "star") { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.38 : r * 0.82; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); }
  else if (kind === "coin") { g.beginPath(); g.arc(0, 0, r * 0.72, 0, Math.PI * 2); g.fill(); g.fillStyle = "#FFFFFF"; g.font = `${Math.round(r * 1.0)}px "Archivo Black", Arial Black, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("$", 0, r * 0.05); }
  else if (kind === "clock") { g.beginPath(); g.arc(0, 0, r * 0.7, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r * 0.45); g.moveTo(0, 0); g.lineTo(r * 0.32, r * 0.12); g.stroke(); }
  else if (kind === "crown") { g.beginPath(); g.moveTo(-r * 0.75, r * 0.45); g.lineTo(-r * 0.75, -r * 0.35); g.lineTo(-r * 0.35, r * 0.05); g.lineTo(0, -r * 0.6); g.lineTo(r * 0.35, r * 0.05); g.lineTo(r * 0.75, -r * 0.35); g.lineTo(r * 0.75, r * 0.45); g.closePath(); g.fill(); }
  else if (kind === "bolt") { g.beginPath(); g.moveTo(r * 0.15, -r * 0.8); g.lineTo(-r * 0.45, r * 0.1); g.lineTo(-r * 0.02, r * 0.1); g.lineTo(-r * 0.2, r * 0.8); g.lineTo(r * 0.45, -r * 0.12); g.lineTo(r * 0.02, -r * 0.12); g.closePath(); g.fill(); }
  else if (kind === "skull") { g.beginPath(); g.arc(0, -r * 0.1, r * 0.62, 0, Math.PI * 2); g.fill(); g.fillRect(-r * 0.35, r * 0.3, r * 0.7, r * 0.35); g.fillStyle = "#FFFFFF"; g.beginPath(); g.arc(-r * 0.24, -r * 0.1, r * 0.17, 0, Math.PI * 2); g.arc(r * 0.24, -r * 0.1, r * 0.17, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
/** draw one tag state on its canvas */
function paint(T, text, color, ic) {
  const g = T.g, col = TAG_COLORS[color] ?? (/^#[0-9a-f]{6}$/i.test(color ?? "") ? color : TAG_COLORS.green), dark = new THREE.Color(col).multiplyScalar(0.62).getStyle();
  g.clearRect(0, 0, W, H);
  const pw = W - 24, ph = 150, x0 = 12, y0 = 14, rr = 70;
  const pill = () => { g.beginPath(); g.moveTo(x0 + rr, y0); g.arcTo(x0 + pw, y0, x0 + pw, y0 + ph, rr); g.arcTo(x0 + pw, y0 + ph, x0, y0 + ph, rr); g.arcTo(x0, y0 + ph, x0, y0, rr); g.arcTo(x0, y0, x0 + pw, y0, rr); g.closePath(); };
  // the stem to the head (a short rounded drop), under the pill
  g.fillStyle = "#FFFFFF"; g.beginPath(); g.moveTo(W / 2 - 34, y0 + ph - 6); g.lineTo(W / 2, y0 + ph + 70); g.lineTo(W / 2 + 34, y0 + ph - 6); g.closePath(); g.fill();
  g.fillStyle = col; g.beginPath(); g.moveTo(W / 2 - 22, y0 + ph - 8); g.lineTo(W / 2, y0 + ph + 50); g.lineTo(W / 2 + 22, y0 + ph - 8); g.closePath(); g.fill();
  // the pill: a white rim, the colour, a darker lower half for depth
  pill(); g.fillStyle = "#FFFFFF"; g.fill();
  g.save(); g.translate(W / 2, y0 + ph / 2); g.scale((pw - 20) / pw, (ph - 20) / ph); g.translate(-W / 2, -(y0 + ph / 2)); pill(); g.fillStyle = col; g.fill();
  g.clip(); g.fillStyle = dark; g.globalAlpha = 0.35; g.fillRect(0, y0 + ph * 0.58, W, ph); g.globalAlpha = 1; g.restore();
  // the icon in a white disc (left), then the value
  let tx = W / 2;
  if (ic && ic !== "none") { g.fillStyle = "#FFFFFF"; g.beginPath(); g.arc(x0 + 82, y0 + ph / 2, 50, 0, Math.PI * 2); g.fill(); icon(g, ic, x0 + 82, y0 + ph / 2 + 2, 40, col); tx = x0 + 150 + (pw - 150) / 2; }
  const s = String(text ?? "").slice(0, 10); let fs = 96; g.font = `${fs}px "Archivo Black", Arial Black, sans-serif`;
  while (g.measureText(s).width > (ic && ic !== "none" ? pw - 190 : pw - 70) && fs > 40) { fs -= 6; g.font = `${fs}px "Archivo Black", Arial Black, sans-serif`; }
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 12; g.strokeStyle = dark; g.strokeText(s, tx, y0 + ph / 2 + 4); g.fillStyle = "#FFFFFF"; g.fillText(s, tx, y0 + ph / 2 + 4);
  T.tex.needsUpdate = true; T.key = `${text}|${color}|${ic}`;
}
export function makeTag() {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false, toneMapped: false }));
  sp.center.set(0.5, 0); sp.scale.set(1.6, 0.8, 1); sp.renderOrder = 10; sp.userData.noGate = true; sp.userData.tag = true; sp.name = "head_tag";
  return { sp, g: c.getContext("2d"), tex, key: null };
}
/** the tag's value at u seconds into the shot */
export function tagNow(tag, u) {
  let cur = { text: tag.text, color: tag.color ?? "green", icon: tag.icon ?? "heart" };
  for (const ch of tag.changes ?? []) if (u >= ch[0]) cur = { text: ch[1] ?? cur.text, color: ch[2] ?? cur.color, icon: ch[3] ?? cur.icon };
  return cur;
}
/** place + repaint: above the head top, sized to the character */
export function updateTag(T, tag, u, headTop, height) {
  const n = tagNow(tag, u), key = `${n.text}|${n.color}|${n.icon}`;
  if (T.key !== key) paint(T, n.text, n.color, n.icon);
  const k = (tag.size ?? 1) * Math.max(0.8, height / 3.04);
  T.sp.scale.set(1.7 * k, 0.85 * k, 1); T.sp.position.set(headTop.x, headTop.y + 0.18 * k, headTop.z);
}

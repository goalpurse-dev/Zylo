// CAPTIONS exactly as the style bible measured: one word, as spoken (no upper-casing), white heavy sans with a black
// outline, letters 68 px tall at 1080 wide (font ~ 94 px: cap height of a heavy sans ~ 0.72 em), outline 10 px,
// centred, centre at 68.2% down; on at word start + 0.02 s, off when the next word starts (last word: + 0.10 s).
export const CAPTION = { capPx: 68, outlinePx: 10, centreY: 0.682, lead: 0.02, linger: 0.10, hold: 0.35, font: "'Arial Black', 'Archivo Black', 'Segoe UI Black', sans-serif" };

export function captionAt(words, t) {
  for (let i = 0; i < words.length; i++) {
    // (owner 2026-11-26 "captions as they are plus the sentence-end hold"): a sentence's last word holds 0.35 s after it
    // is spoken, then the screen is clear until the next sentence starts
    const endS = /[.!?]["')]*$/.test(words[i].word), next = i + 1 < words.length ? words[i + 1].start + CAPTION.lead : Infinity;
    const on = (i === 0 ? 0 : words[i].start + CAPTION.lead), off = endS ? Math.min(next, words[i].end + CAPTION.hold) : i + 1 < words.length ? next : words[i].end + CAPTION.linger;
    if (t >= on && t < off) return { i, text: words[i].word.replace(/^[^\w']+|[^\w'!?]+$/g, "") };
  }
  return null;
}

export function drawCaption(ctx, W, H, cap, style = null) {
  if (!cap || !cap.text) return null;
  const CS = { ...CAPTION, ...(style ?? {}) };
  const k = W / 1080, size = Math.round((CS.capPx / 0.72) * k);
  ctx.save();
  ctx.font = `900 ${size}px ${CS.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const x = W / 2, y = H * CS.centreY;
  // keep a long word inside 90% of the width
  const w = ctx.measureText(cap.text).width, fit = Math.min(1, (W * 0.9) / (w + 2 * CS.outlinePx * k));
  ctx.translate(x, y); ctx.scale(fit, fit);
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = 2 * CS.outlinePx * k;
  ctx.strokeStyle = "#000";
  ctx.strokeText(cap.text, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillText(cap.text, 0, 0);
  ctx.restore();
  return { y, size, width: w * fit };
}

// Clipping Studio caption looks, shared by the site's live editor preview (src/components/clipping/editor/Preview.jsx)
// and the renderer (scripts/clipping/captions.mjs builds the .ass file from these). Kept here, not in scripts/, so the
// dev server picks up changes (Vite does not watch scripts/).
//   bold   : 2-3 words at a time, bold white with a thick black outline
//   yellow : 3-4 words at a time, the word being said turns yellow
//   big    : 1-3 big words in the middle, each group pops in
//   pop    : (owner 2026-12-08, the Reddit Story default) 1-2 words in the middle, Lilita One (rounded heavy, OFL) in
//            normal case, white with a thick black outline and a light shadow, every third group one word in pink /
//            green / yellow (popAccent), a small pop on each new group

// v2 (owner 2026-12-07): about 1.6x bigger, and kept inside TikTok's safe area: clear of the right-hand button rail
// (SAFE.right) and the bottom caption / description block (SAFE.bottomY = the lowest caption centre line).
export const STYLE = {
  bold: { size: 148, outline: 12, max: 3, chars: 14, upper: true },
  yellow: { size: 138, outline: 11, max: 3, chars: 15, upper: true },
  big: { size: 212, outline: 14, max: 2, chars: 9, upper: true },
  pop: { size: 148, outline: 12, max: 2, chars: 12, upper: false, font: "Lilita One", shadow: 5 },
};
export const SAFE = { left: 70, right: 190, bottomY: 1330, topY: 260 };
export const POP_COLORS = ["#FF5FB4", "#5CF27A", "#FFE234"]; // pink, green, yellow

/** pop style: which word of group gi is coloured, and in which colour (or null): every third group, its longest word */
export function popAccent(g, gi) {
  if (gi % 3 !== 1) return null;
  let best = -1, len = 2;
  g.forEach((x, i) => { const n = String(x.w).replace(/[^\p{L}\p{N}]/gu, "").length; if (n > len) { best = i; len = n; } });
  return best < 0 ? null : { index: best, color: POP_COLORS[Math.floor(gi / 3) % POP_COLORS.length] };
}

/** groups of words shown together: break at punctuation, a pause, or the style's word count */
export function groupWords(words, max, chars = 22) {
  const out = [];
  let cur = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cur.push(w);
    const next = words[i + 1];
    const pause = next ? next.s - w.e > 0.45 : true;
    const stop = /[.!?,;:]$/.test(w.w);
    const long = next && [...cur, next].map((x) => x.w).join(" ").length > chars;
    if (cur.length >= max || pause || stop || long) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

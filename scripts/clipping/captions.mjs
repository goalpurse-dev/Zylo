// Clipping Studio captions: word-by-word, burned in by ffmpeg (libass, the Anton font from render-worker/assets/fonts).
//   bold   : 2-3 words at a time, bold white with a thick black outline
//   yellow : 3-4 words at a time, the word being said turns yellow
//   big    : 1-3 big words in the middle, each group pops in
// words: [{ w, s, e }] in seconds (from whisper or from the Kokoro voice). Returns the .ass text.

const clean = (w) => String(w ?? "").replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim();
const ts = (t) => {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), s = Math.floor((cs % 6000) / 100), c = cs % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(c).padStart(2, "0")}`;
};
// v2 (owner 2026-12-07): about 1.6x bigger, and kept inside TikTok's safe area: clear of the right-hand button rail
// (SAFE.right) and the bottom caption / description block (SAFE.bottomY = the lowest caption centre line).
export const STYLE = {
  bold: { size: 148, outline: 12, max: 3, chars: 14, upper: true },
  yellow: { size: 138, outline: 11, max: 3, chars: 15, upper: true },
  big: { size: 212, outline: 14, max: 2, chars: 9, upper: true },
};
export const SAFE = { left: 70, right: 190, bottomY: 1330, topY: 260 };
const WHITE = "&H00FFFFFF", YELLOW = "&H0000E5FF", BLACK = "&H00000000", GREEN = "&H005EF2BE"; // GREEN = Zyvo lime #BEF25E
/** "#RRGGBB" -> ASS "&H00BBGGRR" (null if not a colour) */
export const assColor = (hex) => (/^#?[0-9a-f]{6}$/i.test(String(hex ?? "")) ? `&H00${hex.replace("#", "").match(/../g).reverse().join("").toUpperCase()}` : null);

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

/** the .ass file for these words. y = the captions' centre line on the 1080x1920 frame */
// options (the editor's caption panel): scale (1 = default size), keywords (words drawn in keywordColor),
// highlight (the "yellow" style's current-word colour); colours are ASS &HBBGGRR (see assColor)
export function buildAss(words, { style = "yellow", y = 1400, width = 1080, height = 1920, offset = 0, end = Infinity, scale = 1, keywords = [], keywordColor = GREEN, highlight = YELLOW } = {}) {
  const st = STYLE[style] ?? STYLE.yellow;
  const list = words.map((w) => ({ w: clean(st.upper ? String(w.w).toUpperCase() : w.w), s: w.s - offset, e: w.e - offset })).filter((w) => w.w && w.e > 0 && w.s < end);
  const groups = groupWords(list, st.max, st.chars);
  // the centre of the safe area (left of TikTok's button rail), never below the description block
  const cx = Math.round(SAFE.left + (width - SAFE.left - SAFE.right) / 2);
  const cy = Math.round(Math.max(SAFE.topY, Math.min(SAFE.bottomY, y)));
  // a group longer than the line fits is shrunk (one long word never runs off the frame)
  const k = (g) => { const n = g.map((x) => x.w).join(" ").length; return n > st.chars ? Math.max(0.62, st.chars / n) : 1; };
  const sc = (g, pct = 100) => { const v = Math.round(pct * k(g) * scale); return `\\fscx${v}\\fscy${v}`; };
  const kw = new Set(keywords.map((x) => clean(x).toUpperCase()));
  const word = (x, color = null) => (color ? `{\\c${color}}${x.w}{\\c${WHITE}}` : kw.has(x.w.replace(/[^\p{L}\p{N}']/gu, "")) ? `{\\c${keywordColor}}${x.w}{\\c${WHITE}}` : x.w);
  const head = [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${width}`, `PlayResY: ${height}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Cap,Anton,${st.size},${WHITE},${WHITE},${BLACK},&H80000000,0,0,0,0,100,100,1,0,1,${st.outline},4,5,${SAFE.left},${SAFE.right},0,1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const ev = [];
  const pos = `\\an5\\pos(${cx},${cy})`;
  groups.forEach((g, gi) => {
    const gs = Math.max(0, g[0].s), nextStart = groups[gi + 1]?.[0]?.s ?? Infinity;
    // a group stays up until the next one starts (short gaps), so captions don't blink
    const ge = Math.min(end, nextStart - g.at(-1).e < 0.6 ? nextStart : g.at(-1).e + 0.25);
    if (ge <= gs) return;
    if (style === "yellow") {
      g.forEach((w, wi) => {
        const ws = wi === 0 ? gs : Math.max(gs, w.s);
        const we = wi === g.length - 1 ? ge : Math.max(ws + 0.04, g[wi + 1].s);
        const text = g.map((x, xi) => word(x, xi === wi ? highlight : null)).join(" ");
        ev.push(`Dialogue: 0,${ts(ws)},${ts(we)},Cap,,0,0,0,,{${pos}${sc(g)}}${text}`);
      });
    } else if (style === "big") {
      const pop = `{${pos}${sc(g, 70)}\\t(0,90,${sc(g, 108)})\\t(90,160,${sc(g)})}`;
      ev.push(`Dialogue: 0,${ts(gs)},${ts(ge)},Cap,,0,0,0,,${pop}${g.map((x) => word(x)).join(" ")}`);
    } else {
      ev.push(`Dialogue: 0,${ts(gs)},${ts(ge)},Cap,,0,0,0,,{${pos}${sc(g)}}${g.map((x) => word(x)).join(" ")}`);
    }
  });
  return [...head, ...ev, ""].join("\n");
}

/** the name tag ("youtube.com/@name"): a dark rounded pill under / beside the cutout (an .ass event for the whole clip) */
export function nameTagAss(text, { x, y, seconds, width = 1080, height = 1920, size = 44 }) {
  const t = clean(text);
  if (!t) return "";
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${width}`, `PlayResY: ${height}`, "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    // BorderStyle 3 = an opaque box behind the text (the pill)
    `Style: Tag,Inter,${size},${WHITE},${WHITE},&HB4000000,&HB4000000,1,0,0,0,100,100,0,0,3,14,0,5,0,0,0,1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    `Dialogue: 1,${ts(0)},${ts(seconds)},Tag,,0,0,0,,{\\an5\\pos(${Math.round(x)},${Math.round(y)})}${t}`, "",
  ].join("\n");
}

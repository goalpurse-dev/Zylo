// Clipping Studio captions: word-by-word, burned in by ffmpeg (libass, the Anton font from render-worker/assets/fonts).
//   bold   : 2-3 words at a time, bold white with a thick black outline
//   yellow : 3-4 words at a time, the word being said turns yellow
//   big    : 1-3 big words in the middle, each group pops in
//   pop    : (owner 2026-12-08, the Reddit Story default) 1-2 words in the middle, Lilita One (rounded heavy, OFL) in
//            normal case, white with a thick black outline and a light shadow, every third group one word in pink /
//            green / yellow (popAccent, shared with the editor preview), a small pop on each new group
// words: [{ w, s, e }] in seconds (from whisper or from the Kokoro voice). Returns the .ass text.

import { STYLE, SAFE, POP_COLORS, popAccent, groupWords } from "../../supabase/functions/_shared/clipping/captionStyle.js";
export { STYLE, SAFE, POP_COLORS, popAccent, groupWords };
// (the looks themselves: supabase/functions/_shared/clipping/captionStyle.js, shared with the editor preview)

const clean = (w) => String(w ?? "").replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim();
const ts = (t) => {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), s = Math.floor((cs % 6000) / 100), c = cs % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(c).padStart(2, "0")}`;
};
const WHITE = "&H00FFFFFF", YELLOW = "&H0000E5FF", BLACK = "&H00000000", GREEN = "&H005EF2BE"; // GREEN = Zyvo lime #BEF25E
/** "#RRGGBB" -> ASS "&H00BBGGRR" (null if not a colour) */
export const assColor = (hex) => (/^#?[0-9a-f]{6}$/i.test(String(hex ?? "")) ? `&H00${hex.replace("#", "").match(/../g).reverse().join("").toUpperCase()}` : null);

/** the .ass file for these words. y = the captions' centre line on the 1080x1920 frame */
// options (the editor's caption panel): scale (1 = default size), keywords (words drawn in keywordColor),
// highlight (the "yellow" style's current-word colour); colours are ASS &HBBGGRR (see assColor)
// marks: big extra captions [{ text, s, e }] shown alone (Ask Reddit's "1.", "2.", "3." before each answer)
// accent: (r8, the brand kit's colour, "#RRGGBB") the "yellow" style's current word, the pop style's colour word, and for
// bold / big the longest word of every third group (the pop rule), so the kit's colour always shows
export function buildAss(words, { style = "yellow", y = 1400, width = 1080, height = 1920, offset = 0, end = Infinity, scale = 1, keywords = [], keywordColor = GREEN, highlight = YELLOW, marks = [], accent = null } = {}) {
  const st = STYLE[style] ?? STYLE.yellow;
  const acc = assColor(accent);
  if (acc) { highlight = acc; keywordColor = acc; }
  const list = words.map((w) => ({ w: clean(st.upper ? String(w.w).toUpperCase() : w.w), s: w.s - offset, e: w.e - offset })).filter((w) => w.w && w.e > 0 && w.s < end);
  const groups = groupWords(list, st.max, st.chars);
  // the centre of the safe area (left of TikTok's button rail), never below the description block
  // (pop: the true middle of the screen, like the reference style)
  const cx = style === "pop" ? Math.round(width / 2) : Math.round(SAFE.left + (width - SAFE.left - SAFE.right) / 2);
  const cy = Math.round(Math.max(SAFE.topY, Math.min(SAFE.bottomY, y)));
  // a group longer than the line fits is shrunk (one long word never runs off the frame)
  const k = (g) => { const n = g.map((x) => x.w).join(" ").length; return n > st.chars ? Math.max(0.62, st.chars / n) : 1; };
  const sc = (g, pct = 100) => { const v = Math.round(pct * k(g) * scale); return `\\fscx${v}\\fscy${v}`; };
  const kw = new Set(keywords.map((x) => (st.upper ? clean(x).toUpperCase() : clean(x).toLowerCase())));
  const word = (x, color = null) => (color ? `{\\c${color}}${x.w}{\\c${WHITE}}` : kw.has(st.upper ? x.w.replace(/[^\p{L}\p{N}']/gu, "") : x.w.replace(/[^\p{L}\p{N}']/gu, "").toLowerCase()) ? `{\\c${keywordColor}}${x.w}{\\c${WHITE}}` : x.w);
  const head = [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${width}`, `PlayResY: ${height}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Cap,${st.font ?? "Anton"},${st.size},${WHITE},${WHITE},${BLACK},&H80000000,0,0,0,0,100,100,1,0,1,${st.outline},${st.shadow ?? 4},5,${SAFE.left},${SAFE.right},0,1`,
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
    } else if (style === "pop") {
      const pop = `{${pos}${sc(g, 78)}\\t(0,80,${sc(g, 110)})\\t(80,150,${sc(g)})}`;
      const pa = popAccent(g, gi);
      ev.push(`Dialogue: 0,${ts(gs)},${ts(ge)},Cap,,0,0,0,,${pop}${g.map((x, xi) => word(x, pa?.index === xi ? acc ?? assColor(pa.color) : null)).join(" ")}`);
    } else if (style === "big") {
      const pop = `{${pos}${sc(g, 70)}\\t(0,90,${sc(g, 108)})\\t(90,160,${sc(g)})}`;
      const pa = acc ? popAccent(g, gi) : null;
      ev.push(`Dialogue: 0,${ts(gs)},${ts(ge)},Cap,,0,0,0,,${pop}${g.map((x, xi) => word(x, pa?.index === xi ? acc : null)).join(" ")}`);
    } else {
      const pa = acc ? popAccent(g, gi) : null;
      ev.push(`Dialogue: 0,${ts(gs)},${ts(ge)},Cap,,0,0,0,,{${pos}${sc(g)}}${g.map((x, xi) => word(x, pa?.index === xi ? acc : null)).join(" ")}`);
    }
  });
  for (const m of marks) {
    const ms = Math.max(0, m.s - offset), me = Math.min(end, m.e - offset);
    if (me <= ms) continue;
    const big = Math.round(175 * scale);
    ev.push(`Dialogue: 1,${ts(ms)},${ts(me)},Cap,,0,0,0,,{${pos}\\fscx${big}\\fscy${big}\\c${YELLOW}\\t(0,90,\\fscx${big + 25}\\fscy${big + 25})\\t(90,170,\\fscx${big}\\fscy${big})}${clean(m.text)}`);
  }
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

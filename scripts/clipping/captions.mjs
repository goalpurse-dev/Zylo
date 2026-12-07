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
const STYLE = {
  bold: { size: 92, outline: 9, max: 3, upper: true },
  yellow: { size: 84, outline: 8, max: 4, upper: true },
  big: { size: 150, outline: 11, max: 2, upper: true },
};
const WHITE = "&H00FFFFFF", YELLOW = "&H0000E5FF", BLACK = "&H00000000";

/** groups of words shown together: break at punctuation, a pause, or the style's word count */
export function groupWords(words, max) {
  const out = [];
  let cur = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cur.push(w);
    const next = words[i + 1];
    const pause = next ? next.s - w.e > 0.45 : true;
    const stop = /[.!?,;:]$/.test(w.w);
    const long = cur.map((x) => x.w).join(" ").length > 22;
    if (cur.length >= max || pause || stop || long) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

/** the .ass file for these words. y = the captions' centre line on the 1080x1920 frame */
export function buildAss(words, { style = "yellow", y = 1400, width = 1080, height = 1920, offset = 0, end = Infinity } = {}) {
  const st = STYLE[style] ?? STYLE.yellow;
  const list = words.map((w) => ({ w: clean(st.upper ? String(w.w).toUpperCase() : w.w), s: w.s - offset, e: w.e - offset })).filter((w) => w.w && w.e > 0 && w.s < end);
  const groups = groupWords(list, st.max);
  const head = [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${width}`, `PlayResY: ${height}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Cap,Anton,${st.size},${WHITE},${WHITE},${BLACK},&H80000000,0,0,0,0,100,100,1,0,1,${st.outline},2,5,60,60,0,1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const ev = [];
  const pos = `{\\an5\\pos(${Math.round(width / 2)},${Math.round(y)})}`;
  groups.forEach((g, gi) => {
    const gs = Math.max(0, g[0].s), nextStart = groups[gi + 1]?.[0]?.s ?? Infinity;
    // a group stays up until the next one starts (short gaps), so captions don't blink
    const ge = Math.min(end, nextStart - g.at(-1).e < 0.6 ? nextStart : g.at(-1).e + 0.25);
    if (ge <= gs) return;
    if (style === "yellow") {
      g.forEach((w, wi) => {
        const ws = wi === 0 ? gs : Math.max(gs, w.s);
        const we = wi === g.length - 1 ? ge : Math.max(ws + 0.04, g[wi + 1].s);
        const text = g.map((x, xi) => (xi === wi ? `{\\c${YELLOW}}${x.w}{\\c${WHITE}}` : x.w)).join(" ");
        ev.push(`Dialogue: 0,${ts(ws)},${ts(we)},Cap,,0,0,0,,${pos}${text}`);
      });
    } else if (style === "big") {
      const pop = "{\\fscx70\\fscy70\\t(0,90,\\fscx108\\fscy108)\\t(90,160,\\fscx100\\fscy100)}";
      ev.push(`Dialogue: 0,${ts(gs)},${ts(ge)},Cap,,0,0,0,,${pos}${pop}${g.map((x) => x.w).join(" ")}`);
    } else {
      ev.push(`Dialogue: 0,${ts(gs)},${ts(ge)},Cap,,0,0,0,,${pos}${g.map((x) => x.w).join(" ")}`);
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

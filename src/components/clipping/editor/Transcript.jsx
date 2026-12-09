import { useMemo, useState } from "react";
import { Highlighter, RotateCcw, Scissors, Sparkles } from "lucide-react";
import { toOut } from "../../../data/clippingRequests";

const STOP = new Set("the a an and or but so to of in on at for with is are was were be been it this that i you he she we they my your his her our their me him us them just like really very what when then there here have has had do did does not no yes oh okay ok um uh yeah gonna wanna got get its it's i'm you're that's".split(" "));
const norm = (w) => String(w).toUpperCase().replace(/[^\p{L}\p{N}']/gu, "");

/**
 * THE TRANSCRIPT: every word of the clip (inside the trim). Click = jump there; drag / shift-click = select;
 * Cut removes the selected words from the video (their time is cut), Restore brings them back; Keyword colours them
 * in the captions. Words outside the trim are hidden; deleted ones are struck through.
 */
export default function Transcript({ words, trim, keep, keywords, now, onSeek, onDelete, onRestore, onKeywords }) {
  const [sel, setSel] = useState(null); // [a, b] word indexes
  const [anchor, setAnchor] = useState(null);
  const shown = useMemo(() => words.map((w, i) => ({ ...w, i })).filter((w) => w.e > trim.s && w.s < trim.e), [words, trim]);
  const kw = useMemo(() => new Set(keywords.map(norm)), [keywords]);
  const inSel = (i) => sel && i >= sel[0] && i <= sel[1];
  const pick = (i, shift) => {
    if (shift && anchor != null) setSel([Math.min(anchor, i), Math.max(anchor, i)]);
    else { setAnchor(i); setSel([i, i]); const o = toOut(keep, words[i].s); if (o != null) onSeek(o); }
  };
  const selWords = sel ? words.slice(sel[0], sel[1] + 1) : [];
  const auto = () => {
    // the strongest words: long, not filler, said once or twice, loud punctuation nearby
    const count = new Map();
    for (const w of shown) if (!w.del) { const n = norm(w.w); if (n.length >= 5 && !STOP.has(n.toLowerCase())) count.set(n, (count.get(n) ?? 0) + 1); }
    const best = [...count.entries()].sort((a, b) => b[0].length - a[0].length).slice(0, 6).map(([n]) => n);
    onKeywords([...new Set([...keywords.map(norm), ...best])]);
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-1 pb-3">
        <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-white/55">Transcript</h3>
        <button type="button" onClick={auto} className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-1 text-[12px] font-semibold text-white/80 hover:bg-white/15"><Sparkles className="h-3.5 w-3.5 text-[#BEF25E]" />Auto keywords</button>
      </div>
      <div className="clip-scroll min-h-0 flex-1 overflow-y-auto rounded-[18px] bg-black/30 p-3 text-[15px] leading-[1.9]" onMouseUp={() => setAnchor((a) => a)} data-testid="clip-transcript">
        {shown.length ? shown.map((w) => {
          const live = !w.del && now >= (toOut(keep, w.s) ?? -1) && now < (toOut(keep, w.e) ?? toOut(keep, w.s) + 0.3);
          return (
            <span key={w.i} role="button" tabIndex={0}
              onMouseDown={(e) => pick(w.i, e.shiftKey)} onMouseEnter={(e) => { if (e.buttons === 1 && anchor != null) setSel([Math.min(anchor, w.i), Math.max(anchor, w.i)]); }}
              onKeyDown={(e) => { if (e.key === "Enter") pick(w.i, e.shiftKey); }}
              className={`cursor-pointer select-none rounded-md px-[3px] py-[1px] transition ${w.del ? "text-white/25 line-through" : live ? "bg-[#BEF25E] text-black" : inSel(w.i) ? "bg-white/20 text-white" : kw.has(norm(w.w)) ? "font-bold text-[#BEF25E]" : "text-white/85 hover:bg-white/10"}`}>
              {w.w}{" "}
            </span>
          );
        }) : <p className="text-[14px] text-white/40">No words in this part (music or silence).</p>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!selWords.some((w) => !w.del)} onClick={() => { onDelete(sel); setSel(null); }} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[13px] font-extrabold text-black disabled:opacity-30"><Scissors className="h-3.5 w-3.5" />Cut words</button>
        <button type="button" disabled={!selWords.some((w) => w.del)} onClick={() => { onRestore(sel); setSel(null); }} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 py-2 text-[13px] font-semibold text-white/85 hover:bg-white/15 disabled:opacity-30"><RotateCcw className="h-3.5 w-3.5" />Restore</button>
        <button type="button" disabled={!selWords.length} onClick={() => { const add = selWords.map((w) => norm(w.w)).filter(Boolean); const set = new Set(keywords.map(norm)); const allIn = add.every((a) => set.has(a)); onKeywords(allIn ? [...set].filter((x) => !add.includes(x)) : [...new Set([...set, ...add])]); }} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 py-2 text-[13px] font-semibold text-white/85 hover:bg-white/15 disabled:opacity-30"><Highlighter className="h-3.5 w-3.5" />Keyword</button>
      </div>
      <p className="mt-2 text-[12px] text-white/35">Click a word to jump there. Drag or shift-click to select.</p>
    </div>
  );
}

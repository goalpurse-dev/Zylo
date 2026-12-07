import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { LAYOUTS, toOut, toSource, outLength, cleanSections } from "../../../data/clippingRequests";
import { fmt } from "../ui";

/** peaks of the clip's sound for the waveform (decoded in the browser once) */
function usePeaks(url, bins = 600) {
  const [peaks, setPeaks] = useState(null);
  useEffect(() => {
    if (!url) return undefined;
    let dead = false;
    (async () => {
      try {
        const buf = await (await fetch(url)).arrayBuffer();
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        const audio = await ac.decodeAudioData(buf);
        const ch = audio.getChannelData(0), step = Math.max(1, Math.floor(ch.length / bins));
        const out = [];
        for (let i = 0; i < bins; i++) { let m = 0; for (let j = i * step; j < Math.min(ch.length, (i + 1) * step); j += 8) m = Math.max(m, Math.abs(ch[j])); out.push(m); }
        const top = Math.max(0.05, ...out);
        if (!dead) setPeaks(out.map((x) => x / top));
        ac.close?.();
      } catch { if (!dead) setPeaks([]); }
    })();
    return () => { dead = true; };
  }, [url, bins]);
  return peaks;
}

/**
 * THE TIMELINE (source time across the whole clip file): the waveform, the kept parts bright and the cuts dim, two trim
 * handles (drag), the playhead (click to jump), and the sections (each with its layout; add one at the playhead).
 */
export default function Timeline({ duration, sourceUrl, trim, keep, sections, selected, now, onTrim, onSeek, onSelect, onSplit, onRemove, compact = false }) {
  const bar = useRef(null);
  const peaks = usePeaks(sourceUrl);
  const [drag, setDrag] = useState(null);
  const len = outLength(keep);
  const secs = useMemo(() => cleanSections(sections, len).map((s, i, all) => ({ ...s, i, end: all[i + 1]?.at ?? len })), [sections, len]);
  const x = (srcT) => `${(srcT / Math.max(0.01, duration)) * 100}%`;
  const at = (e) => { const r = bar.current.getBoundingClientRect(); return Math.max(0, Math.min(duration, ((e.clientX - r.left) / r.width) * duration)); };
  useEffect(() => {
    if (!drag) return undefined;
    const move = (e) => {
      const tt = at(e);
      if (drag === "s") onTrim({ s: Math.min(tt, trim.e - 3), e: trim.e });
      else onTrim({ s: trim.s, e: Math.max(tt, trim.s + 3) });
    };
    const up = () => setDrag(null);
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [drag, trim]); // eslint-disable-line react-hooks/exhaustive-deps
  const nowSrc = toSource(keep, now);
  return (
    <div className="select-none" data-testid="clip-timeline">
      {/* sections */}
      <div className={`${compact ? "mb-1.5" : "mb-2"} flex items-center gap-2`}>
        <div className="clip-scroll flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {secs.map((s) => (
            <button key={s.i} type="button" onClick={() => { onSelect(s.i); onSeek(s.at); }} className={`shrink-0 rounded-full px-3 ${compact ? "py-1" : "py-1.5"} text-[12px] font-medium transition ${selected === s.i ? "bg-[#BEF25E] text-black" : "bg-white/[0.07] text-white/75 hover:bg-white/15"}`}>
              {fmt(s.at)}–{fmt(s.end)} · {LAYOUTS.find((l) => l.id === s.layout)?.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onSplit} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1 text-[12px] font-medium text-white/85 hover:bg-white/15"><Plus className="h-3.5 w-3.5" />Section at playhead</button>
        {secs.length > 1 && selected > 0 && <button type="button" onClick={() => onRemove(selected)} aria-label="Remove this section" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.07] text-white/70 hover:bg-white/15"><Trash2 className="h-3.5 w-3.5" /></button>}
      </div>
      {/* the track */}
      <div ref={bar} className={`relative ${compact ? "h-[52px] rounded-[12px]" : "h-[76px] rounded-[16px]"} cursor-pointer overflow-hidden bg-black/50 ring-1 ring-white/[0.06]`} onPointerDown={(e) => { if (e.target.dataset.handle) return; const o = toOut(keep, at(e)); if (o != null) onSeek(o); }}>
        {/* waveform */}
        <div className="absolute inset-0 flex items-center gap-[1px] px-0">
          {(peaks ?? []).map((p, i) => <div key={i} className="flex-1 rounded-full bg-white/25" style={{ height: `${Math.max(4, p * 86)}%` }} />)}
          {!peaks && <div className="clip-shimmer h-full w-full" />}
        </div>
        {/* kept ranges bright, everything else dimmed */}
        <div className="absolute inset-0 bg-black/60" />
        {keep.map((r, i) => <div key={i} className="absolute inset-y-0 border-y-2 border-[#BEF25E]/80 bg-[#BEF25E]/10 mix-blend-screen" style={{ left: x(r.s), width: `calc(${x(r.e)} - ${x(r.s)})` }} />)}
        {/* section starts */}
        {secs.slice(1).map((s) => <div key={s.i} className="absolute inset-y-0 w-[2px] bg-white/70" style={{ left: x(toSource(keep, s.at)) }} />)}
        {/* trim handles */}
        {[["s", trim.s], ["e", trim.e]].map(([k, v]) => (
          <div key={k} data-handle={k} onPointerDown={(e) => { e.stopPropagation(); setDrag(k); }} role="slider" aria-label={k === "s" ? "Clip start" : "Clip end"} aria-valuenow={Math.round(v)} tabIndex={0}
            onKeyDown={(e) => { const d = e.key === "ArrowLeft" ? -0.25 : e.key === "ArrowRight" ? 0.25 : 0; if (d) onTrim(k === "s" ? { s: Math.max(0, Math.min(trim.e - 3, trim.s + d)), e: trim.e } : { s: trim.s, e: Math.min(duration, Math.max(trim.s + 3, trim.e + d)) }); }}
            className="absolute inset-y-0 z-10 w-3 cursor-ew-resize rounded-md bg-[#BEF25E] shadow-[0_0_12px_rgba(190,242,94,.6)]" style={{ left: `calc(${x(v)} - 6px)` }}>
            <div data-handle={k} className="absolute left-1/2 top-1/2 h-6 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded bg-black/60" />
          </div>
        ))}
        {/* playhead */}
        <div className="pointer-events-none absolute inset-y-0 z-20 w-[2px] bg-white shadow-[0_0_8px_#fff]" style={{ left: x(nowSrc) }} />
      </div>
      <div className={`${compact ? "mt-1" : "mt-1.5"} flex justify-between text-[11px] font-medium tabular-nums text-white/40`}><span>0:00</span><span>Clip {fmt(trim.s)} – {fmt(trim.e)} · {fmt(len)} long</span><span>{fmt(duration)}</span></div>
    </div>
  );
}

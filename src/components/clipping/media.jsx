// CLIPPING STUDIO, VIDEOS EVERYWHERE (owner 2026-12-09, r8): customers SEE what they get before they choose anything.
//   ExampleVideo   the big "This is what you'll get" example on the generate pages (follows the template + mode)
//   FindExample    what "Find best moments" does: a long stream turning into ranked 9:16 clips (our own gameplay loops)
//   CaptionSample  a caption style as a short animated sample (the words pop in, in that style's font and colours)
//   PopIn          replays a child's pop-in (the start card choice)
//   TipAnim        a tiny looping animation of each first-visit tip's step
// Everything is muted, poster first, plays only on screen and shares the play slots (ShowcaseVideo, ui.jsx).
import { useEffect, useMemo, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { GAMEPLAY } from "../../data/clipping";
import { POP_COLORS } from "../../../supabase/functions/_shared/clipping/captionStyle.js";
import { SHOWCASE, showcaseFiles } from "../../../supabase/functions/_shared/clipping/showcase.js";
import { ShowcaseVideo, useOnScreen } from "./ui";

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/** a counter that ticks every `ms` while the element is on screen (one timer per sample, stopped off screen) */
function useTick(ref, ms, n) {
  const on = useOnScreen(ref, 0.2);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!on || reduced()) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % n), ms);
    return () => clearInterval(t);
  }, [on, ms, n]);
  return i;
}

// ------------------------------------------------------------------ the example for the current choice
/**
 * the showcase entry that best matches a template + its options (mode, card style, layout, background)
 * opts: { redditMode, cardStyle, docLayout, gameplay }
 */
// eslint-disable-next-line react-refresh/only-export-components
export function pickExample(template, opts = {}) {
  const list = SHOWCASE.filter((s) => s.template === template);
  if (!list.length) return null;
  const score = (s) => {
    const r = s.recipe.options ?? {};
    return (opts.redditMode && (r.redditMode ?? "story") === opts.redditMode ? 8 : 0) + (opts.docLayout && (r.docLayout ?? "document") === opts.docLayout ? 8 : 0)
      + (opts.cardStyle && (r.cardStyle ?? "modern") === opts.cardStyle ? 4 : 0) + (opts.gameplay && r.gameplay === opts.gameplay ? 2 : 0) - s.sort / 100;
  };
  return [...list].sort((a, b) => score(b) - score(a))[0];
}

/** "This is what you'll get": the example of the chosen template / mode, big, muted, tap for sound */
export function ExampleVideo({ template, opts, compact = false, className = "" }) {
  const ex = useMemo(() => pickExample(template, opts), [template, opts?.redditMode, opts?.cardStyle, opts?.docLayout, opts?.gameplay]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sound, setSound] = useState(false);
  useEffect(() => { setSound(false); }, [ex?.id]);
  if (!ex) return null;
  const f = showcaseFiles(ex.id);
  const label = ex.title.replace(/^[^:]+:\s*/, "").replace(/^\w/, (c) => c.toUpperCase());
  return (
    <figure className={`clip-rise ${compact ? "flex items-center gap-3" : ""} ${className}`} data-testid="clip-example" data-example={ex.id}>
      <ShowcaseVideo key={ex.id} poster={f.poster} src={f.preview} soundSrc={f.web} sound={sound} auto
        className={compact ? "aspect-[9/16] w-[96px] shrink-0 rounded-[14px] ring-1 ring-white/10" : "mx-auto aspect-[9/16] w-[min(100%,calc((100dvh-250px)*0.5625))] rounded-[20px] ring-1 ring-white/10"}>
        <button type="button" onClick={() => setSound((s) => !s)} aria-label={sound ? "Mute the example" : "Play the example with sound"} title={sound ? "Mute" : "Sound on"}
          className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80">{sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
      </ShowcaseVideo>
      <figcaption className={compact ? "min-w-0" : "mt-2.5 text-center"}>
        <span className="block text-[12px] font-semibold uppercase tracking-[.08em] text-[#BEF25E]">This is what you'll get</span>
        <span className={`mt-0.5 block text-[13px] leading-[18px] text-white/60 ${compact ? "line-clamp-3" : "line-clamp-2"}`}>{label}</span>
      </figcaption>
    </figure>
  );
}

// ------------------------------------------------------------------ Find best moments
const loop = (i) => GAMEPLAY[i % GAMEPLAY.length];
/** a long 16:9 stream with a playhead, turning into three ranked 9:16 clips (all our own gameplay loops) */
export function FindExample({ className = "", small = false }) {
  const box = useRef(null);
  const i = useTick(box, 1400, 3);
  const clips = [[loop(1), 92, "0:41"], [loop(3), 88, "0:27"], [loop(0), 79, "0:58"]];
  return (
    <div ref={box} className={`flex items-center gap-3 ${className}`} data-testid="clip-find-example" aria-label="Example: a long stream turned into three ranked clips">
      <div className={`relative shrink-0 overflow-hidden rounded-[14px] ring-1 ring-white/10 ${small ? "w-[120px]" : "w-[min(46%,250px)]"}`}>
        <ShowcaseVideo poster={loop(2).thumb} src={loop(2).preview} auto className="aspect-video w-full" />
        <span className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-[#BEF25E] transition-[width] duration-[1300ms] ease-linear" style={{ width: `${(i + 1) * 33}%` }} /></span>
        <span className="absolute left-2 top-2 rounded-[6px] bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">2:41:07</span>
      </div>
      <svg width="18" height="18" viewBox="0 0 24 24" className="shrink-0 text-white/40" aria-hidden><path d="M5 12h13m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <div className="flex min-w-0 items-end gap-1.5">
        {clips.map(([g, s, d], k) => (
          <div key={g.id} className={`relative overflow-hidden rounded-[10px] ring-1 transition-all duration-500 ${k <= i ? "opacity-100 ring-[#BEF25E]/60" : "opacity-35 ring-white/10"} ${small ? "w-[34px]" : "w-[52px] sm:w-[60px]"}`}>
            <ShowcaseVideo poster={g.thumb} src={g.preview} auto={k <= i} className="aspect-[9/16] w-full" />
            <span className="absolute right-1 top-1 rounded-[4px] bg-black/75 px-1 text-[9px] font-bold leading-[13px] text-[#BEF25E]">{s}</span>
            {!small && <span className="absolute bottom-1 left-1 rounded-[4px] bg-black/70 px-1 text-[9px] font-semibold leading-[13px] text-white">{d}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ caption styles
const SAMPLE = { bold: [["THIS IS"], ["SO GOOD"]], yellow: [["SO", "GOOD", "RIGHT"]], big: [["NO"], ["WAY"]], pop: [["this is"], ["so", "good"]] };
const FONT = { pop: "ClipLilita, 'Lilita One', sans-serif" };
/**
 * one caption style as a moving sample over a still of our gameplay: the words come in like in the video.
 * accent = the brand kit's colour (the word that gets coloured), scale = its size.
 */
export function CaptionSample({ style = "pop", accent = null, scale = 1, className = "", bg = true }) {
  const box = useRef(null);
  const groups = SAMPLE[style] ?? SAMPLE.bold;
  const yellow = style === "yellow";
  const steps = yellow ? groups[0].length : groups.length;
  const i = useTick(box, yellow ? 520 : 720, steps);
  const words = yellow ? groups[0] : groups[i];
  const color = accent ?? (style === "pop" ? POP_COLORS[1] : style === "yellow" ? "#FFE500" : null);
  const size = { bold: 19, yellow: 17, big: 28, pop: 21 }[style] ?? 19;
  return (
    <span ref={box} className={`relative grid place-items-center overflow-hidden ${bg ? "bg-[url('/clipping/gameplay/first-person-parkour.jpg')] bg-cover bg-center" : ""} ${className}`} aria-hidden data-testid={`clip-capsample-${style}`}>
      {bg && <span className="absolute inset-0 bg-black/25" />}
      <span key={yellow ? "y" : i} className="relative px-1 text-center leading-none text-white" style={{ fontFamily: FONT[style] ?? "ClipAnton, Anton, Impact, sans-serif", fontSize: Math.round(size * scale), WebkitTextStroke: `${style === "big" ? 5 : 4}px #000`, paintOrder: "stroke fill", textShadow: style === "pop" ? "0 3px 0 rgba(0,0,0,.45)" : undefined, animation: reduced() ? undefined : `clipCapPop ${style === "big" ? ".26s" : ".2s"} cubic-bezier(.2,.8,.2,1) both` }}>
        {words.map((w, k) => {
          const on = yellow ? k === i : (style === "pop" && i === 1 && k === 1) || ((style === "bold" || style === "big") && accent && i === 1);
          return <span key={k} style={on && color ? { color } : undefined}>{k ? " " : ""}{w}</span>;
        })}
      </span>
    </span>
  );
}

// ------------------------------------------------------------------ the start card's pop-in
/** replays the child's pop-in every `every` ms while on screen (and at once when `replayKey` changes) */
export function PopIn({ children, every = 2800, replayKey = "", className = "" }) {
  const box = useRef(null);
  const i = useTick(box, every, 1000);
  return (
    <div ref={box} className={className}>
      <div key={`${replayKey}-${i}`} style={reduced() ? undefined : { animation: "clipCardPop .5s cubic-bezier(.2,.9,.25,1.2) both", transformOrigin: "50% 60%" }}>{children}</div>
    </div>
  );
}

// ------------------------------------------------------------------ the tips' little loops
/** a tiny looping animation of one first-visit tip (link, template, create, edit, export) */
export function TipAnim({ id }) {
  const box = useRef(null);
  const i = useTick(box, 700, 6);
  const W = "h-[64px] w-full overflow-hidden rounded-[8px] bg-[#18181B] p-2";
  if (id === "link") {
    const text = "twitch.tv/videos/2041".slice(0, Math.min(21, i * 5));
    return <div ref={box} className={W} aria-hidden><div className="flex h-full items-center gap-1.5 rounded-[6px] bg-white/10 px-2"><span className="min-w-0 flex-1 truncate font-mono text-[10px] text-white/85">{text}<span className="clip-pulse">|</span></span><span className={`rounded-[5px] px-1.5 py-1 text-[9px] font-semibold transition ${i >= 5 ? "scale-95 bg-[#BEF25E] text-black" : "bg-white text-black"}`}>Start</span></div></div>;
  }
  if (id === "story") {
    const text = "My neighbor kept stealing my packages, so I set a trap…".slice(0, Math.min(56, i * 11));
    return <div ref={box} className={W} aria-hidden><div className="h-full rounded-[6px] bg-white/10 px-2 py-1.5"><span className="block text-[9px] font-semibold text-white/50">Your story</span><span className="block truncate text-[10px] text-white/85">{text}<span className="clip-pulse">|</span></span></div></div>;
  }
  if (id === "template") {
    const at = i % 3;
    return <div ref={box} className={`${W} flex items-center gap-1.5`} aria-hidden>{[0, 1, 2].map((k) => <span key={k} className={`h-full flex-1 overflow-hidden rounded-[5px] ring-2 transition ${k === at ? "ring-[#BEF25E]" : "ring-transparent opacity-60"}`}><img src={loop(k).thumb} alt="" className="h-full w-full object-cover" /></span>)}</div>;
  }
  if (id === "create") {
    return <div ref={box} className={`${W} flex flex-col justify-between`} aria-hidden>{[["Video · 30 s", "3"], ["Captions", "Free"]].map(([a, b], k) => <span key={a} className={`flex justify-between text-[9px] transition-opacity ${i > k ? "opacity-100" : "opacity-25"}`}><span className="text-white/55">{a}</span><span className={b === "Free" ? "text-[#BEF25E]" : "text-white"}>{b}</span></span>)}<span className={`rounded-[5px] py-1 text-center text-[9px] font-semibold text-black transition ${i >= 4 ? "scale-95 bg-[#BEF25E]" : "bg-white"}`}>Create · 3 credits</span></div>;
  }
  if (id === "edit") {
    const style = ["pop", "bold", "big"][Math.floor(i / 2) % 3];
    return <div ref={box} className={`${W} flex items-center gap-2`} aria-hidden><CaptionSample style={style} className="h-full w-[36px] shrink-0 rounded-[5px]" /><span className="flex flex-1 flex-col gap-1">{["pop", "bold", "big"].map((s) => <span key={s} className={`rounded-[4px] px-1.5 py-0.5 text-[9px] font-semibold transition ${s === style ? "bg-white text-black" : "bg-white/10 text-white/60"}`}>{s === "pop" ? "Pop words" : s === "bold" ? "Bold white" : "Big centre"}</span>)}</span></div>;
  }
  // export
  const pct = Math.min(100, i * 25);
  return <div ref={box} className={`${W} flex flex-col justify-center gap-1.5`} aria-hidden><span className="flex justify-between text-[9px] text-white/70"><span>{pct < 100 ? "Exporting…" : "Ready · 1080p"}</span><span className="tabular-nums">{pct}%</span></span><span className="h-1.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-[#BEF25E] transition-[width] duration-500" style={{ width: `${pct}%` }} /></span></div>;
}

// CLIPPING STUDIO LOOK (owner 2026-12-07, round 2): the calm, roomy feel of the best clip tools (docs/opus-ui-notes.md):
// a near-black page (#0E1015), charcoal content (#1A1A1A), raised panels (#252525) with big radii (56 hero, 28 panels,
// 20 tiles, 16 inputs/buttons), white primary buttons, quiet 14px/500 labels, and Zyvo green (#BEF25E) where they use a
// warm glow: the background glow, scores, highlights and active states. Our own components, icons and words.
import { createElement, useEffect, useRef } from "react";
import { Loader2, X } from "lucide-react";

export const GREEN = "#BEF25E";
 
export const C = Object.freeze({ page: "#0E1015", content: "#1A1A1A", panel: "#252525", dialog: "#262626", line: "rgba(255,255,255,.08)" });

/** the keyframes + fonts the Clipping screens use (once per page) */
export function ClipStyles() {
  return (
    <style>{`
@font-face { font-family: "ClipAnton"; src: url("/clipping/fonts/Anton-Regular.ttf") format("truetype"); font-display: swap; }
@keyframes clipShimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
@keyframes clipRise { from { opacity: 0; transform: translateY(8px) scale(.99); } to { opacity: 1; transform: none; } }
@keyframes clipPulse { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
@keyframes clipGlow { 0%, 100% { opacity: .75; transform: translate3d(-50%, 0, 0) scale(1); } 50% { opacity: 1; transform: translate3d(-50%, -2%, 0) scale(1.06); } }
@keyframes clipPop { from { opacity: 0; transform: translateY(4px) scale(.97); } to { opacity: 1; transform: none; } }
.clip-rise { animation: clipRise .45s cubic-bezier(.2,.8,.2,1) both; }
.clip-pop { animation: clipPop .18s cubic-bezier(.2,.8,.2,1) both; }
.clip-shimmer { background: linear-gradient(90deg, rgba(255,255,255,.04) 0%, rgba(255,255,255,.1) 50%, rgba(255,255,255,.04) 100%); background-size: 200% 100%; animation: clipShimmer 1.6s linear infinite; }
.clip-pulse { animation: clipPulse 1.8s ease-in-out infinite; }
.clip-noise { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.05'/%3E%3C/svg%3E"); }
.clip-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.14) transparent; }
.clip-scroll::-webkit-scrollbar { width: 8px; height: 8px; } .clip-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,.14); border-radius: 99px; }
.clip-noscroll { scrollbar-width: none; } .clip-noscroll::-webkit-scrollbar { display: none; }
@media (prefers-reduced-motion: reduce) { .clip-rise, .clip-pop, .clip-shimmer, .clip-pulse, .clip-glow { animation: none !important; } }
`}</style>
  );
}

/** the soft green glow rising from the bottom of a big card (their warm glow, in Zyvo green) */
export function Glow({ className = "", strength = 1, at = "bottom" }) {
  const pos = at === "top" ? "top-[-55%]" : "bottom-[-62%]";
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${className}`}>
      <div className={`clip-glow absolute left-1/2 ${pos} h-[120%] w-[90%] rounded-full blur-3xl`} style={{ background: `radial-gradient(closest-side, rgba(190,242,94,${0.2 * strength}), rgba(190,242,94,${0.06 * strength}) 55%, transparent)`, animation: "clipGlow 9s ease-in-out infinite", transform: "translate3d(-50%,0,0)" }} />
      <div className="clip-noise absolute inset-0 opacity-70" />
    </div>
  );
}
/** (kept name) the hero glow */
export const Aurora = ({ className = "" }) => <Glow className={className} />;

/** a raised panel (#252525, radius 28) */
export const Panel = ({ className = "", children, ...p }) => (
  <div className={`rounded-[28px] bg-[#252525] ${className}`} {...p}>{children}</div>
);
/** a glass tile (white 5%, radius 20, soft inner shadow; hover white 10%) */
export const Tile = ({ className = "", children, as = "div", ...p }) => createElement(as, { className: `rounded-[20px] bg-white/[0.05] shadow-[inset_0_2px_20px_rgba(68,68,68,.3)] ${className}`, ...p }, children);

/** a quiet section label: 14px/500, white 50% (sentence case) */
export const Label = ({ children, hint, className = "" }) => (
  <div className={`mb-2 flex items-baseline justify-between gap-3 ${className}`}>
    <span className="text-[14px] font-medium text-white/55">{children}</span>
    {hint && <span className="text-[13px] text-white/40">{hint}</span>}
  </div>
);

/** THE white button (one main action per screen) */
export function Primary({ children, busy = false, disabled = false, className = "", icon = null, ...p }) {
  const Icon = icon;
  return (
    <button type="button" disabled={disabled || busy} {...p}
      className={`relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[16px] bg-white px-6 py-3 text-[16px] font-semibold text-black shadow-[0_1px_3px_rgba(0,0,0,.1)] transition hover:bg-white/90 hover:shadow-[0_0_28px_rgba(190,242,94,.25)] active:scale-[0.985] disabled:cursor-not-allowed disabled:bg-white/25 disabled:text-white/50 disabled:shadow-none ${className}`}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}
/** a dark chip button (white 8%, radius 10) */
export const Ghost = ({ children, className = "", active = false, ...p }) => (
  <button type="button" {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[14px] font-medium transition disabled:opacity-40 ${active ? "bg-[#BEF25E] text-black" : "bg-white/[0.08] text-white/80 hover:bg-white/[0.14] hover:text-white"} ${className}`}>{children}</button>
);
/** a round icon button */
export const IconBtn = ({ children, label, className = "", active = false, ...p }) => (
  <button type="button" aria-label={label} title={label} {...p} className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] transition disabled:opacity-30 ${active ? "bg-[#BEF25E] text-black" : "text-white/70 hover:bg-white/[0.08] hover:text-white"} ${className}`}>{children}</button>
);

/** a segmented control: options [{ id, label }] */
export function Seg({ value, onChange, options, className = "", small = false }) {
  return (
    <div className={`inline-flex flex-wrap gap-1 rounded-[12px] bg-black/30 p-1 ${className}`} role="radiogroup">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} title={o.hint}
          className={`rounded-[9px] ${small ? "px-2.5 py-1 text-[12px]" : "px-3 py-1.5 text-[13px]"} font-medium transition ${value === o.id ? "bg-white text-black" : "text-white/65 hover:bg-white/[0.06] hover:text-white"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Toggle = ({ on, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="inline-flex items-center gap-2.5 text-[14px] font-medium text-white/85">
    <span className={`relative h-5 w-9 rounded-full transition ${on ? "bg-[#BEF25E]" : "bg-white/15"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full shadow transition-all ${on ? "left-[18px] bg-black" : "left-0.5 bg-white"}`} /></span>
    {label}
  </button>
);

/** a dialog: dark (#262626), radius 24, black 80% overlay; Esc / outside click closes */
export function Modal({ title, sub, onClose, children, width = 640, className = "" }) {
  const box = useRef(null);
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", k);
    box.current?.querySelector("input,textarea,button")?.focus?.();
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/80 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }} role="presentation">
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className={`clip-pop relative max-h-[92vh] w-full overflow-y-auto rounded-[24px] border border-[#27272A] bg-[#262626] p-6 pt-8 shadow-2xl clip-scroll ${className}`} style={{ maxWidth: width }}>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
        {title && <h2 className="pr-8 text-[18px] font-semibold leading-[22px] text-white">{title}</h2>}
        {sub && <p className="mt-2 text-[14px] leading-[22px] text-white/50">{sub}</p>}
        <div className={title || sub ? "mt-5" : ""}>{children}</div>
      </div>
    </div>
  );
}

/**
 * A FIRST-VISIT TIP: a small white card next to the thing it explains (their "Got it" popups). Put it inside a
 * `relative` wrapper; side = where the card sits relative to the target. step/of = "2 of 5".
 */
export function TipCard({ title, children, onDone, side = "bottom", align = "start", step, of, cta = "Got it", className = "" }) {
  const pos = { bottom: "top-[calc(100%+12px)]", top: "bottom-[calc(100%+12px)]", left: "right-[calc(100%+12px)] top-0", right: "left-[calc(100%+12px)] top-0" }[side];
  const al = side === "bottom" || side === "top" ? (align === "end" ? "right-0" : align === "center" ? "left-1/2 -translate-x-1/2" : "left-0") : "";
  const arrow = { bottom: "-top-1.5 left-6", top: "-bottom-1.5 left-6", left: "-right-1.5 top-5", right: "-left-1.5 top-5" }[side];
  return (
    <div role="dialog" aria-label={title} className={`clip-pop absolute z-[80] w-[300px] max-w-[86vw] rounded-[10px] bg-[#FAFAFA] p-3.5 text-left text-[#18181B] shadow-[0_12px_40px_rgba(0,0,0,.45)] ${pos} ${al} ${className}`} data-testid="clip-tip">
      <span aria-hidden className={`absolute h-3 w-3 rotate-45 bg-[#FAFAFA] ${arrow}`} />
      <div className="relative">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[14px] font-semibold leading-5">{title}</p>
          {step && <span className="shrink-0 rounded-full bg-black/[0.06] px-2 py-0.5 text-[11px] font-semibold text-black/55">{step} of {of}</span>}
        </div>
        <div className="mt-1 text-[13px] font-medium leading-[18px] text-black/65">{children}</div>
        <div className="mt-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-black/40"><span className="h-1.5 w-1.5 rounded-full bg-[#7FB01F]" />Clipping Studio</span>
          <button type="button" onClick={onDone} className="h-8 rounded-[6px] bg-[#27272A] px-3 text-[12px] font-medium text-white hover:bg-black">{cta}</button>
        </div>
      </div>
    </div>
  );
}

/** the virality score as a big green number (their score style) */
export function ScoreNum({ score, className = "" }) {
  const color = score >= 75 ? GREEN : score >= 55 ? "#FDE68A" : "#FCA5A5";
  return <span className={`text-[24px] font-bold leading-8 tabular-nums ${className}`} style={{ color }} aria-label={`Virality score ${score} out of 100`}>{score}</span>;
}

/** the virality score: a ring (0-100), green when strong */
export function ScoreRing({ score, size = 44 }) {
  const r = size / 2 - 4, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, score)) / 100;
  const color = score >= 75 ? GREEN : score >= 55 ? "#FDE68A" : "#FCA5A5";
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-label={`Virality score ${score} out of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.12)" strokeWidth="4" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="4" fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - p)} strokeLinecap="round" style={{ transition: "stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)" }} />
      </svg>
      <span className="absolute text-[13px] font-bold tabular-nums text-white">{score}</span>
    </div>
  );
}

/** hook / share / story / emotion (each out of 25) as letter grades + bars */
export function ScoreBars({ scores }) {
  const grade = (v) => (v >= 23 ? "A+" : v >= 21 ? "A" : v >= 19 ? "A-" : v >= 17 ? "B+" : v >= 15 ? "B" : v >= 12 ? "C" : "D");
  const rows = [["Hook", scores.hook], ["Shareability", scores.share], ["Story", scores.story], ["Emotion", scores.emotion]];
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
      {rows.map(([k, v]) => (
        <div key={k}>
          <div className="flex justify-between text-[12px] font-medium text-white/50"><span>{k}</span><span className="font-semibold tabular-nums text-[#BEF25E]">{grade(v)}</span></div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#BEF25E]" style={{ width: `${(v / 25) * 100}%`, transition: "width .8s cubic-bezier(.2,.8,.2,1)" }} /></div>
        </div>
      ))}
    </div>
  );
}

export const ErrorLine = ({ children }) => (children ? <p role="alert" className="mt-3 rounded-[14px] bg-red-500/10 px-4 py-2.5 text-[14px] font-medium text-red-200">{children}</p> : null);

// eslint-disable-next-line react-refresh/only-export-components
export const fmt = (s) => { const t = Math.max(0, Math.floor(Number(s) || 0)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };

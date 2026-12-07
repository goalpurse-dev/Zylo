// CLIPPING STUDIO v2 LOOK (owner 2026-12-07): "magical and clean", in the spirit of the best clip editors: a black
// background, dark grey rounded panels, white pill primary buttons, Zyvo green (#BEF25E) for highlighted words and active
// states, big clear labels, high contrast. Every Clipping screen (finder, folders, results, editor) uses these pieces.
import { Loader2, Sparkles } from "lucide-react";

export const GREEN = "#BEF25E";

/** the keyframes the Clipping screens use (once per page) */
export function ClipStyles() {
  return (
    <style>{`
@font-face { font-family: "ClipAnton"; src: url("/clipping/fonts/Anton-Regular.ttf") format("truetype"); font-display: swap; }
@keyframes clipAurora { 0% { transform: translate3d(-8%, -6%, 0) rotate(0deg) scale(1); } 50% { transform: translate3d(6%, 4%, 0) rotate(160deg) scale(1.15); } 100% { transform: translate3d(-8%, -6%, 0) rotate(360deg) scale(1); } }
@keyframes clipShimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
@keyframes clipRise { from { opacity: 0; transform: translateY(10px) scale(.985); } to { opacity: 1; transform: none; } }
@keyframes clipPulse { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
@keyframes clipSpark { 0% { transform: scale(.6) rotate(0); opacity: 0; } 40% { opacity: 1; } 100% { transform: scale(1.2) rotate(90deg); opacity: 0; } }
.clip-rise { animation: clipRise .5s cubic-bezier(.2,.8,.2,1) both; }
.clip-shimmer { background: linear-gradient(90deg, rgba(255,255,255,.04) 0%, rgba(255,255,255,.12) 50%, rgba(255,255,255,.04) 100%); background-size: 200% 100%; animation: clipShimmer 1.6s linear infinite; }
.clip-pulse { animation: clipPulse 1.8s ease-in-out infinite; }
.clip-scroll::-webkit-scrollbar { width: 8px; height: 8px; } .clip-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,.12); border-radius: 99px; }
@media (prefers-reduced-motion: reduce) { .clip-rise, .clip-shimmer, .clip-pulse, .clip-aurora { animation: none !important; } }
`}</style>
  );
}

/** a slow, soft green/violet glow behind a hero (pure CSS, no images) */
export function Aurora({ className = "" }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${className}`}>
      <div className="clip-aurora absolute -left-1/4 -top-1/2 h-[160%] w-[90%] rounded-full opacity-[0.22] blur-3xl" style={{ background: `radial-gradient(closest-side, ${GREEN}, transparent)`, animation: "clipAurora 22s linear infinite" }} />
      <div className="clip-aurora absolute -right-1/4 -bottom-1/2 h-[150%] w-[80%] rounded-full opacity-[0.16] blur-3xl" style={{ background: "radial-gradient(closest-side, #8B5CF6, transparent)", animation: "clipAurora 28s linear infinite reverse" }} />
    </div>
  );
}

export const Panel = ({ className = "", children, ...p }) => (
  <div className={`rounded-[22px] border border-white/[0.07] bg-[#141414] ${className}`} {...p}>{children}</div>
);

export const Label = ({ children, hint, className = "" }) => (
  <div className={`mb-2 flex items-baseline justify-between gap-3 ${className}`}>
    <span className="text-[13px] font-bold uppercase tracking-[0.08em] text-white/55">{children}</span>
    {hint && <span className="text-[12px] text-white/40">{hint}</span>}
  </div>
);

/** the white pill (one per screen: the main action) */
export function Primary({ children, busy = false, disabled = false, className = "", icon = true, ...p }) {
  return (
    <button type="button" disabled={disabled || busy} {...p}
      className={`group relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white px-6 py-3 text-[15px] font-extrabold text-black shadow-[0_0_0_0_rgba(190,242,94,0)] transition hover:shadow-[0_0_32px_4px_rgba(190,242,94,0.28)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:shadow-none ${className}`}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : icon ? <Sparkles className="h-4 w-4 transition group-hover:rotate-12" /> : null}
      {children}
    </button>
  );
}
export const Ghost = ({ children, className = "", active = false, ...p }) => (
  <button type="button" {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold transition disabled:opacity-40 ${active ? "bg-[#BEF25E] text-black" : "bg-white/[0.07] text-white/85 hover:bg-white/[0.13] hover:text-white"} ${className}`}>{children}</button>
);

/** a segmented control: options [{ id, label }] */
export function Seg({ value, onChange, options, className = "", small = false }) {
  return (
    <div className={`inline-flex flex-wrap gap-1 rounded-full bg-white/[0.05] p-1 ${className}`} role="radiogroup">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} title={o.hint}
          className={`rounded-full ${small ? "px-2.5 py-1 text-[12px]" : "px-3.5 py-1.5 text-[13px]"} font-bold transition ${value === o.id ? "bg-white text-black" : "text-white/65 hover:text-white"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Toggle = ({ on, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="inline-flex items-center gap-2.5 text-[14px] font-semibold text-white/85">
    <span className={`relative h-6 w-11 rounded-full transition ${on ? "bg-[#BEF25E]" : "bg-white/15"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px] bg-black" : "left-0.5"}`} /></span>
    {label}
  </button>
);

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
      <span className="absolute text-[13px] font-black tabular-nums text-white">{score}</span>
    </div>
  );
}

/** hook / share / story / emotion, each out of 25 */
export function ScoreBars({ scores }) {
  const rows = [["Hook", scores.hook], ["Shareability", scores.share], ["Story", scores.story], ["Emotion", scores.emotion]];
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
      {rows.map(([k, v]) => (
        <div key={k}>
          <div className="flex justify-between text-[11px] font-semibold text-white/50"><span>{k}</span><span className="tabular-nums text-white/75">{v}/25</span></div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#BEF25E]" style={{ width: `${(v / 25) * 100}%`, transition: "width .8s cubic-bezier(.2,.8,.2,1)" }} /></div>
        </div>
      ))}
    </div>
  );
}

export const ErrorLine = ({ children }) => (children ? <p role="alert" className="mt-3 rounded-2xl bg-red-500/10 px-4 py-2.5 text-[14px] font-medium text-red-200">{children}</p> : null);

// eslint-disable-next-line react-refresh/only-export-components
export const fmt = (s) => { const t = Math.max(0, Math.floor(Number(s) || 0)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };

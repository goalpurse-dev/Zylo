// The creator hub's building blocks (owner's design of 2026-12-24, dark version): the step bar on top, buttons, the
// choice chips and the example videos. Colours: panel #141416, raise #1f1f23, line #29292e, muted #a3a3ad, lime #bff264.
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ChevronLeft, Loader2, Play, Volume2, VolumeX } from "lucide-react";

export const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bff264] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0c0d]";
export const MUTED = "text-[#a3a3ad]";
const cx = (...a) => a.filter(Boolean).join(" ");

const STEPS = [["template", "Template"], ["settings", "Settings"], ["preview", "Preview"]];
/** the frame of every hub page: back arrow + the three steps (a phone shows only the current one) + the credits */
const BarSlot = createContext(null);
export function Frame({ step = null, back = null, credits = null, children }) {
  const [slot, setSlot] = useState(null);
  const at = STEPS.findIndex(([id]) => id === step);
  return (
    <div className="flex min-h-full w-full flex-col bg-[#0c0c0d] pb-[calc(78px+env(safe-area-inset-bottom))] lg:pb-0 text-[15px] leading-[1.45] text-[#f4f4f5]" data-testid={`hub-${step ?? "home"}`}>
      {step && (
        <div className="flex h-[60px] shrink-0 items-center gap-3 border-b border-[#29292e] px-5 lg:px-8">
          {back && <Link to={back} aria-label="Back" className={cx("-ml-2 grid h-11 w-11 place-items-center rounded-lg hover:bg-[#1f1f23]", RING)}><ChevronLeft className="h-5 w-5" aria-hidden="true" /></Link>}
          <ol className="hidden items-center gap-6 sm:flex" aria-label="Steps">
            {STEPS.map(([id, name], i) => <li key={id} aria-current={i === at ? "step" : undefined} className={i === at ? "font-semibold" : MUTED}>{name}</li>)}
          </ol>
          <p className="sm:hidden"><span className="font-semibold">{STEPS[at]?.[1] ?? "Your video"}</span>{at >= 0 && <span className={MUTED}> {at + 1} of 3</span>}</p>
          {credits != null && <p className={cx("ml-auto tabular-nums", MUTED)}>{credits.toLocaleString("en-US")} credits</p>}
        </div>
      )}
      <BarSlot.Provider value={slot}><div className="flex min-h-0 flex-1 flex-col">{children}</div></BarSlot.Provider>
      {/* sticky, not fixed: it keeps its own place at the end of the page, so it can never cover the last item. On a phone
          and tablet it stops above the bottom nav (78 px + the iPhone's safe area) */}
      <div ref={setSlot} className="sticky bottom-[calc(78px+env(safe-area-inset-bottom))] z-20 lg:bottom-0" />
    </div>
  );
}

const TYPING = "textarea, input:not([type=radio]):not([type=checkbox])";
/** the page's main button, always in view at the bottom while the page scrolls behind it */
export function Bar({ children, className = "" }) {
  const slot = useContext(BarSlot);
  // a touch keyboard is up: the bar goes back to its place at the end of the page, so it never lands on the text field
  useEffect(() => {
    if (!slot) return undefined;
    const check = () => { slot.style.position = document.activeElement?.matches?.(TYPING) && window.matchMedia("(pointer: coarse)").matches ? "static" : ""; };
    const later = () => setTimeout(check, 150); // after a tap on the button itself has landed
    document.addEventListener("focusin", check); document.addEventListener("focusout", later);
    return () => { document.removeEventListener("focusin", check); document.removeEventListener("focusout", later); slot.style.position = ""; };
  }, [slot]);
  return slot ? createPortal(<div data-testid="hub-bar-main" className={cx("border-t border-[#29292e] bg-[#0c0c0d] px-5 py-3 lg:px-8", className)}>{children}</div>, slot) : null;
}
const BTN = "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] px-5 text-center text-[15px] font-semibold transition-colors disabled:cursor-default motion-reduce:transition-none";
const LOOK = { lime: "bg-[#bff264] text-[#111408] enabled:hover:bg-[#cdf785] disabled:opacity-60", quiet: "border border-[#29292e] text-[#ededf0] enabled:hover:bg-[#1f1f23] disabled:opacity-50", text: "min-h-[44px] px-2 text-[#a3a3ad] enabled:hover:text-white" };
export function Button({ look = "lime", busy = false, full = false, className = "", children, disabled, ...rest }) {
  return <button type="button" disabled={disabled || busy} aria-busy={busy || undefined} className={cx(BTN, LOOK[look], full && "w-full", RING, className)} {...rest}>{busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}{children}</button>;
}
export function LinkButton({ look = "lime", full = false, className = "", ...rest }) {
  return <Link className={cx(BTN, LOOK[look].replaceAll("enabled:", ""), full && "w-full", RING, className)} {...rest} />;
}
export const TextButton = ({ className = "", ...rest }) => <button type="button" className={cx("-my-3 min-h-[44px] rounded text-[14px] font-semibold text-[#ededf0] underline underline-offset-4 hover:text-white", RING, className)} {...rest} />;

/** a titled part of the settings; action: a small text button on the right */
export function Field({ label, htmlFor, hint, action, children }) {
  return (
    <section className="mt-7">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        {htmlFor ? <label htmlFor={htmlFor} className="font-semibold">{label}</label> : <h2 className="font-semibold">{label}</h2>}
        {action}
      </div>
      {children}
      {hint && <p className={cx("mt-2 text-[13.5px]", MUTED)}>{hint}</p>}
    </section>
  );
}

const COLS = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5" };
/** one choice of a list, as real radio buttons: Tab goes to the picked one, the arrow keys move between them */
export function Choices({ label, value, onChange, options, cols = 2, disabled = false, left = false }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cx("grid gap-2", COLS[cols])}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <label key={o.value} className={cx("relative flex min-h-[44px] cursor-pointer items-center rounded-[10px] border px-3 py-2.5 leading-snug transition-colors motion-reduce:transition-none", left ? "gap-3 text-left" : "justify-center text-center",
            on ? "border-[#ededf0] bg-[#1f1f23] font-semibold text-white" : cx("border-[#29292e] hover:bg-[#141416]", MUTED), (disabled || o.disabled) && "pointer-events-none opacity-50",
            "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#bff264] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[#0c0c0d]")}>
            <input type="radio" name={name} value={String(o.value)} checked={on} disabled={disabled || o.disabled} onChange={() => onChange(o.value)} className="absolute inset-0 cursor-pointer opacity-0" />
            {o.img && <img src={o.img} alt="" width="36" height="48" loading="lazy" className="h-12 w-9 shrink-0 rounded-md object-cover" />}
            <span className="min-w-0">{o.label}{o.sub && <span className={cx("block text-[13px] font-normal", MUTED)}>{o.sub}</span>}</span>
          </label>
        );
      })}
    </div>
  );
}
export const INPUT = cx("block w-full rounded-[10px] border border-[#29292e] bg-[#141416] px-3.5 py-3 text-[16px] text-[#f4f4f5] placeholder:text-[#8a8a94] disabled:opacity-60", RING);
/** a text box with its counter once the end comes near */
export function Text({ id, value, onChange, max, rows = 3, ...rest }) {
  const Tag = rows > 1 ? "textarea" : "input";
  return (
    <>
      <Tag id={id} value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} className={INPUT} {...(rows > 1 ? { rows } : { type: "text" })} {...rest} />
      {value.length > max * 0.8 && <p className={cx("mt-1 text-right text-[13px] tabular-nums", MUTED)}>{value.length} / {max}</p>}
    </>
  );
}
export function Select({ id, value, onChange, options, disabled }) {
  return <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={cx(INPUT, "min-h-[46px] [color-scheme:dark]")}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
}

const calm = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const thrifty = () => typeof navigator !== "undefined" && (navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType ?? ""));
/** a silent example that moves while it is on screen; the picture shows first (and stays on slow or saving connections) */
export function Loop({ clip, poster, alt = "", className = "" }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !clip || calm() || thrifty() || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [clip]);
  return (
    <span ref={ref} className={cx("relative block overflow-hidden bg-[#141416]", className)}>
      {poster && <img src={poster} alt={alt} loading="lazy" className="h-full w-full object-cover" />}
      {on && <video key={clip} src={clip} muted loop autoPlay playsInline preload="none" aria-hidden="true" tabIndex={-1} className="absolute inset-0 h-full w-full object-cover" />}
    </span>
  );
}
/** a video with sound: a big play button, then the browser's own controls */
export function Player({ src, poster, label, autoPlay = false, loop = false, className = "", onError }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(autoPlay);
  const toggle = () => { const v = ref.current; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause(); };
  return (
    <div className={cx("relative overflow-hidden rounded-[14px] bg-[#141416] shadow-[0_0_0_1px_#29292e]", className)}>
      <video ref={ref} src={src} poster={poster ?? undefined} playsInline preload="metadata" autoPlay={autoPlay && !calm()} muted={muted} loop={loop} aria-label={label} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={onError} className="h-full w-full object-cover" />
      <button type="button" onClick={toggle} aria-label={playing ? `Pause ${label}` : `Play ${label}`} className="absolute inset-0 grid place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#bff264]">
        {!playing && <span className="grid h-14 w-14 place-items-center rounded-full bg-black/65"><Play className="ml-0.5 h-6 w-6 fill-white text-white" aria-hidden="true" /></span>}
      </button>
      <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Turn sound on" : "Turn sound off"} className={cx("absolute bottom-2.5 right-2.5 grid h-11 w-11 place-items-center rounded-full bg-black/65 text-white", RING)}>
        {muted ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
      </button>
    </div>
  );
}

export function Notice({ title, children, actions, tone = "plain", testId }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} data-testid={testId} className={cx("rounded-[14px] border bg-[#141416] p-5", tone === "bad" ? "border-[#7a3b3b]" : "border-[#29292e]")}>
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {children && <div className={cx("mt-1.5", MUTED)}>{children}</div>}
      {actions && <div className="mt-4 flex flex-wrap gap-2.5">{actions}</div>}
    </div>
  );
}
export const Waiting = ({ label = "Loading" }) => <div className="grid min-h-[50vh] place-items-center" role="status"><Loader2 className="h-6 w-6 animate-spin text-[#a3a3ad] motion-reduce:animate-none" aria-hidden="true" /><span className="sr-only">{label}</span></div>;
export const Offline = ({ onRetry }) => <div className="mx-auto max-w-[560px] px-5 py-14"><Notice tone="bad" title="We can't reach Zyvo right now" actions={<Button look="quiet" onClick={onRetry}>Try again</Button>}>Your choices are kept. We keep trying by ourselves.</Notice></div>;

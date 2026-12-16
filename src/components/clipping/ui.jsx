// CLIPPING STUDIO LOOK (owner 2026-12-07, round 2): the calm, roomy feel of the best clip tools (docs/opus-ui-notes.md):
// a near-black page (#0E1015), charcoal content (#1A1A1A), raised panels (#252525) with big radii (56 hero, 28 panels,
// 20 tiles, 16 inputs/buttons), white primary buttons, quiet 14px/500 labels, and Zyvo green (#BEF25E) where they use a
// warm glow: the background glow, scores, highlights and active states. Our own components, icons and words.
import { createElement, forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Loader2, X } from "lucide-react";

export const GREEN = "#BEF25E";
 
export const C = Object.freeze({ page: "#0E1015", content: "#1A1A1A", panel: "#252525", dialog: "#262626", line: "rgba(255,255,255,.08)" });

/** the keyframes + fonts the Clipping screens use (once per page) */
export function ClipStyles() {
  return (
    <style>{`
@font-face { font-family: "ClipAnton"; src: url("/clipping/fonts/Anton-Regular.ttf") format("truetype"); font-display: swap; }
@font-face { font-family: "ClipLilita"; src: url("/clipping/fonts/LilitaOne-Regular.ttf") format("truetype"); font-display: swap; }
@keyframes clipCapPop { 0% { transform: scale(.78); } 55% { transform: scale(1.1); } 100% { transform: scale(1); } }
@keyframes clipShimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
@keyframes clipRise { from { opacity: 0; transform: translateY(8px) scale(.99); } to { opacity: 1; transform: none; } }
@keyframes clipPulse { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
@keyframes clipGlow { 0%, 100% { opacity: .75; transform: translate3d(-50%, 0, 0) scale(1); } 50% { opacity: 1; transform: translate3d(-50%, -2%, 0) scale(1.06); } }
@keyframes clipPop { from { opacity: 0; transform: translateY(4px) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes clipCardPop { 0% { opacity: 0; transform: scale(.55); } 60% { opacity: 1; transform: scale(1.06); } 100% { opacity: 1; transform: scale(1); } }
.clip-rise { animation: clipRise .45s cubic-bezier(.2,.8,.2,1) both; }
.clip-pop { animation: clipPop .18s cubic-bezier(.2,.8,.2,1) both; }
.clip-shimmer { background: linear-gradient(90deg, rgba(255,255,255,.04) 0%, rgba(255,255,255,.1) 50%, rgba(255,255,255,.04) 100%); background-size: 200% 100%; animation: clipShimmer 1.6s linear infinite; }
.clip-pulse { animation: clipPulse 1.8s ease-in-out infinite; }
@keyframes clipSweep { 0% { top: 100%; } 100% { top: -50%; } }
@keyframes clipDots { 0% { content: ""; } 25% { content: "."; } 50% { content: ".."; } 75% { content: "..."; } }
.clip-making-sweep { animation: clipSweep 2.6s ease-in-out infinite; }
.clip-dots::after { content: ""; display: inline-block; width: 1.2em; text-align: left; animation: clipDots 1.6s steps(1) infinite; }
.clip-noise { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.05'/%3E%3C/svg%3E"); }
.clip-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.14) transparent; }
.clip-scroll::-webkit-scrollbar { width: 8px; height: 8px; } .clip-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,.14); border-radius: 99px; }
.clip-noscroll { scrollbar-width: none; } .clip-noscroll::-webkit-scrollbar { display: none; }
@media (prefers-reduced-motion: reduce) { .clip-rise, .clip-pop, .clip-shimmer, .clip-pulse, .clip-glow, .clip-making-sweep, .clip-dots::after { animation: none !important; } }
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

/**
 * a dialog: dark (#262626), radius 24, black 80% overlay; Esc / outside click closes.
 * (r8) drawn in a portal on top of everything, centred and never taller than the screen: the title stays at the top, the
 * body scrolls inside, `footer` (the main buttons) stays at the bottom. On a phone it is a sheet from the bottom.
 */
export function Modal({ title, sub, onClose, children, footer = null, width = 640, className = "" }) {
  const box = useRef(null);
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", k);
    closePopovers();
    box.current?.querySelector("input,textarea,button:not([aria-label=Close])")?.focus?.({ preventScroll: true });
    const html = document.documentElement, was = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); html.style.overflow = was; };
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[500] flex items-end justify-center bg-black/80 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }} role="presentation" data-testid="clip-modal-backdrop">
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className={`clip-pop relative flex max-h-[calc(100dvh-10px)] w-full flex-col overflow-hidden rounded-t-[24px] border border-[#27272A] bg-[#262626] shadow-2xl sm:max-h-[calc(100dvh-32px)] sm:rounded-[24px] ${className}`} style={{ maxWidth: width }} data-testid="clip-modal">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
        {(title || sub) && (
          <div className="shrink-0 px-5 pb-4 pt-6 sm:px-6 sm:pt-7">
            {title && <h2 className="pr-9 text-[18px] font-semibold leading-[22px] text-white">{title}</h2>}
            {sub && <p className="mt-1.5 pr-4 text-[14px] leading-[21px] text-white/50">{sub}</p>}
          </div>
        )}
        <div className={`clip-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 ${footer ? "pb-4" : "pb-6"} ${title || sub ? "" : "pt-8"}`} data-testid="clip-modal-body">{children}</div>
        {footer && <div className="shrink-0 border-t border-white/[0.07] bg-[#262626] px-5 py-3.5 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ------------------------------------------------------------------ DROPDOWNS (r8)
// Every Clipping dropdown / popup menu: drawn in a portal ON TOP of everything (never under a card), placed under its
// button (or above when there's no room), only ONE open at a time (opening one closes the others), closed by a click
// outside it or Esc.
const POP_EVENT = "zyvo:clip-popover";
let popSeq = 0;
/** close every open Clipping dropdown (a dialog opening does this) */
// eslint-disable-next-line react-refresh/only-export-components
export const closePopovers = () => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(POP_EVENT, { detail: 0 })); };
/** [open, setOpen(bool), toggle()] for one dropdown; opening it closes all the others */
// eslint-disable-next-line react-refresh/only-export-components
export function usePopover() {
  const [id] = useState(() => ++popSeq);
  const [open, setOpenState] = useState(false);
  useEffect(() => {
    const f = (e) => { if (e.detail !== id) setOpenState(false); };
    window.addEventListener(POP_EVENT, f);
    return () => window.removeEventListener(POP_EVENT, f);
  }, [id]);
  const setOpen = useCallback((v) => {
    if (v) window.dispatchEvent(new CustomEvent(POP_EVENT, { detail: id }));
    setOpenState(Boolean(v));
  }, [id]);
  const toggle = useCallback(() => setOpenState((o) => { if (!o) queueMicrotask(() => window.dispatchEvent(new CustomEvent(POP_EVENT, { detail: id }))); return !o; }), [id]);
  return [open, setOpen, toggle];
}
/** the dropdown panel itself (anchor = a ref to its button) */
export function Popover({ anchor, open, onClose, children, align = "start", width, minWidth, className = "", role = "menu", testid }) {
  const box = useRef(null);
  const [pos, setPos] = useState(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    if (!open) { setPos(null); return undefined; }
    const onClose = () => closeRef.current?.();
    let raf = 0, last = "";
    const place = () => {
      const a = anchor?.current;
      if (a && box.current) {
        const r = a.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
        const w = box.current.offsetWidth, h = box.current.scrollHeight;
        const left = Math.max(8, Math.min(vw - w - 8, align === "end" ? r.right - w : r.left));
        const below = vh - r.bottom - 16, above = r.top - 16;
        const up = h > below && above > below;
        const maxH = Math.max(140, up ? above : below);
        const top = up ? Math.max(8, r.top - 8 - Math.min(h, maxH)) : r.bottom + 8;
        const key = [left, top, maxH, r.width].map(Math.round).join(",");
        if (key !== last) { last = key; setPos({ left, top, maxH, aw: r.width }); }
        // the button scrolled off screen: close
        if (r.bottom < 0 || r.top > vh) onClose?.();
      }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [open, anchor, align]);
  useEffect(() => {
    if (!open) return undefined;
    const onClose = () => closeRef.current?.();
    const down = (e) => { if (box.current?.contains(e.target) || anchor?.current?.contains(e.target)) return; onClose(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); anchor?.current?.focus?.({ preventScroll: true }); } };
    document.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key, true); };
  }, [open, anchor]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div ref={box} role={role} className={`clip-pop clip-scroll fixed z-[450] overflow-y-auto overscroll-contain rounded-[16px] border border-white/10 bg-[#1F1F1F] p-1.5 shadow-[0_18px_50px_rgba(0,0,0,.6)] ${className}`}
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, maxHeight: pos?.maxH, width, minWidth: minWidth === "anchor" ? pos?.aw : minWidth, visibility: pos ? "visible" : "hidden" }} data-testid={testid}>
      {children}
    </div>,
    document.body,
  );
}
/** a dropdown's button as a real button: a pill with a background, a border, hover + pressed states and a chevron */
export const PillButton = forwardRef(function PillButton({ label, value, open = false, icon = null, className = "", children, ...p }, ref) {
  const Icon = icon;
  return (
    <button ref={ref} type="button" aria-expanded={open} aria-haspopup="true" {...p}
      className={`inline-flex h-10 min-w-0 max-w-full shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[14px] font-medium shadow-[0_1px_2px_rgba(0,0,0,.25)] transition active:scale-[.97] ${open ? "border-white/45 bg-white/[0.16] text-white" : "border-white/[0.13] bg-white/[0.07] text-white/85 hover:border-white/30 hover:bg-white/[0.12] hover:text-white"} ${className}`}>
      {Icon && <Icon className="h-4 w-4 shrink-0 text-white/70" />}
      {label && <span className="shrink-0 text-white/55">{label}</span>}
      {value != null && <span className="min-w-0 truncate text-white">{value}</span>}
      {children}
      <ChevronDown className={`h-4 w-4 shrink-0 text-white/60 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
    </button>
  );
});
/** a dropdown option row (check on the chosen one) */
export const MenuOption = ({ active = false, onClick, children, role = "menuitemradio", className = "" }) => (
  <button type="button" role={role} aria-checked={role === "menuitemradio" ? active : undefined} aria-selected={role === "option" ? active : undefined} onClick={onClick}
    className={`flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 text-left text-[14px] transition ${active ? "bg-white/[0.06] text-white" : "text-white/85 hover:bg-white/[0.06]"} ${className}`}>
    <span className="min-w-0 flex-1">{children}</span>{active && <svg width="16" height="16" viewBox="0 0 24 24" className="shrink-0" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#BEF25E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
  </button>
);

/**
 * A FIRST-VISIT TIP attached to its target (anchor = a ref to the element it explains). Drawn in a portal at the
 * target's live position (re-measured every frame while open, so it stays attached on scroll, resize and layout
 * changes), with a green highlight ring on the target and an arrow pointing at the target's middle. side = the
 * preferred side; it flips when there is no room. Hidden while the target is off screen.
 */
// (owner 2026-12-09) the ring and the tip stay locked to the PART of the target you can really see: every frame, the
// target's box is cut by each scrolling parent and by any fixed / sticky bar on top of it (the site's top bar, banner,
// sidebar, phone bottom bar). Both stay inside that area, so they never draw over those bars; when the target is
// scrolled out of it they hide, and they come back when it scrolls back in.
function visibleArea(el, own) {
  const r = el.getBoundingClientRect();
  let c = { l: 0, t: 0, r: innerWidth, b: innerHeight };
  for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (/(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY)) { const q = n.getBoundingClientRect(); c = { l: Math.max(c.l, q.left), t: Math.max(c.t, q.top), r: Math.min(c.r, q.right), b: Math.min(c.b, q.bottom) }; }
  }
  // a fixed / sticky thing (not the target, not inside it, not our own tip) at this point: its box
  const coverAt = (x, y) => {
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null;
    for (const hit of document.elementsFromPoint(x, y)) {
      if (own?.contains(hit)) continue;
      if (el.contains(hit) || hit.contains(el)) return null;
      for (let n = hit; n && n !== document.body; n = n.parentElement) {
        if (n.contains(el)) return null;
        const pos = getComputedStyle(n).position;
        if (pos === "fixed" || pos === "sticky") return n.getBoundingClientRect();
      }
      return null;
    }
    return null;
  };
  const cx = Math.min(Math.max(r.left + r.width / 2, c.l + 1), c.r - 1), cy = Math.min(Math.max(r.top + r.height / 2, c.t + 1), c.b - 1);
  const top = coverAt(cx, Math.max(r.top, c.t) + 2); if (top) c.t = Math.max(c.t, top.bottom);
  const left = coverAt(Math.max(r.left, c.l) + 2, cy); if (left) c.l = Math.max(c.l, left.right);
  const bottom = coverAt(cx, Math.min(r.bottom, c.b) - 2); if (bottom) c.b = Math.min(c.b, bottom.top);
  const v = { left: Math.max(r.left, c.l), top: Math.max(r.top, c.t), right: Math.min(r.right, c.r), bottom: Math.min(r.bottom, c.b) };
  return { r, c, v: { left: v.left, top: v.top, width: Math.max(0, v.right - v.left), height: Math.max(0, v.bottom - v.top) } };
}

export function TipCard({ anchor, title, children, onDone, side = "bottom", step, of, cta = "Got it", width = 300, media = null }) {
  const [box, setBox] = useState(null);
  const card = useRef(null);
  const wrap = useRef(null);
  useEffect(() => {
    let raf = 0, last = "";
    const tick = () => {
      const el = anchor?.current;
      if (el) {
        const { r, c, v } = visibleArea(el, wrap.current);
        const cs = getComputedStyle(el);
        const ch = card.current?.offsetHeight ?? 150;
        const key = [v.left, v.top, v.width, v.height, c.l, c.t, c.r, c.b, ch].map((n) => Math.round(n)).join(",");
        if (key !== last) { last = key; setBox({ ...v, fullH: r.height, clip: c, radius: cs.borderRadius, ch }); }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);
  if (!box || typeof document === "undefined") return null;
  const k = box.clip, gap = 14, w = Math.min(width, k.r - k.l - 24), ch = box.ch;
  // hidden while too little of the target is in view (under half of it, or under 60 px of a tall one)
  const off = box.height < Math.min(60, box.fullH * 0.5) || box.width < 28 || w < 160;
  const room = { bottom: k.b - (box.top + box.height), top: box.top - k.t, right: k.r - (box.left + box.width), left: box.left - k.l };
  const need = { bottom: ch + gap + 8, top: ch + gap + 8, right: w + gap + 8, left: w + gap + 8 };
  const order = [side, { bottom: "top", top: "bottom", left: "right", right: "left" }[side], "bottom", "top", "right", "left"];
  const s = order.find((q) => room[q] >= need[q]) ?? side;
  const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
  const clampX = (x) => Math.max(k.l + 12, Math.min(k.r - w - 12, x)), clampY = (y) => Math.max(k.t + 12, Math.min(k.b - ch - 12, y));
  const pos = s === "bottom" ? { left: clampX(cx - w / 2), top: clampY(box.top + box.height + gap) }
    : s === "top" ? { left: clampX(cx - w / 2), top: clampY(box.top - gap - ch) }
    : s === "right" ? { left: Math.min(box.left + box.width + gap, k.r - w - 12), top: clampY(cy - ch / 2) }
    : { left: Math.max(box.left - gap - w, k.l + 12), top: clampY(cy - ch / 2) };
  // the arrow sits on the card's edge facing the target, lined up with the target's middle
  const arrow = s === "bottom" || s === "top"
    ? { left: Math.max(14, Math.min(w - 26, cx - pos.left - 6)), [s === "bottom" ? "top" : "bottom"]: -6 }
    : { top: Math.max(14, Math.min(ch - 26, cy - pos.top - 6)), [s === "right" ? "left" : "right"]: -6 };
  return createPortal(
    <div ref={wrap} style={{ visibility: off ? "hidden" : "visible" }} data-testid="clip-tip-wrap" data-off={off ? "1" : "0"}>
      {/* the ring (and its glow) is cut to the visible area: never over the top bar or the sidebar */}
      <div aria-hidden className="pointer-events-none fixed z-[399] overflow-hidden" style={{ left: k.l, top: k.t, width: Math.max(0, k.r - k.l), height: Math.max(0, k.b - k.t) }}>
        <div className="absolute"
          style={{ left: box.left - k.l - 4, top: box.top - k.t - 4, width: box.width + 8, height: box.height + 8, borderRadius: `calc(${box.radius || "12px"} + 4px)`, boxShadow: "0 0 0 2px #BEF25E, 0 0 26px 4px rgba(190,242,94,.45)" }} data-testid="clip-tip-highlight" />
      </div>
      <div ref={card} role="dialog" aria-label={title} className="clip-pop fixed z-[400] rounded-[10px] bg-[#FAFAFA] p-3.5 text-left text-[#18181B] shadow-[0_12px_40px_rgba(0,0,0,.45)]" style={{ ...pos, width: w }} data-testid="clip-tip" data-side={s}>
        <span aria-hidden className="absolute h-3 w-3 rotate-45 bg-[#FAFAFA]" style={arrow} />
        <div className="relative">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[14px] font-semibold leading-5">{title}</p>
            {step && <span className="shrink-0 rounded-full bg-black/[0.06] px-2 py-0.5 text-[11px] font-semibold text-black/55">{step} of {of}</span>}
          </div>
          {media && <div className="mt-2" data-testid="clip-tip-media">{media}</div>}
          <div className="mt-1 text-[13px] font-medium leading-[18px] text-black/65">{children}</div>
          <div className="mt-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-black/40"><span className="h-1.5 w-1.5 rounded-full bg-[#7FB01F]" />Clipping Studio</span>
            <button type="button" onClick={onDone} className="h-8 rounded-[6px] bg-[#27272A] px-3 text-[12px] font-medium text-white hover:bg-black" data-testid="clip-tip-done">{cta}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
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

// ------------------------------------------------------------------ VIDEOS (r8: videos everywhere, still fast)
// At most MAX videos play at once (3 on a phone / tablet, 6 on a computer); the rest show their poster until a slot frees.
const isTouch = () => typeof window !== "undefined" && !window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
const slots = { max: 0, playing: new Set(), waiting: new Set() };
const maxPlaying = () => (slots.max ||= isTouch() ? 3 : 6);
const takeSlot = (k) => { if (slots.playing.has(k)) return true; if (slots.playing.size >= maxPlaying()) { slots.waiting.add(k); return false; } slots.playing.add(k); slots.waiting.delete(k); return true; };
const freeSlot = (k) => { slots.waiting.delete(k); if (!slots.playing.delete(k)) return; const next = slots.waiting.values().next().value; if (next) next(); };
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/** true while this element is (mostly) on screen */
// eslint-disable-next-line react-refresh/only-export-components
export function useOnScreen(ref, threshold = 0.35) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") { setOn(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, threshold]);
  return on;
}

/**
 * A showcase example (light): the poster first; the short muted cut loads (preload none) and plays only while on screen,
 * and on a computer only while hovered unless `auto` (template cards, examples, background tiles). Shares the play slots.
 * sound: play `soundSrc` (the version with sound) with sound on instead, after the user asked for it.
 */
export function ShowcaseVideo({ poster, src, active = false, auto = false, className = "", fit = "cover", soundSrc = null, sound = false, children = null, testid }) {
  const box = useRef(null);
  const vid = useRef(null);
  const onScreen = useOnScreen(box);
  const [touch] = useState(isTouch);
  const [slot, setSlot] = useState(false);
  const want = Boolean(src) && onScreen && (auto || touch || active) && !reduced();
  useEffect(() => {
    if (!want) { setSlot(false); return undefined; }
    const retry = () => setSlot(takeSlot(retry));
    retry();
    return () => freeSlot(retry);
  }, [want]);
  const play = (want && slot) || (sound && onScreen);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { if (play) setLoaded(true); }, [play]);
  const url = sound && soundSrc ? soundSrc : src;
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    v.muted = !sound;
    if (play) v.play?.().catch(() => {}); else v.pause?.();
  }, [play, loaded, url, sound]);
  const fitCls = fit === "contain" ? "object-contain" : "object-cover";
  return (
    <span ref={box} className={`relative block overflow-hidden bg-black ${className}`} data-testid={testid} data-playing={play ? "true" : "false"}>
      {poster && <img src={poster} alt="" loading="lazy" decoding="async" className={`absolute inset-0 h-full w-full ${fitCls}`} />}
      {loaded && <video ref={vid} key={url} src={url} muted={!sound} loop playsInline preload="none" className={`absolute inset-0 h-full w-full ${fitCls} transition-opacity duration-300 ${play ? "opacity-100" : "opacity-0"}`} />}
      {children}
    </span>
  );
}

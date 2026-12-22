// THE TOP BAR's rewards (owner 2026-12-09), only while REWARDS_ACCESS lets the account in:
//   LEVEL METER  "Lv 2" and a bar that fills with credits SPENT. Never a number: people discover it.
//   PRESENT      the prize inbox; a red badge counts unclaimed prizes and spins waiting. Click: the prizes (Create now)
//                and the spins (Spin now).
//   LEVEL-UP     a popup the first time the server reports a new level: "Level 3!" and its spin.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Gift, Loader2, Sparkles, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { clearSpinLink, dismissLevelUps, hasSpinLink, linkSpin, useWheel } from "../../lib/wheel";
import { expiresText } from "../../../supabase/functions/_shared/wheel/config.js";
import PrizeCard from "./PrizeCard";
import WheelModal from "./WheelModal";
import { Confetti } from "./SpinWheel";
import { useScrollLock } from "../../lib/scrollLock";

// a spin's name: the welcome spin, a level spin, or (any other source, e.g. a test or gift spin) a bonus spin
const spinName = (source = "") => (source === "onboarding" ? "Welcome spin" : source.startsWith("email-") ? "Gift spin" : /^level:\d+$/.test(source) ? `Level ${source.split(":")[1]} spin` : "Bonus spin");

export function LevelMeter({ level }) {
  const pct = Math.max(4, Math.round((level?.progress ?? 0) * 100));
  return (
    <div className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-2.5 pr-2 sm:flex" title={`Level ${level.level}. The bar fills as you make videos.`} data-testid="wheel-level" aria-label={`Level ${level.level}`}>
      <span className="text-[12px] font-black text-[#F5C542]">Lv {level.level}</span>
      <span className="relative h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
        <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#F5C542] to-[#BEF25E] transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

// the email link ?spin=1 is opened once per page load, even if the top bar is drawn twice (desktop + phone)
let spinLinkDone = false;

export default function WheelTopBar() {
  const { user } = useAuth() ?? {};
  const w = useWheel(user?.id ?? null);
  const [open, setOpen] = useState(false);
  const [spinning, setSpinning] = useState(null); // a spin being played
  const btn = useRef(null), panel = useRef(null);
  const [pos, setPos] = useState(null);
  const ready = w.prizes.filter((p) => p.status === "ready");
  const count = ready.length + w.spins.length;
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const width = Math.min(360, window.innerWidth - 16);
    setPos({ top: r.bottom + 8, left: Math.max(8, Math.min(window.innerWidth - width - 8, r.right - width)), width });
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!panel.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", down, true); window.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key); };
  }, [open]);
  // (LAUNCH 2026-12-10) the email link: their spin opens at once; no spin left (spun or expired) = the inbox opens
  useEffect(() => {
    if (spinLinkDone || !user || !w.ready || !hasSpinLink()) return;
    spinLinkDone = true;
    clearSpinLink();
    if (!w.allowed) return;
    const s = linkSpin(w.spins);
    if (s) setSpinning(s); else setOpen(true);
  }, [user, w.ready, w.allowed, w.spins]);
  if (!user || !w.allowed) return null;
  const levelSpin = (n) => w.spins.find((s) => s.source === `level:${n}`) ?? w.spins[0] ?? null;
  const newLevel = w.newLevels.length ? Math.max(...w.newLevels) : null;
  return (
    <>
      <LevelMeter level={w.level} />
      <button ref={btn} type="button" onClick={() => setOpen((v) => !v)} aria-label={count ? `Prizes: ${count} waiting` : "Prizes"} aria-expanded={open} data-testid="wheel-inbox"
        className={`relative grid h-8 w-8 place-items-center rounded-full border transition ${count ? "border-[#F5C542]/50 bg-[#F5C542]/10 hover:border-[#F5C542]" : "border-white/10 bg-white/[0.04] hover:border-white/25"}`}>
        <Gift className={`h-4 w-4 ${count ? "text-[#F5C542]" : "text-white/60"}`} />
        {count > 0 && <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#FF3B30] px-1 text-[11px] font-black leading-none text-white shadow ring-2 ring-[#0E1015]" data-testid="wheel-inbox-badge">{count}</span>}
      </button>
      {open && pos && createPortal(
        <div ref={panel} className="fixed z-[520] max-h-[min(560px,calc(100dvh-80px))] overflow-y-auto rounded-2xl border border-white/12 bg-[#17191e] p-3 shadow-[0_20px_60px_rgba(0,0,0,.6)]" style={{ top: pos.top, left: pos.left, width: pos.width }} data-testid="wheel-inbox-panel">
          <div className="mb-2 flex items-center justify-between px-1"><p className="text-[14px] font-black text-white">Your prizes</p><button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button></div>
          <div className="space-y-2.5">
            {w.spins.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 rounded-[18px] border border-[#F5C542]/40 bg-[#F5C542]/[0.08] p-3">
                <div><p className="text-[11px] font-black uppercase tracking-[.16em] text-[#F5C542]">{spinName(s.source)}</p><p className="text-[15px] font-bold text-white">A spin is waiting</p>{expiresText(s.expiresAt) && <p className="mt-0.5 text-[12px] font-semibold text-white/60" data-testid="wheel-inbox-expires">{expiresText(s.expiresAt)}</p>}</div>
                <button type="button" onClick={() => { setOpen(false); setSpinning(s); }} className="rounded-full bg-[#F5C542] px-4 py-2 text-[13px] font-black text-[#2a1b00] active:scale-95" data-testid="wheel-inbox-spin">Spin now</button>
              </div>
            ))}
            {w.prizes.map((p) => p.status === "ready"
              ? <PrizeCard key={p.id} prize={p} compact onGo={() => setOpen(false)} testid="wheel-inbox-prize" />
              : <div key={p.id} className="flex items-center gap-2 rounded-[18px] border border-white/10 p-3 text-[13px] text-white/70"><Loader2 className="h-4 w-4 animate-spin" />{p.label}: being made now</div>)}
            {!count && !w.prizes.length && <p className="px-1 py-3 text-[13px] leading-relaxed text-white/55">No prizes right now. Keep making videos: every new level gives you a spin of the wheel.</p>}
          </div>
        </div>,
        document.body,
      )}
      {spinning && <WheelModal spin={spinning} title={spinning.source === "onboarding" ? "You've earned a spin!" : spinName(spinning.source)} onClose={() => setSpinning(null)} />}
      {newLevel && !spinning && <LevelUp level={newLevel} spin={levelSpin(newLevel)} onSpin={(s) => { dismissLevelUps(); setSpinning(s); }} onLater={dismissLevelUps} />}
    </>
  );
}

function LevelUp({ level, spin, onSpin, onLater }) {
  useScrollLock();
  return createPortal(
    <div className="fixed inset-0 z-[590] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Level ${level}`} data-testid="wheel-levelup">
      <style>{"@keyframes wheelBurst { 0% { transform: scale(.4) rotate(-12deg); opacity: 0; } 60% { transform: scale(1.12) rotate(3deg); opacity: 1; } 100% { transform: scale(1) rotate(0); } }"}</style>
      <Confetti run grand />
      <div className="relative w-full max-w-[380px] rounded-[28px] border border-[#F5C542]/50 bg-[linear-gradient(170deg,#3a2a05,#15120a_70%)] p-7 text-center shadow-[0_30px_90px_rgba(245,197,66,.25)]">
        <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#FFF1BF,#F5C542_55%,#B07A0F)] text-[34px] font-black text-[#2a1b00] shadow-[0_10px_40px_rgba(245,197,66,.55)]" style={{ animation: "wheelBurst .7s cubic-bezier(.2,.9,.3,1.3)" }}>{level}</div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[12px] font-black uppercase tracking-[.2em] text-[#F5C542]"><Sparkles className="h-4 w-4" />Level up</p>
        <h2 className="mt-1 text-[30px] font-black leading-tight text-white">You reached level {level}!</h2>
        <p className="mt-2 text-[15px] text-white/70">You earned a spin of the wheel. Every spin wins a free video.</p>
        {spin && <button type="button" onClick={() => onSpin(spin)} className="mt-6 w-full rounded-full bg-[#F5C542] py-3.5 text-[16px] font-black text-[#2a1b00] active:scale-95" data-testid="wheel-levelup-spin">Spin the wheel</button>}
        <button type="button" onClick={onLater} className="mt-3 text-[14px] font-semibold text-white/55 hover:text-white">Later (it waits in your prizes)</button>
      </div>
    </div>,
    document.body,
  );
}

// THE WHEEL POPUP (owner 2026-12-09): one earned spin (a level-up or the onboarding spin) -> the wheel -> the prize.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import SpinWheel, { Confetti } from "./SpinWheel";
import { prizeById } from "../../../supabase/functions/_shared/wheel/config.js";
import PrizeCard from "./PrizeCard";
import { refreshWheel, wheelCall, wheelChanged } from "../../lib/wheel";

export default function WheelModal({ spin, title = "You've earned a spin!", sub = "Spin the wheel and win a free video.", onClose }) {
  const [won, setWon] = useState(null);
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape" && won) onClose?.(); };
    window.addEventListener("keydown", k);
    const html = document.documentElement, was = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); html.style.overflow = was; };
  }, [won, onClose]);
  const doSpin = async () => (await wheelCall("spin", { spinId: spin.id })).prize;
  const close = () => { refreshWheel(); wheelChanged(); onClose?.(); };
  return createPortal(
    <div className="fixed inset-0 z-[600] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title} data-testid="wheel-modal">
      <div className="relative flex max-h-[100dvh] w-full max-w-[560px] flex-col items-center overflow-y-auto py-6 text-center">
        {(won || !spin) && <button type="button" onClick={close} aria-label="Close" className="fixed right-4 top-4 z-[1] grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><X className="h-5 w-5" /></button>}
        {!won ? (
          <>
            <h2 className="text-[28px] font-black leading-tight text-white sm:text-[34px]">{title}</h2>
            <p className="mb-8 mt-2 text-[15px] text-white/70">{sub}</p>
            <SpinWheel onSpin={doSpin} onWon={(p) => setTimeout(() => setWon(p), 900)} />
          </>
        ) : (
          <div className="w-full animate-[wheelRise_.45s_ease-out]">
            <style>{"@keyframes wheelRise { from { opacity: 0; transform: translateY(14px) scale(.96); } to { opacity: 1; transform: none; } }"}</style>
            <Confetti run grand={prizeById(won.prize)?.grand === true} />
            <PrizeCard prize={won} onGo={close} testid="wheel-prize" />
            <button type="button" onClick={close} className="mt-4 text-[14px] font-semibold text-white/60 hover:text-white">Keep it for later</button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

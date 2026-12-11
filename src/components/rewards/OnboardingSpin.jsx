// THE ONBOARDING SPIN (owner 2026-12-09): the step that asked "What video would you like to make first?" becomes
// "You've earned a spin! Spin the wheel and win your first free video." Then the prize and "Create your first video
// now", straight to that template's generate page. Only while REWARDS_ACCESS lets the account in; otherwise (and while
// the answer loads) the parent shows today's choice.
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { wheelCall, wheelChanged } from "../../lib/wheel";
import SpinWheel, { Confetti } from "./SpinWheel";
import PrizeCard from "./PrizeCard";
import { prizeById } from "../../../supabase/functions/_shared/wheel/config.js";

export default function OnboardingSpin({ state }) {
  const [won, setWon] = useState(null);
  if (state === "loading") return <div className="grid place-items-center py-24"><Loader2 className="h-6 w-6 animate-spin text-white/60" aria-label="Loading" /></div>;
  const prize = won ?? state.prize ?? null;
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col items-center px-4 pb-14 pt-4 text-center sm:px-6 sm:pt-6" data-testid="onboarding-spin">
      {!prize ? (
        <>
          <h1 className="text-[30px] font-black leading-tight tracking-tight text-white sm:text-[38px]">You've earned a spin!</h1>
          <p className="mb-7 mt-1.5 text-[15px] text-white/70 sm:text-[16px]">Spin the wheel and win your first free video.</p>
          <SpinWheel fitScreen label="Spin the wheel" onSpin={async () => (await wheelCall("spin", { spinId: state.spin.id })).prize} onWon={(p) => setTimeout(() => { setWon(p); wheelChanged(); }, 900)} />
        </>
      ) : (
        <div className="w-full">
          {won && <Confetti run grand={prizeById(won.prize)?.grand === true} />}
          <h1 className="mb-6 text-[30px] font-black leading-tight tracking-tight text-white sm:text-[38px]">{prizeById(prize.prize)?.grand ? "GRAND PRIZE!" : "You won!"}</h1>
          <PrizeCard prize={prize} cta="Create your first video now" testid="onboarding-prize" />
        </div>
      )}
    </main>
  );
}

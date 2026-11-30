// THE SIGN-UP OFFER (owner 2026-11-29: "When a logged-out visitor tries to use Maestro or start a video, show a sign-up
// prompt worded as an offer, not a wall: "Make your first In This Town video free" with one sign-up button. After
// sign-up they land back in Maestro where they were."). One card, one button; the button opens the sign-up form with
// the way back (returnTo). What they typed waits through sign-up (the page saves it with savePendingPrompt first).
import { lazy, Suspense, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { createPortal } from "react-dom";
import { trackCreate } from "./useCatalog";

const AuthModal = lazy(() => import("../AuthModal"));
// (owner 2026-11-30: the free preview is off) plain words, no free-video promise
export const OFFER_TITLE = "Make an In This Town video";
export const OFFER_LINE = "Sign up and Maestro writes your story with you.";

export default function SignUpOffer({ returnTo = "/maestro", where = "maestro", onClose }) {
  const [form, setForm] = useState(false);
  if (form) {
    return (
      <Suspense fallback={null}>
        <AuthModal mode="signup" title={OFFER_TITLE} subtitle={OFFER_LINE} returnTo={returnTo} onClose={(ok) => { setForm(false); onClose?.(ok); }} />
      </Suspense>
    );
  }
  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={OFFER_TITLE} data-testid="signup-offer" onClick={() => onClose?.(false)}>
      <div className="relative w-full max-w-[400px] rounded-3xl border border-lime-300/30 bg-[#111315] p-5 text-center shadow-[0_20px_70px_rgba(0,0,0,.6)]" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => onClose?.(false)} aria-label="Close" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white" data-testid="signup-offer-close"><X className="h-4 w-4" /></button>
        <img src="/media/how-its-built/in-this-town-card-9x16-clean.webp" alt="" className="mx-auto h-36 w-auto rounded-2xl object-cover" />
        <p className="mt-3 text-[20px] font-black leading-tight text-white">{OFFER_TITLE}</p>
        <p className="mt-1.5 text-[14px] text-white/75">{OFFER_LINE}</p>
        <button type="button" onClick={() => { trackCreate("signup_offer_clicked", { target: where }); setForm(true); }}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-lime-300 px-4 py-3 text-[15px] font-black text-[#11150D] hover:bg-lime-200" data-testid="signup-offer-button">
          <Sparkles className="h-4 w-4" />Sign up
        </button>
      </div>
    </div>,
    document.body,
  );
}

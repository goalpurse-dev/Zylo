// "What stopped you?" (owner 2026-12-22, step 5): one small question when someone comes back from Stripe checkout
// without paying. Once per abandoned checkout, never to anyone who has paid (the server decides: checkout_exit_state),
// easy to close, and closing is saved too. No discount, no promise. Answers go to the funnel event log with the
// checkout's plan, interval, country and currency (save_checkout_exit).
// Built on the app's own Dialog (a bottom sheet on phones, a small card on desktop) and the survey's answer tiles.
import { useEffect, useRef, useState } from "react";
import { Ban, Check, CreditCard, Eye, MessageCircle, Wallet, WalletCards } from "lucide-react";
import Dialog from "../ui/zyvo/Dialog";
import KeyButton from "../ui/zyvo/KeyButton";
import { FOCUS, cx } from "../ui/zyvo/styles";

export const EXIT_ANSWERS = [
  { id: "payment_failed", label: "Payment didn't work", icon: CreditCard },
  { id: "too_expensive", label: "Too expensive", icon: Wallet },
  { id: "just_looking", label: "Just looking", icon: Eye },
  { id: "other", label: "Something else", icon: MessageCircle },
];
export const PAYMENT_DETAILS = [
  { id: "card_declined", label: "My card was declined", icon: Ban },
  { id: "method_missing", label: "My payment method wasn't there", icon: WalletCards },
  { id: "other", label: "Something else", icon: MessageCircle },
];
const TITLES = {
  choose: "What stopped you?",
  payment: "What happened with the payment?",
  other: "What stopped you?",
  thanks: "Thanks for telling us",
};
const SUBLINES = {
  choose: "You weren't charged. One tap helps us make Zyvo better.",
  payment: "This helps us fix it.",
};

function Tile({ icon: Icon, label, onClick, testId }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId}
      className={cx("flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border-2 border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-left text-[15.5px] font-bold text-white/85 transition hover:border-white/25 hover:bg-white/[0.06] active:border-lime-300/60", FOCUS)}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] border border-lime-300/25 bg-gradient-to-b from-lime-300/25 to-lime-300/[0.06] text-lime-200">
        <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span className="flex-1">{label}</span>
    </button>
  );
}

/**
 * The box itself, without any saving: step "choose" | "payment" | "other" | "thanks".
 * onSave(answer, detail?, text?) records an answer; onClose(step) closes (the host saves what the step means).
 */
export function ExitQuestionBox({ open, step, setStep, onSave, onClose }) {
  const [text, setText] = useState("");
  const answer = (id) => {
    if (id === "payment_failed") return setStep("payment");
    if (id === "other") return setStep("other");
    onSave(id);
    setStep("thanks");
  };
  return (
    <Dialog open={open} onClose={() => onClose(step)} size="sm" title={TITLES[step]}>
      <div data-testid={`exit-question-${step}`} className="pb-2">
        {SUBLINES[step] && <p className="-mt-1 mb-4 text-[14px] leading-snug text-white/60">{SUBLINES[step]}</p>}
        {step === "choose" && (
          <div className="flex flex-col gap-2.5">
            {EXIT_ANSWERS.map((a) => <Tile key={a.id} icon={a.icon} label={a.label} onClick={() => answer(a.id)} testId={`exit-answer-${a.id}`} />)}
          </div>
        )}
        {step === "payment" && (
          <div className="flex flex-col gap-2.5">
            {PAYMENT_DETAILS.map((d) => (
              <Tile key={d.id} icon={d.icon} label={d.label} testId={`exit-detail-${d.id}`} onClick={() => { onSave("payment_failed", d.id); setStep("thanks"); }} />
            ))}
          </div>
        )}
        {step === "other" && (
          <form onSubmit={(e) => { e.preventDefault(); onSave("other", null, text); setStep("thanks"); }} className="flex flex-col gap-3">
            <label htmlFor="exit-question-text" className="text-[13.5px] font-semibold text-white/70">Tell us in a few words <span className="font-normal text-white/40">(optional)</span></label>
            <textarea id="exit-question-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={3} autoFocus
              placeholder="e.g. I wanted to try one more video first"
              className="w-full resize-none rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-[16px] leading-snug text-white outline-none placeholder:text-white/35 focus:border-lime-300/60" />
            <KeyButton type="submit" size="md">Send</KeyButton>
            <button type="button" onClick={() => { onSave("other"); setStep("thanks"); }}
              className={cx("mx-auto min-h-[44px] px-4 text-[13.5px] font-semibold text-white/50 hover:text-white/80", FOCUS)}>Skip</button>
          </form>
        )}
        {step === "thanks" && (
          <div className="flex flex-col items-center gap-3 py-3 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-lime-300 text-[#11150D]"><Check className="h-6 w-6" strokeWidth={3.2} aria-hidden="true" /></span>
            <p className="text-[14.5px] leading-6 text-white/70">We read every answer.</p>
            <KeyButton size="md" variant="white" onClick={() => onClose("thanks")} data-testid="exit-question-done">Close</KeyButton>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** The box with its state, saving through save(answer, detail, text) (the host passes the real or the preview saver). */
export function ExitQuestion({ save, onDone, initialStep = "choose", autoClose = true }) {
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(initialStep);
  const answered = useRef(false);
  const onSave = (a, detail = null, text = null) => {
    if (answered.current) return;
    answered.current = true;
    save(a, detail, text);
  };
  // closing says something too: before any answer "dismissed"; on the payment step "payment didn't work" (no detail);
  // on the words step "something else" (no words)
  const onClose = (at) => {
    if (at === "choose") onSave("dismissed");
    else if (at === "payment") onSave("payment_failed");
    else if (at === "other") onSave("other");
    setOpen(false);
    setTimeout(() => onDone?.(), 300); // after the closing animation
  };
  // the thank-you closes by itself after a moment
  useEffect(() => {
    if (step !== "thanks" || !autoClose) return undefined;
    const t = setTimeout(() => onClose("thanks"), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  return <ExitQuestionBox open={open} step={step} setStep={setStep} onSave={onSave} onClose={onClose} />;
}

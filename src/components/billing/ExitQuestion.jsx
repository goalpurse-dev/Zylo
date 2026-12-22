// "What stopped you?" (owner 2026-12-22, step 5): one small question when someone comes back from Stripe checkout
// without paying. Once per abandoned checkout, never to anyone who has paid (the server decides: checkout_exit_state),
// easy to close, and closing is saved too. No discount, no promise. Answers go to the funnel event log with the
// checkout's plan, interval, country and currency (save_checkout_exit).
// Built on the app's own Dialog (a bottom sheet on phones, a small card on desktop) and the survey's answer tiles.
// Look (owner 2026-12-22): a near-black card lit green from the bottom corners, display-font title in Zyvo lime,
// raised tiles that light up and show a check when tapped, a glowing lime key button, one glow pulse on the thank-you.
import { useEffect, useRef, useState } from "react";
import { Ban, Check, CreditCard, Eye, MessageCircle, Wallet, WalletCards } from "lucide-react";
import Dialog from "../ui/zyvo/Dialog";
import KeyButton from "../ui/zyvo/KeyButton";
import { FOCUS, cx } from "../ui/zyvo/styles";
import { DISPLAY_FONT } from "../pricing/PlanCards";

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

// how long a tapped tile shows its check before the next step (none with reduced motion)
const PICK_MS = 240;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// the card: near-black, a thin lime outline, a faint outer glow, and green light rising from the bottom corners
const SKIN = "rounded-[28px] border border-lime-300/25 bg-[#070908] shadow-[0_0_0_1px_rgba(190,242,100,0.05),0_0_44px_rgba(163,230,53,0.14),0_28px_70px_rgba(0,0,0,0.7)]";
const GLOW = (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0"
    style={{
      background: [
        "radial-gradient(60% 50% at 0% 100%, rgba(163,230,53,0.26), rgba(163,230,53,0) 72%)",
        "radial-gradient(60% 50% at 100% 100%, rgba(163,230,53,0.26), rgba(163,230,53,0) 72%)",
        "radial-gradient(90% 36% at 50% 100%, rgba(163,230,53,0.12), rgba(163,230,53,0) 75%)",
      ].join(","),
    }} />
);
const TITLE = "pr-1 text-[30px] font-extrabold uppercase leading-[0.95] tracking-[0.005em] text-lime-300 [text-shadow:0_0_22px_rgba(190,242,100,0.35)] sm:text-[32px]";
// the lime key button, as a pill with a soft glow (the edge shadow kept, the glow added)
const GLOW_KEY = "!rounded-full !shadow-[0_4px_0_#65A30D,0_0_26px_rgba(190,242,100,0.35)] enabled:active:!shadow-[0_1px_0_#65A30D,0_0_16px_rgba(190,242,100,0.3)]";
const KEYFRAMES = `
@keyframes zyvo-exitq-pulse { 0% { box-shadow: 0 0 0 0 rgba(190,242,100,0.55); transform: scale(0.85); } 55% { transform: scale(1.04); } 100% { box-shadow: 0 0 0 18px rgba(190,242,100,0); transform: scale(1); } }
@keyframes zyvo-exitq-pop { 0% { transform: scale(0.4); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
`;

function Tile({ icon: Icon, label, onClick, testId, picked, dimmed }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId} aria-pressed={picked || undefined}
      className={cx(
        "group flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border px-3.5 py-2.5 text-left text-[15.5px] font-bold",
        "bg-gradient-to-b from-white/[0.075] to-white/[0.03] shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_6px_18px_rgba(0,0,0,0.35)]",
        "transition-[transform,border-color,box-shadow,opacity,color] duration-150 ease-out motion-reduce:transition-none",
        "hover:border-lime-300/60 hover:text-white hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_0_22px_rgba(163,230,53,0.2)]",
        "active:scale-[0.97] motion-reduce:active:scale-100",
        picked
          ? "scale-[0.98] border-lime-300 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_0_26px_rgba(163,230,53,0.3)]"
          : "border-white/[0.11] text-white/90",
        dimmed && "opacity-45",
        FOCUS,
      )}>
      <span className={cx(
        "grid h-10 w-10 shrink-0 place-items-center rounded-[13px] border transition duration-150 motion-reduce:transition-none",
        picked
          ? "border-lime-200 bg-lime-300 text-[#11150D] shadow-[0_0_18px_rgba(190,242,100,0.55)]"
          : "border-lime-300/45 bg-gradient-to-b from-lime-300/40 to-lime-400/[0.14] text-lime-200 shadow-[inset_0_0_12px_rgba(190,242,100,0.28)] group-hover:border-lime-300/80 group-hover:from-lime-300/55 group-hover:text-lime-100 group-hover:shadow-[inset_0_0_14px_rgba(190,242,100,0.4),0_0_14px_rgba(163,230,53,0.3)]",
      )}>
        {picked
          ? <Check className="h-5 w-5 motion-safe:animate-[zyvo-exitq-pop_160ms_ease-out]" strokeWidth={3.2} aria-hidden="true" />
          : <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />}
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
  const [picked, setPicked] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  // a tapped tile lights up with a check for a moment, then the next step shows
  const go = (key, next) => {
    setPicked(key);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setPicked(null); setStep(next); }, reducedMotion() ? 0 : PICK_MS);
  };
  const answer = (id) => {
    if (picked) return;
    if (id === "payment_failed") return go(`a:${id}`, "payment");
    if (id === "other") return go(`a:${id}`, "other");
    onSave(id);
    go(`a:${id}`, "thanks");
  };
  return (
    <Dialog open={open} onClose={() => onClose(step)} size="sm" title={TITLES[step]}
      skin={SKIN} decor={GLOW} titleClassName={TITLE} titleStyle={DISPLAY_FONT}>
      <style>{KEYFRAMES}</style>
      <div data-testid={`exit-question-${step}`} className="pb-2">
        {SUBLINES[step] && <p className="-mt-1 mb-4 text-[14px] leading-snug text-white/65">{SUBLINES[step]}</p>}
        {step === "choose" && (
          <div className="flex flex-col gap-2.5">
            {EXIT_ANSWERS.map((a) => (
              <Tile key={a.id} icon={a.icon} label={a.label} onClick={() => answer(a.id)} testId={`exit-answer-${a.id}`}
                picked={picked === `a:${a.id}`} dimmed={Boolean(picked) && picked !== `a:${a.id}`} />
            ))}
          </div>
        )}
        {step === "payment" && (
          <div className="flex flex-col gap-2.5">
            {PAYMENT_DETAILS.map((d) => (
              <Tile key={d.id} icon={d.icon} label={d.label} testId={`exit-detail-${d.id}`}
                picked={picked === `d:${d.id}`} dimmed={Boolean(picked) && picked !== `d:${d.id}`}
                onClick={() => { if (picked) return; onSave("payment_failed", d.id); go(`d:${d.id}`, "thanks"); }} />
            ))}
          </div>
        )}
        {step === "other" && (
          <form onSubmit={(e) => { e.preventDefault(); onSave("other", null, text); setStep("thanks"); }} className="flex flex-col gap-3">
            <label htmlFor="exit-question-text" className="text-[13.5px] font-semibold text-white/75">Tell us in a few words <span className="font-normal text-white/45">(optional)</span></label>
            <textarea id="exit-question-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={3} autoFocus
              placeholder="e.g. I wanted to try one more video first"
              className="w-full resize-none rounded-2xl border border-white/[0.12] bg-[#101310] bg-gradient-to-b from-white/[0.07] to-white/[0.03] px-4 py-3 text-[16px] leading-snug text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] outline-none transition placeholder:text-white/40 focus:border-lime-300/70 focus:shadow-[0_0_20px_rgba(163,230,53,0.18)] motion-reduce:transition-none" />
            <KeyButton type="submit" size="lg" className={GLOW_KEY}>Send</KeyButton>
            <button type="button" onClick={() => { onSave("other"); setStep("thanks"); }}
              className={cx("mx-auto min-h-[44px] px-4 text-[13.5px] font-semibold text-white/55 hover:text-white/85", FOCUS)}>Skip</button>
          </form>
        )}
        {step === "thanks" && (
          <div className="flex flex-col items-center gap-3 py-3 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-lime-300 text-[#11150D] shadow-[0_0_28px_rgba(190,242,100,0.45)] motion-safe:animate-[zyvo-exitq-pulse_700ms_ease-out_1]">
              <Check className="h-7 w-7" strokeWidth={3.2} aria-hidden="true" />
            </span>
            <p className="text-[14.5px] leading-6 text-white/75">We read every answer.</p>
            <KeyButton size="lg" className={GLOW_KEY} onClick={() => onClose("thanks")} data-testid="exit-question-done">Done</KeyButton>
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

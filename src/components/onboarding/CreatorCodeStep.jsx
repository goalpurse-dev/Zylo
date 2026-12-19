// The follow-up under "Where did you hear about Zyvo?" when the answer is TikTok, YouTube or Instagram: the creator's code
// (prefilled from a ?ref link), checked on the server as it is typed, and the sign-up credits (config) when it is applied. Skippable.
// The server decides the credits (valid, active, not your own, once per account, once per IP in 7 days) and rate-limits checks.
import { useEffect, useRef, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { AFFILIATE } from "../../../supabase/functions/_shared/affiliate/config.js";
import { cleanCode, freeCreditsText } from "../../../supabase/functions/_shared/affiliate/rules.js";
import { affiliateApi, clearStoredRef, readStoredRef } from "../../lib/affiliate";

const DONE = new Set(["claimed", "already_attributed", "self", "too_old", "already_paid", "unknown_code", "no_profile"]);
const MESSAGES = {
  self: "That's your own code — it can't be used on your account.",
  already_attributed: "A creator is already linked to your account.",
  too_old: "Creator codes can only be added to new accounts.",
  already_paid: "Creator codes can only be added before your first purchase.",
  unknown_code: "We couldn't find that creator.",
  rate_limited: "Too many tries. Wait a minute and try again.",
};

export default function CreatorFollowUp({ platform, preview, onNext, onAnswered }) {
  const stored = useRef(readStoredRef());
  const [value, setValue] = useState(stored.current ?? "");
  const [check, setCheck] = useState({ state: "idle" }); // idle | checking | valid | invalid | self | limited
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [note, setNote] = useState(null);
  const code = cleanCode(value);

  useEffect(() => {
    setNote(null);
    if (code.length < AFFILIATE.codeMinLength) { setCheck({ state: "idle" }); return undefined; }
    setCheck({ state: "checking" });
    let live = true;
    const t = setTimeout(() => {
      affiliateApi("lookup", { code })
        .then((r) => {
          if (!live) return;
          if (r?.valid) setCheck({ state: "valid", name: r.displayName });
          else setCheck({ state: r?.reason === "self" ? "self" : r?.reason === "rate_limited" ? "limited" : "invalid" });
        })
        .catch(() => { if (live) setCheck({ state: "idle" }); });
    }, 450);
    return () => { live = false; clearTimeout(t); };
  }, [code]);

  const apply = async () => {
    if (busy) return;
    if (check.state !== "valid") { onAnswered(code ? "invalid" : "empty"); onNext(); return; }
    if (preview) { setDone({ bonus: AFFILIATE.signupBonusCredits, name: check.name }); setTimeout(onNext, 1100); return; }
    setBusy(true);
    try {
      const source = stored.current && stored.current === code ? "link" : "code";
      const r = await affiliateApi("claim", { code, source, platform });
      if (DONE.has(r?.result)) clearStoredRef();
      onAnswered(r?.result ?? "error", r?.result === "claimed" ? r.code ?? code : null);
      if (r?.result === "claimed") {
        setDone({ bonus: r.bonusCredits, name: r.displayName ?? check.name });
        setTimeout(onNext, 1300);
      } else {
        setNote(MESSAGES[r?.result] ?? "That didn't work. You can carry on without it.");
      }
    } catch {
      setNote("Couldn't check the code right now. You can carry on without it.");
    }
    setBusy(false);
  };

  if (done) {
    return (
      <div className="mt-4 flex items-center gap-3 rounded-2xl border-2 border-lime-300 bg-lime-300/[0.1] px-4 py-4" data-testid="creator-code-done" role="status">
        <span className="ob-check grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime-300 text-[#11150D]"><Check className="h-5 w-5" strokeWidth={3.5} aria-hidden="true" /></span>
        <p className="text-[15.5px] font-bold text-white">{done.bonus > 0 ? `+${freeCreditsText(done.bonus)}` : "Creator added"} <span className="font-semibold text-white/60">· thanks to {done.name}</span></p>
      </div>
    );
  }

  const status = check.state === "valid"
    ? <span className="flex items-center gap-1.5 text-lime-300" data-testid="creator-code-valid"><Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />{check.name}</span>
    : check.state === "checking" ? <span className="flex items-center gap-1.5 text-white/45"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Checking…</span>
      : check.state === "self" ? <span className="flex items-center gap-1.5 text-amber-300"><X className="h-4 w-4" aria-hidden="true" />That's your own code</span>
        : check.state === "limited" ? <span className="text-amber-300">{MESSAGES.rate_limited}</span>
          : check.state === "invalid" ? <span className="flex items-center gap-1.5 text-white/55"><X className="h-4 w-4" aria-hidden="true" />We couldn't find that creator</span>
            : null;

  return (
    <div className="mt-4" data-testid="creator-follow-up">
      <label htmlFor="survey-creator-code" className="block text-[15px] font-bold text-white">Which creator? Enter their code (+{freeCreditsText(AFFILIATE.signupBonusCredits)}) 🎁</label>
      <div className={`mt-2 flex items-center rounded-2xl border-2 bg-white/[0.05] transition ${check.state === "valid" ? "border-lime-300/80 shadow-[0_0_24px_rgba(190,242,100,0.2)]" : "border-white/10 focus-within:border-lime-300/60"}`}>
        <input id="survey-creator-code" value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} autoCapitalize="characters" autoComplete="off" spellCheck={false}
          placeholder="Their code, e.g. MAYA" data-testid="creator-code-input" onKeyDown={(e) => { if (e.key === "Enter") apply(); }}
          className="h-14 min-w-0 flex-1 bg-transparent px-4 text-[18px] font-bold uppercase tracking-[0.06em] text-white outline-none placeholder:text-[15px] placeholder:font-semibold placeholder:normal-case placeholder:tracking-normal placeholder:text-white/30" />
        {check.state === "valid" && <span className="ob-check mr-3 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lime-300 text-[#11150D]"><Check className="h-4 w-4" strokeWidth={3.5} aria-hidden="true" /></span>}
      </div>
      <div className="mt-2 min-h-[20px] text-[13.5px] font-semibold" aria-live="polite">{status}</div>
      {note && <p className="mt-1 text-[13.5px] text-amber-200/90" role="status">{note}</p>}
      <button type="button" disabled={busy || check.state === "checking"} data-testid="survey-next" onClick={note ? onNext : apply}
        className="mt-3 min-h-[54px] w-full rounded-2xl bg-lime-300 text-[16px] font-black text-[#11150D] transition hover:bg-lime-200 disabled:opacity-60">
        {busy ? "Applying…" : note ? "Continue" : check.state === "valid" ? `Apply · +${freeCreditsText(AFFILIATE.signupBonusCredits)}` : "Next"}
      </button>
      <button type="button" data-testid="creator-code-skip" onClick={() => { onAnswered("skipped"); onNext(); }}
        className="mx-auto mt-3 block px-2 py-1 text-[13.5px] font-semibold text-white/50 underline-offset-2 transition hover:text-white/80 hover:underline">Skip</button>
    </div>
  );
}

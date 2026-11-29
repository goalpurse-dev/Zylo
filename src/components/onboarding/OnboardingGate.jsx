// Right after any sign-up, on any route: reports the sign-up once (the funnel and the welcome email), and shows the survey
// to accounts in the rollout. Everything else about who sees what is decided on the server (onboarding_status).
import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { FIRST_VIDEO_PATH, beginAdminPreview, fetchOnboardingStatus, localOnboardingTest, takeSignupRoute, trackFunnel } from "../../lib/onboarding";
import { hasCheckoutIntent } from "../../lib/payments";
import { toast } from "sonner";
import { claimFromStoredRef, claimSignupCode } from "../../lib/affiliate";
import { claimStoredInvite } from "../../lib/rewards";

// A new account that came through a creator's ?ref link and didn't type a code (no survey, or skipped it):
// the link's creator, and the sign-up credits. The server refuses old or paying accounts, so this is safe anywhere.
async function claimLink() {
  const r = await claimFromStoredRef();
  if (r?.result === "claimed" && r.bonusCredits > 0) toast.success(`+${r.bonusCredits} free credits from ${r.displayName ?? "your creator"}'s code`);
  // then a friend's invite link (Rewards): refused on the server when an affiliate referred them (the affiliate wins)
  await claimStoredInvite();
}

// The code typed on the sign-up form: claimed once, before the survey (which then skips "Which creator?").
async function claimFromSignup(user) {
  const r = await claimSignupCode(user);
  if (r?.result === "claimed" && r.bonusCredits > 0) toast.success(`+${r.bonusCredits} free credits from ${r.displayName ?? "your creator"}'s code`);
}

const OnboardingSurvey = lazy(() => import("./OnboardingSurvey.jsx"));
const NEW_ACCOUNT_MS = 10 * 60 * 1000;
// Pages a survey must not cover: finishing a sign-in or a password reset, and coming back from a payment.
const WAIT_ON = ["/auth/", "/billing/", "/unsubscribe"];
// Read once on load: a login on the way can drop the address's ?from=email.
let cameFromEmail = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("from") === "email";
// which email: a follow-up reminder's link adds r=<kind> (_shared/signupReminders.js); none is the welcome email
const emailKind = typeof window !== "undefined" ? (new URLSearchParams(window.location.search).get("r") ?? "").replace(/[^a-z0-9_]/g, "").slice(0, 40) || "welcome" : "welcome";

export default function OnboardingGate() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [showSurvey, setShowSurvey] = useState(false);
  const [previewSurvey, setPreviewSurvey] = useState(false);
  const userId = user?.id ?? null;

  // A link in the welcome email or a reminder (?from=email): the click is counted here, once the account is known. Click tracking stays off at Resend.
  useEffect(() => {
    if (!userId || loading || !cameFromEmail) return;
    cameFromEmail = null;
    trackFunnel("welcome_email_clicked", { path: location.pathname, email: emailKind });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, loading]);

  // A new account, once in this browser: the funnel's signed_up (the server counts it once anyway).
  useEffect(() => {
    if (!userId || loading || localOnboardingTest()) return;
    const age =Date.now() - Date.parse(user.created_at ?? "");
    if (!(age >= 0 && age < NEW_ACCOUNT_MS)) return;
    const key = `zyvo:signup-reported:${userId}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch { /* reported again at worst: both are once-only on the server */ }
    const provider = user.app_metadata?.provider ?? "email";
    trackFunnel("signed_up", { route: takeSignupRoute() ?? "unknown", provider });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, loading]);

  // ?onboarding=force: the owner's look at the whole flow, from the survey on. Anyone else: nothing happens.
  const force = new URLSearchParams(location.search);
  const forceMode = force.get("onboarding") === "force" ? (force.get("real") === "1" ? "real" : "demo") : null;
  useEffect(() => {
    if (!userId || loading || !forceMode) return undefined;
    let live = true;
    beginAdminPreview(forceMode).then((ok) => { if (live && ok) { setPreviewSurvey(true); setShowSurvey(true); } });
    return () => { live = false; };
  }, [userId, loading, forceMode]);

  // Localhost with the local test on: the same walk-through by itself, once per account in this tab.
  useEffect(() => {
    if (!userId || loading || forceMode || !localOnboardingTest() || hasCheckoutIntent() || WAIT_ON.some((p) => location.pathname.startsWith(p))) return;
    const key = `zyvo:onboarding-local-shown:${userId}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* shown again at worst */ }
    setPreviewSurvey(true);
    setShowSurvey(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, loading, location.pathname]);

  useEffect(() => {
    if (!userId || loading || forceMode || WAIT_ON.some((p) => location.pathname.startsWith(p))) return undefined;
    // Someone on their way to Stripe pays first: they answer when they are back.
    if (hasCheckoutIntent()) return undefined;
    let live = true;
    claimFromSignup(user).then(() => fetchOnboardingStatus(userId)).then((status) => {
      if (!live) return;
      if (status.enrolled && !status.surveyDone) setShowSurvey(true);
      else claimLink();
    });
    return () => { live = false; };
  }, [userId, loading, location.pathname]);

  if (!showSurvey) return null;
  return (
    <Suspense fallback={null}>
      <OnboardingSurvey preview={previewSurvey} withPlan={previewSurvey || !location.pathname.startsWith("/long-form")} onDone={() => {
        setShowSurvey(false);
        if (previewSurvey) { navigate(FIRST_VIDEO_PATH); return; }
        claimLink();
        fetchOnboardingStatus(userId, { fresh: true });
        // Long Form keeps its own free preview, already on its way: no tutorial on top of it.
        // (2026-11-29) an account with the new UI and a free video lands in Maestro; everyone else: today's first-video page
        if (!location.pathname.startsWith("/long-form")) import("../../lib/freeVideo").then((m) => m.freeVideoLanding(userId)).catch(() => null).then((to) => navigate(to ?? FIRST_VIDEO_PATH));
      }} />
    </Suspense>
  );
}

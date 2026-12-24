// Mounted once in the app (owner 2026-12-22, step 5):
//   - notes each route, so the pricing page can say which page of ours a visitor came from;
//   - after coming back from Stripe checkout without paying, asks "What stopped you?" once (ExitQuestion).
// The question is asked only when this browser just went to checkout (payments.ts "checkout pending", 2 h) AND the
// server finds an unpaid checkout of this account from the last 24 h that was not asked about, and the account has
// never paid. Owner's look: /?exit_question_preview=choose|payment|other|thanks (admin preview or the local dev server).
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";
import { clearPendingCheckout, readPendingCheckout } from "../../lib/payments";
import { adminPreviewMode } from "../../lib/onboarding";
import { rememberPath } from "../../lib/siteEvents";
import { hubPath } from "../../lib/hubPath";
import { ExitQuestion } from "./ExitQuestion";

const PREVIEW_STEPS = ["choose", "payment", "other", "thanks"];
function previewStep(search) {
  if (!import.meta.env.DEV && !adminPreviewMode()) return null;
  const s = new URLSearchParams(search).get("exit_question_preview");
  return PREVIEW_STEPS.includes(s) ? s : null;
}

export default function SiteTracking() {
  const location = useLocation();
  const [ask, setAsk] = useState(null);
  const preview = previewStep(location.search);
  useEffect(() => { rememberPath(location.pathname); }, [location.pathname]);

  useEffect(() => {
    let live = true;
    const check = async () => {
      // back from a payment (the creator hub has its own page for that): nothing to ask
      if (/^\/billing\/success/.test(window.location.pathname) || (window.location.pathname === hubPath("video") && /[?&]paid=1/.test(window.location.search)) || !readPendingCheckout()) return;
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const { data, error } = await supabase.rpc("checkout_exit_state");
      if (error || !data?.ref || !live) return;
      clearPendingCheckout();
      supabase.rpc("save_checkout_exit", { p_ref: data.ref, p_answer: "shown" }).then(() => {}, () => {});
      setTimeout(() => { if (live) setAsk(data); }, 500); // after the page has painted
    };
    check().catch(() => {});
    const onShow = (e) => { if (e.persisted) check().catch(() => {}); }; // back from Stripe with the browser's Back
    window.addEventListener("pageshow", onShow);
    return () => { live = false; window.removeEventListener("pageshow", onShow); };
  }, []);

  if (preview) return <ExitQuestion key={preview} initialStep={preview} autoClose={false} save={() => {}} />;
  if (!ask) return null;
  const save = (answer, detail, text) => {
    supabase.rpc("save_checkout_exit", { p_ref: ask.ref, p_answer: answer, p_detail: detail, p_text: text }).then(() => {}, () => {});
  };
  return <ExitQuestion save={save} onDone={() => setAsk(null)} />;
}

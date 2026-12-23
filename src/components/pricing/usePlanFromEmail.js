// The pricing-page emails' button (_shared/pricingEmails.js pricingLink): /pricing?plan=starter&t=<series>&s=p1&from=email&r=…
// Marks that plan's card, brings it into view, and counts the click, signed in or not. Nothing without ?plan=.
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { PLAN_ORDER } from "../../lib/pricingMath";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function usePlanFromEmail() {
  const [plan, setPlan] = useState(null); // set after the first paint: the prerendered page has no address to read
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("s") === "p1" && UUID.test(q.get("t") ?? "")) supabase.rpc("pricing_email_click", { p_token: q.get("t"), p_step: 1 }).then(() => {}, () => {});
    if (PLAN_ORDER.includes(q.get("plan"))) setPlan(q.get("plan"));
  }, []);
  useEffect(() => {
    if (plan) document.querySelector("[data-suggested]")?.scrollIntoView({ block: "center" });
  }, [plan]);
  return plan;
}

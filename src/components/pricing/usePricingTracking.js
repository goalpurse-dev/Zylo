// The pricing page's tracking (owner 2026-12-22, step 5), into the funnel event log (lib/siteEvents.js):
//   pricing_viewed         once per visit: where the visitor came from, signed in or not, country
//   pricing_interval       the monthly / yearly switch (not the page's first state)
//   pricing_plan_click     which plan / pack button (PricingData's pay.run, every purchase button on the page)
//   pricing_compare_open   the compare table's "show all" opened
//   pricing_faq_open       which question was opened
//   pricing_visit_summary  ONE row when the visitor leaves: seconds on the page and the deepest scroll (%)
// Every row carries the visit's id, so one visit's rows can be read together.
import { useEffect, useRef } from "react";
import { lastPath, newVisitId, trackEvent, trackOnLeave, visitorCountry, watchSession } from "../../lib/siteEvents";

let visit = null;
/** The current pricing visit's id (null outside the page). */
export const pricingVisit = () => visit;
/** A row of the current pricing visit (no-op outside the page). */
export function trackPricing(event, props = {}) {
  if (visit) trackEvent(event, { visit, ...props });
}

/** Where the visitor came from: a campaign tag, another site, or a page of ours. */
export function sourceOf(href, referrer, previousPath) {
  const out = {};
  try {
    const url = new URL(href);
    const utm = url.searchParams.get("utm_source"), from = url.searchParams.get("from");
    if (utm) out.utm_source = utm.slice(0, 60);
    if (from) out.from = from.slice(0, 40);
    if (referrer) {
      const r = new URL(referrer);
      if (r.origin !== url.origin) out.referrer = r.hostname.slice(0, 80);
    }
  } catch { /* a bad address: nothing */ }
  if (previousPath) out.from_path = String(previousPath).slice(0, 80);
  else if (!out.referrer && !out.utm_source) out.direct = true;
  return out;
}

export function usePricingTracking(billing) {
  const firstBilling = useRef(true);
  useEffect(() => {
    watchSession();
    visit = newVisitId();
    const mine = visit, started = Date.now();
    let deepest = 0, sent = false;
    const src = sourceOf(window.location.href, document.referrer, lastPath());
    visitorCountry().then((country) => trackEvent("pricing_viewed", { visit: mine, ...src, country }));
    const onScroll = () => {
      const h = document.documentElement;
      const pct = Math.round(Math.min(100, ((window.scrollY + window.innerHeight) / Math.max(h.scrollHeight, 1)) * 100));
      if (pct > deepest) deepest = pct;
    };
    onScroll();
    const summary = () => {
      if (sent) return;
      sent = true;
      trackOnLeave("pricing_visit_summary", { visit: mine, seconds: Math.round((Date.now() - started) / 1000), max_scroll_pct: deepest });
    };
    const onHidden = () => { if (document.visibilityState === "hidden") summary(); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", summary);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", summary);
      document.removeEventListener("visibilitychange", onHidden);
      summary(); // left for another page of the app
      if (visit === mine) visit = null;
    };
  }, []);
  useEffect(() => {
    if (firstBilling.current) { firstBilling.current = false; return; }
    trackPricing("pricing_interval", { to: billing });
  }, [billing]);
}

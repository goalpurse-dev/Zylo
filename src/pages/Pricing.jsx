import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Shield } from "lucide-react";
import { openBillingPortal } from "../lib/payments";
import { maxSavingPercent } from "../lib/planPrices";
import { PRICING_PLANS } from "../lib/pricingOutputs";
import { FOCUS, cx } from "../components/ui/zyvo/styles";
import { PricingDataProvider, usePricingData } from "../components/pricing/PricingData";
import PlanCards, { DISPLAY_FONT, formatPlanDate } from "../components/pricing/PlanCards";
import PlanFinder from "../components/pricing/PlanFinder";
import { CompareTable, WhatCanYouCreate } from "../components/pricing/OutputTables";
import { EveryPlanIncludes, Faq, FreePlan, MadeWithZyvo, Topups } from "../components/pricing/PricingExtras";
import { OfferBanner } from "../components/offer/OfferBanners.jsx";
import { LaunchDealBanner } from "../components/offer/LaunchDealBanners.jsx";
import XmasDealBanner from "../components/offer/XmasDealBanner.jsx";
import { useCreatorCount } from "../lib/creatorCount";
import { usePricingTracking } from "../components/pricing/usePricingTracking";
import { usePlanFromEmail } from "../components/pricing/usePlanFromEmail";

// Pricing page at /pricing: public, prerendered, in the sitemap (title,
// description and canonical come from data/routeSeoPolicy.js). Logged-out
// visitors see every plan; logged-in users also see their current plan.
// Lime design, docs/zyvo-lime-tokens.md. Every number comes
// from live data: plan and pack prices from Stripe (plan-prices), credits per
// output from tool_prices quotes, Long Form from tool_prices longform:*, plan
// credits from what the Stripe webhook grants. No counters, urgency or
// testimonials that aren't backed by real data.

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&display=swap";
function useDisplayFont() {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
}

function BillingToggle({ billing, setBilling }) {
  const { prices } = usePricingData();
  const upTo = prices.status === "ready" ? maxSavingPercent(prices.prices) : null;
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0E1012] p-1" role="radiogroup" aria-label="Billing">
        {[["monthly", "Monthly"], ["yearly", "Yearly"]].map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={billing === id} onClick={() => setBilling(id)}
            className={cx("flex items-center gap-2 rounded-lg px-5 py-2 text-[13px] font-bold transition", FOCUS,
              billing === id ? "bg-white text-black" : "text-white/50 hover:bg-white/[0.06] hover:text-white/80")}>
            {label}
            {id === "yearly" && upTo != null && (
              <span className={cx("rounded-full px-1.5 py-0.5 text-[10px] font-black", billing === id ? "bg-lime-300 text-[#11150D]" : "bg-lime-300/15 text-lime-300")}>save up to {upTo}%</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

function ConfirmDowngrade({ planId, onCancel }) {
  const { pay } = usePricingData();
  if (!planId) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center px-4" role="dialog" aria-modal="true" aria-labelledby="downgrade-title">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-md" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-sm rounded-3xl border border-lime-300/[0.13] bg-[#0C0F0D] p-6 shadow-2xl">
        <p id="downgrade-title" className="text-lg font-bold text-white">Confirm downgrade</p>
        <p className="mt-2 text-sm leading-relaxed text-white/50">Switch to <span className="font-semibold text-white">{PRICING_PLANS[planId]?.name}</span>? You keep your current plan until the end of the billing period.</p>
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onCancel} className={cx("flex-1 rounded-xl bg-white/5 py-2.5 text-sm font-semibold text-white/60 hover:bg-white/10", FOCUS)}>Cancel</button>
          <button type="button" disabled={pay.busy != null} aria-busy={pay.busy === "downgrade" || undefined}
            onClick={() => pay.run("downgrade", async () => { const leaving = await openBillingPortal({ flow: "change_plan", returnPath: "/pricing?from=portal" }); if (!leaving) onCancel(); return leaving; })}
            className={cx("flex flex-1 items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-semibold text-black hover:bg-gray-100 disabled:opacity-60", FOCUS)}>
            {pay.busy === "downgrade" && <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/20 border-t-black motion-reduce:animate-none" aria-hidden="true" />}
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * A downgrade is booked for the end of the paid period: say what happens and
 * when, and that the current plan stays until then. "Change" opens the portal.
 */
function ScheduledChangeNotice() {
  const { account, scheduled, pay } = usePricingData();
  if (!scheduled) return null;
  const date = formatPlanDate(scheduled.date);
  const current = PRICING_PLANS[account.plan]?.name;
  const next = PRICING_PLANS[scheduled.plan]?.name;
  const billingWord = scheduled.interval === "year" ? "yearly" : "monthly";
  return (
    <div role="status" data-testid="scheduled-change" className="mx-auto flex w-full max-w-[760px] flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-2xl border border-lime-300/25 bg-lime-300/[0.06] px-4 py-3 text-center text-[13.5px] text-white/80">
      <span>
        {next && next !== current
          ? <>Your plan switches to <span className="font-bold text-white">{next}</span> ({billingWord}) on <span className="font-bold text-white">{date}</span>.{current ? <> You keep {current} until then.</> : null}</>
          : <>Your billing switches to <span className="font-bold text-white">{billingWord}</span> on <span className="font-bold text-white">{date}</span>. Your plan stays the same.</>}
      </span>
      <button type="button" disabled={pay.busy != null}
        onClick={() => pay.run("scheduled", () => openBillingPortal({ flow: "home", returnPath: "/pricing?from=portal" }))}
        className={cx("rounded-lg border border-white/15 px-3 py-1 text-[12.5px] font-bold text-white/80 hover:text-white disabled:opacity-60", FOCUS)}>
        Change
      </button>
    </div>
  );
}

function PricingBody({ billing, setBilling, suggested }) {
  const { account } = usePricingData();
  const [askPlan, setAskPlan] = useState(null);
  const creators = useCreatorCount();
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-14 px-4 pb-28 pt-10 sm:px-6 md:gap-20 md:pb-20 md:pt-16">
      {!account.hasSub && !account.isPaid && <LaunchDealBanner />}
      <XmasDealBanner account={account} billing={billing} setBilling={setBilling} />
      <OfferBanner />
      <header className="flex flex-col items-center gap-6 text-center">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-lime-300">Pricing</p>
          <h1 style={DISPLAY_FONT} className="mt-2 text-balance text-[44px] font-extrabold uppercase leading-[0.95] text-white sm:text-[64px]">
            Make more videos <span className="text-lime-300">every month.</span>
          </h1>
          <p className="mx-auto mt-3 max-w-[52ch] text-[14px] text-white/50">Every number on this page comes from today&apos;s live prices.</p>
          {/* the same real count as the landing page (public_creator_count, rounded down to the thousand) */}
          <p className="mt-2 text-[12px] font-semibold text-white/35">{creators.toLocaleString("en-US")}+ creators signed up</p>
        </div>
        <BillingToggle billing={billing} setBilling={setBilling} />
      </header>

      <div className="flex flex-col gap-5">
        <ScheduledChangeNotice />
        <PlanCards onAskDowngrade={setAskPlan} suggested={suggested} />
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="inline-flex items-center gap-2 text-[12.5px] text-white/50">
            <Shield className="h-4 w-4 text-lime-300" aria-hidden="true" />
            Not happy in 7 days? <span className="font-semibold text-white/80">Unused credits refunded.</span>
          </p>
          <p className="text-[11px] text-white/30">Quality tiers apply to Zyvo&apos;s templates and Long Form. Stripe-secured checkout · cancel anytime.</p>
        </div>
      </div>

      {!account.loading && account.isPaid && <Topups />}
      <PlanFinder />
      <WhatCanYouCreate />
      <CompareTable onAskDowngrade={setAskPlan} />
      <MadeWithZyvo />
      <EveryPlanIncludes />
      <FreePlan />
      <Faq />

      <footer className="flex justify-center border-t border-white/[0.05] pt-6">
        <Link to="/" className={cx("rounded-xl bg-white/[0.04] px-5 py-2.5 text-sm font-medium text-white/45 hover:text-white/70", FOCUS)}>← Back to workspace</Link>
      </footer>
      <ConfirmDowngrade planId={askPlan} onCancel={() => setAskPlan(null)} />
    </div>
  );
}

export default function Pricing() {
  // Monthly first: the price on the card is the amount checkout charges.
  // Yearly is one click away and shows its full yearly total.
  const [billing, setBilling] = useState("monthly");
  useDisplayFont();
  usePricingTracking(billing); // views, switches, clicks and one summary per visit (funnel_events)
  const suggested = usePlanFromEmail(); // the pricing emails' button: that plan's card is marked
  return (
    <PricingDataProvider billing={billing}>
      <section className="relative min-h-screen bg-[#0B0D0F] text-white">
        <PricingBody billing={billing} setBilling={setBilling} suggested={suggested} />
      </section>
    </PricingDataProvider>
  );
}

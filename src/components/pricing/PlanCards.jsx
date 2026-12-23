import { Check } from "lucide-react";
import { startCheckout, openBillingPortal } from "../../lib/payments";
import { PLAN_PRICE_IDS } from "../../../supabase/functions/_shared/stripePlanPrices.js";
import { PLAN_ORDER, PRICING_PLANS } from "../../lib/pricingOutputs";
import { formatMoney, planPriceView } from "../../lib/planPrices";
import KeyButton from "../ui/zyvo/KeyButton";
import { cx } from "../ui/zyvo/styles";
import { toast } from "sonner";
import { LoadError, Num, PLAN_BEFORE_PORTAL_KEY, PLAN_COPY, usePricingData } from "./PricingData";
import { OfferCredits } from "../offer/OfferBanners.jsx";
import { CLAUDE_TOWN_SECONDS, PLAN_OUTPUT_UNITS, planOutputs } from "../../data/planEquivalents";
import { LAUNCH_DEAL, launchDealForViewer, launchDealPrice, useLaunchDeal } from "../../lib/useLaunchDeal";
import { XMAS_DEAL, xmasDealForViewer, xmasDealPrice, useXmasDeal } from "../../lib/useXmasDeal";

// (owner 2026-12-16) the Christmas deal's winter touch on the price cards: a few snow dots and a frosty top edge.
const FROST = "radial-gradient(circle at 14% 10%, rgba(255,255,255,.55) 0 1px, transparent 1.6px), radial-gradient(circle at 62% 6%, rgba(255,255,255,.4) 0 1px, transparent 1.6px), radial-gradient(circle at 86% 16%, rgba(255,255,255,.5) 0 1.2px, transparent 1.8px), radial-gradient(circle at 36% 20%, rgba(255,255,255,.3) 0 1px, transparent 1.6px), linear-gradient(180deg, rgba(214,236,255,.10), transparent 38%)";
/** The Christmas deal for this viewer on this card's billing: { on, countdown, percentOff }. */
function useXmasCard(account, billing, planId) {
  const xmas = useXmasDeal();
  const forMe = xmasDealForViewer(xmas.live, account) && XMAS_DEAL.plans.includes(planId);
  return { ...xmas, forMe, onPrice: forMe && billing === XMAS_DEAL.billing };
}

export const DISPLAY_FONT = { fontFamily: "'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif", fontStretch: "condensed" };

const TINTS = {
  starter: "border-white/[0.09] bg-[#111314]",
  pro: "border-lime-300/40 bg-[linear-gradient(170deg,rgba(190,242,100,0.10)_0%,rgba(190,242,100,0.03)_38%,#0E110D_100%)] shadow-[0_0_0_1px_rgba(190,242,100,0.06),0_24px_60px_rgba(0,0,0,0.45)]",
  generative: "border-lime-500/20 bg-[linear-gradient(170deg,#18230F_0%,#0F150D_45%,#0A0D0B_100%)]",
};

// (2026-12-19) the "Soon" social-post lines are gone: Publish is not released (src/data/unreleasedFeatures.js), and the
// page shows only what a customer can use today.
const PLAN_FEATURES = {
  starter: [{ text: "Watermark-free exports" }],
  pro: [{ text: "Faster queue on busy days" }, { text: "Priority support" }],
  generative: [{ text: "First in the queue on busy days" }, { text: "Priority support" }],
};

/**
 * Buys a plan, or opens the plan change in the billing portal for someone who
 * already has a subscription. A logged-out visitor goes to sign-up and continues
 * to checkout afterwards with the same plan and billing (lib/payments).
 * Run it through pay.run (usePricingData): resolves true when the browser is
 * leaving the page, and throws for pay.run to show.
 */
export async function subscribe({ planId, billing, account, onAskDowngrade }) {
  if (!PLAN_PRICE_IDS[planId]?.[billing]) return false;
  // A failed payment comes first: Stripe would charge a plan change to the same card.
  if (account.pastDue) {
    toast.info("Your last payment didn't go through. Update your card first, then you can switch plans.");
    return openBillingPortal({ flow: "payment_method", returnPath: "/pricing?from=portal" });
  }
  // Subscribers change plan in the portal's plan picker: an upgrade is charged
  // (prorated) and applies at once, a downgrade waits for the end of the period.
  if (account.hasSub) {
    try { sessionStorage.setItem(PLAN_BEFORE_PORTAL_KEY, account.plan); } catch { /* no storage: no "you're on Pro now" toast */ }
    return openBillingPortal({ flow: "change_plan", returnPath: "/pricing?from=portal" });
  }
  if (!account.lapsed && PLAN_ORDER.indexOf(planId) < PLAN_ORDER.indexOf(account.plan)) { onAskDowngrade?.(planId); return false; }
  return startCheckout({ type: "subscription", planId, billing });
}

/** True when this is the plan the viewer has now (a lapsed subscription's plan can be bought again). */
export const isCurrentPlan = (account, planId) => account.signedIn && !account.lapsed && account.plan === planId;

/** "4 Nov 2026" from unix seconds. */
export const formatPlanDate = (unixSeconds) => new Date(unixSeconds * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "€180 billed yearly" for the yearly choice, null for monthly or while prices load. */
export function yearlyTotalLabel(prices, planId, billing) {
  if (billing !== "yearly" || prices.status !== "ready") return null;
  return `${formatMoney(planPriceView(prices.prices, planId, "yearly").billedYearly, prices.prices.currency)} billed yearly`;
}

/** The plan card's "what else" lines (after the In This Town lead): one line each, the shared calculation's order. */
const MORE_LINES = ["scary", "wheel", "story", "images"];
const unitOf = (id) => PLAN_OUTPUT_UNITS.find((u) => u.id === id);

/**
 * The credits box: credits, then In This Town first (made on Zyvo / with the Claude connection, the landing page's
 * words), then what else the same credits make. Every count is planOutputs() (_shared/planEquivalents.js): the prices
 * we charge, rounded down, each on its own.
 */
function CreditsBox({ planId }) {
  const credits = PRICING_PLANS[planId].credits;
  const out = planOutputs(credits);
  const n = (v) => v.toLocaleString("en-US");
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-black/25 p-4">
      <p className="text-[22px] font-black leading-none tracking-[-0.02em] text-white tabular-nums">
        <OfferCredits credits={credits} /> <span className="text-[13px] font-bold tracking-normal text-white/55">credits / month</span>
      </p>
      <p className="mt-3 rounded-xl border border-lime-300/20 bg-lime-300/[0.06] px-3 py-2 text-[13.5px] leading-snug text-white/85" data-testid="plan-town-line">
        About <b className="text-lime-300">{n(out.town)} In This Town videos</b> made on Zyvo, or about <b className="text-lime-300">{n(out.townClaude)}</b> with the Claude connection ({CLAUDE_TOWN_SECONDS} s each)
      </p>
      <ul className="mt-2.5 space-y-1 text-[13px] leading-snug text-white/70" data-testid="plan-equivalents">
        {MORE_LINES.map((id) => {
          const u = unitOf(id);
          return <li key={id}>≈ <b className="text-white/90 tabular-nums">{n(out[id])}</b> {u.label}{u.basis === "image" ? "" : ` (${u.basis})`}</li>;
        })}
      </ul>
      <p className="mt-2.5 text-[10.5px] leading-relaxed text-white/35">
        Each line on its own, or any mix. From the prices we charge today, rounded down.
      </p>
    </div>
  );
}

function TierStrip({ planId }) {
  const have = PLAN_COPY[planId].tiers;
  return (
    <div>
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.07] bg-[#0E1012] p-1" aria-label={`Quality tiers: ${have.map((t) => t.toUpperCase()).join(" + ")}`}>
        {["v2", "v3", "v4"].map((t) => {
          const on = have.includes(t);
          return (
            <span key={t} className={cx("rounded-lg py-1.5 text-center text-[11px] font-black tracking-wide", on ? "bg-lime-300/15 text-lime-300" : "text-white/20 line-through decoration-white/20")}>
              {t.toUpperCase()}
            </span>
          );
        })}
      </div>
      <p className="mt-1.5 text-[10.5px] text-white/35">Quality for templates and Long Form: {have.map((t) => t.toUpperCase()).join(" + ")}</p>
    </div>
  );
}

function PriceBlock({ planId }) {
  const { prices, billing, account } = usePricingData();
  const deal = useLaunchDeal();
  const xmas = useXmasCard(account, billing, planId);
  const view = prices.status === "ready" ? planPriceView(prices.prices, planId, billing) : null;
  if (prices.status === "error") return <LoadError what="prices" onRetry={prices.retry} />;
  const money = (n, opts) => formatMoney(n, prices.prices?.currency, opts);
  // The Christmas deal (lib/useXmasDeal): monthly, the first month's price with the real one struck through.
  if (view && xmas.onPrice) {
    const first = xmasDealPrice(view.perMonth);
    return (
      <div data-testid="xmas-deal-price">
        <div className="flex items-end gap-2">
          <span className="mb-1.5 text-[18px] font-bold text-white/35 line-through decoration-[#ff9b9b]/70" aria-label={`Normal price ${money(view.perMonth)}`}>{money(view.perMonth)}</span>
          <span className="text-[46px] font-black leading-none tracking-[-0.04em] text-white tabular-nums">{money(first)}</span>
          <span className="mb-1.5 text-[13px] font-semibold text-white/45">first month</span>
        </div>
        <p className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[12px] font-bold text-[#cfe8ff]">
          <span className="rounded-md bg-[#ff9b9b] px-1.5 py-0.5 text-[11px] font-black text-[#2a0d0d]">{xmas.percentOff}% off</span>
          ends in <span className="font-mono tabular-nums">{xmas.countdown}</span>
        </p>
        <p className="mt-1 text-[12px] text-white/40">then {money(view.perMonth)}/month · billed monthly</p>
      </div>
    );
  }
  // The launch deal (lib/useLaunchDeal): Starter monthly, the first month's price with the real one struck through.
  if (view && planId === LAUNCH_DEAL.plan && billing === LAUNCH_DEAL.billing && launchDealForViewer(deal, account)) {
    const first = launchDealPrice(view.perMonth);
    return (
      <div data-testid="launch-deal-price">
        <div className="flex items-end gap-2">
          <span className="mb-1.5 text-[18px] font-bold text-white/30 line-through decoration-white/40" aria-label={`Normal price ${money(view.perMonth)}`}>{money(view.perMonth)}</span>
          <span className="text-[46px] font-black leading-none tracking-[-0.04em] text-white tabular-nums">{money(first)}</span>
          <span className="mb-1.5 text-[13px] font-semibold text-white/45">first month</span>
        </div>
        <p className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[12px] font-bold text-lime-300">
          <span className="rounded-md bg-lime-300 px-1.5 py-0.5 text-[11px] font-black text-[#0B0D0F]">{deal.percentOff}% off</span>
          Launch deal, new customers · ends in <span className="font-mono tabular-nums">{deal.countdown}</span>
        </p>
        <p className="mt-1 text-[12px] text-white/40">then {money(view.perMonth)}/month · billed monthly</p>
      </div>
    );
  }
  return (
    <div>
      <div className="flex items-end gap-2">
        {view?.crossedOut != null && <span className="mb-1.5 text-[18px] font-bold text-white/30 line-through decoration-white/40" aria-label={`Monthly price ${money(view.crossedOut)}`}>{money(view.crossedOut)}</span>}
        <span className="text-[46px] font-black leading-none tracking-[-0.04em] text-white tabular-nums">
          <Num status={prices.status} value={view?.perMonth} format={(v) => money(v)} />
        </span>
        <span className="mb-1.5 text-[13px] font-semibold text-white/45">/month</span>
      </div>
      {/* Yearly: the amount checkout will charge, as plain as the monthly figure above. */}
      {billing === "yearly" && (
        <p className="mt-1.5 text-[14px] font-bold text-white/90" data-testid="yearly-total">
          <Num status={prices.status} value={view?.billedYearly} format={(v) => money(v)} /> billed yearly
        </p>
      )}
      <p className="mt-1 text-[12px] text-white/40">
        {billing === "yearly" ? "one payment a year" : "billed monthly"} · ≈ <Num status={prices.status} value={view?.perDay} format={(v) => money(v, { cents: true })} /> a day
      </p>
    </div>
  );
}

function SavingLine({ planId }) {
  const { prices, billing } = usePricingData();
  if (prices.status !== "ready") return null;
  const view = planPriceView(prices.prices, planId, "yearly");
  const money = formatMoney(view.savingAmount, prices.prices.currency);
  return (
    <p className={cx("text-center text-[12px] font-semibold", billing === "yearly" ? "text-lime-300" : "text-white/40")}>
      {billing === "yearly" ? `Save ${money} compared to monthly (${view.savingPercent}%)` : `Pay yearly to save ${money} (${view.savingPercent}%)`}
    </p>
  );
}

export function PlanCard({ planId, onAskDowngrade, suggested = false }) {
  const { account, billing, prices, pay, scheduled } = usePricingData();
  const copy = PLAN_COPY[planId];
  const recommended = Boolean(copy.badge);
  const isCurrent = isCurrentPlan(account, planId);
  const yearlyTotal = yearlyTotalLabel(prices, planId, billing);
  // A downgrade to this plan is already booked for the end of the paid period.
  const switchingHere = Boolean(scheduled) && scheduled.plan === planId && !isCurrent;
  const name = PRICING_PLANS[planId].name;
  const xmas = useXmasCard(account, billing, planId);
  const label = switchingHere ? `Switching here on ${formatPlanDate(scheduled.date)}`
    : account.pastDue ? "Update card to switch"
    : account.hasSub ? `Switch to ${name}` : `Get ${name}`;
  return (
    <article
      aria-labelledby={`plan-${planId}`}
      className={cx("relative flex flex-col gap-4 rounded-[24px] border p-5 sm:p-6", TINTS[planId], xmas.forMe && "overflow-hidden", suggested && "scroll-mt-24 ring-2 ring-lime-300 ring-offset-4 ring-offset-[#0B0D0F]")}
      data-suggested={suggested ? "1" : undefined}
      data-xmas={xmas.forMe ? "1" : undefined}
    >
      {xmas.forMe && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-40 rounded-t-[24px] border-t border-[#d6ecff]/40" style={{ backgroundImage: FROST }} />}
      <header className="relative">
        {/* The badge row keeps every card's name and credits box on the same line on desktop. */}
        <div className="mb-3 flex min-h-[23px] flex-wrap items-center gap-1.5">
          {suggested && <span className="inline-block rounded-full bg-white px-2.5 py-1 text-[9.5px] font-black uppercase tracking-wide text-[#11150D]">Suggested in your email</span>}
          {recommended && <span className="inline-block rounded-full bg-lime-300 px-2.5 py-1 text-[9.5px] font-black uppercase tracking-wide text-[#11150D]">{copy.badge}</span>}
          {xmas.forMe && <span className="inline-flex items-center gap-1 rounded-full border border-[#d6ecff]/30 bg-[#d6ecff]/10 px-2.5 py-1 text-[9.5px] font-black uppercase tracking-wide text-[#e3f2ff]" data-testid="xmas-tag"><span aria-hidden="true">❄</span> Christmas deal</span>}
        </div>
        <h2 id={`plan-${planId}`} style={DISPLAY_FONT} className={cx("text-[34px] font-extrabold uppercase leading-none tracking-[0.01em]", recommended ? "text-lime-300" : "text-white")}>
          {PRICING_PLANS[planId].name}
        </h2>
        <p className="mt-1.5 text-[13px] text-white/50">{copy.line}</p>
      </header>

      <CreditsBox planId={planId} />
      <PriceBlock planId={planId} />

      {isCurrent ? (
        <KeyButton variant="outline" disabled>{scheduled ? `Current plan until ${formatPlanDate(scheduled.date)}` : "Current plan"}</KeyButton>
      ) : (
        <KeyButton
          variant={switchingHere ? "outline" : recommended ? "lime" : "white"}
          busy={pay.busy === `plan:${planId}`}
          disabled={pay.busy != null}
          onClick={() => pay.run(`plan:${planId}`, () => subscribe({ planId, billing, account, onAskDowngrade }))}
        >
          <span className="flex flex-col items-center leading-tight">
            <span>{label}</span>
            {yearlyTotal && !account.hasSub && <span className="text-[11px] font-semibold opacity-70">{yearlyTotal}</span>}
          </span>
        </KeyButton>
      )}
      <SavingLine planId={planId} />
      <TierStrip planId={planId} />

      <ul className="space-y-2 border-t border-white/[0.06] pt-4">
        {PLAN_FEATURES[planId].map((f) => (
          <li key={f.text} className="flex items-center gap-2.5 text-[13px] text-white/70">
            <Check className={cx("h-4 w-4 shrink-0", recommended ? "text-lime-300" : "text-lime-300/70")} aria-hidden="true" />
            <span>{f.text}</span>
            {f.soon && <span className="ml-auto shrink-0 rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white/40">Soon</span>}
          </li>
        ))}
      </ul>
    </article>
  );
}

export default function PlanCards({ onAskDowngrade, suggested = null }) {
  return (
    // same order on phones and desktop: Starter, Pro, Generative (owner 2026-12-22; Pro no longer jumps to the top on phones)
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-start lg:gap-5">
      {PLAN_ORDER.map((id) => <PlanCard key={id} planId={id} onAskDowngrade={onAskDowngrade} suggested={id === suggested} />)}
    </div>
  );
}

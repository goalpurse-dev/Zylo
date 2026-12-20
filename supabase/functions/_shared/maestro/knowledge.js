// What Maestro knows about Zyvo itself (owner 2026-11-26): plans, credits, what credits buy, every studio and template,
// Rewards, Affiliate, Use with Claude, the credit rules and how to cancel. BUILT FROM THE REAL DATA, never typed in:
//   prices            live from Stripe (the plan-prices function, the same numbers the pricing page shows)
//   plan credits      _shared/stripePlanPrices.js       template prices   _shared/director/styles.js (creditsFor)
//   plan words, FAQ   _shared/billingPolicy.js          equivalents       _shared/planEquivalents.js
//   Rewards           _shared/rewards/config.js         Affiliate         _shared/affiliate/config.js
//   sign-up bonus     _shared/signupBonus.js            offers            _shared/offer.js, _shared/launchDeal.js
//   Use with Claude   _shared/zyvoMcp/config.js         Maestro's limits  ./brain.js (passed in)
// Plain JS, so the Node tests check every number against the same files.
import { SCARY_EPISODE_PRICE, STUDIOS, STYLES, creditsFor } from "../director/styles.js";
import { PLAN_CREDITS, TOPUP_CREDITS } from "../stripePlanPrices.js";
import { BILLING_FAQ, FAILED_RUNS, FREE_PLAN, PLAN_FIT, PLAN_LINES, WHERE_TO_CANCEL } from "../billingPolicy.js";
import { CLAUDE_TOWN_SECONDS, CUTAWAY_CREDITS, CUTAWAY_SECONDS, PLAN_OUTPUT_UNITS, QUICK_IMAGE_CREDITS, TOWN_SECONDS, planOutputs } from "../planEquivalents.js";
import { XMAS_DEAL, xmasDealLive, xmasDealPrice } from "../xmasDeal.js";
import { TOWN_LENGTHS, townPrice } from "../director/styles.js";
import { REWARDS } from "../rewards/config.js";
import { LIVE } from "../liveFeatures.js";
import { AFFILIATE } from "../affiliate/config.js";
import { SIGNUP_BONUS } from "../signupBonus.js";
import { OFFER, offerLive } from "../offer.js";
import { LAUNCH_DEAL, launchDealLive, launchDealPrice } from "../launchDeal.js";
import { FINISH_CREDITS, VIDEO_CREDITS, WRITE_SCRIPT_CREDITS } from "../zyvoMcp/config.js";
import { PREMADE } from "../cutaway/topics.js";

export const PLAN_ORDER = Object.freeze(["starter", "pro", "generative"]);
export const PLAN_NAMES = Object.freeze({ starter: "Starter", pro: "Pro", generative: "Generative" });
export const PACK_NAMES = Object.freeze({ mini: "Mini", standard: "Standard", max: "Max" });
const fmt = (n) => Number(n).toLocaleString("en-US");

/** "€18" / "€14.40": whole amounts without cents, like the pricing page */
export function money(amount, currency = "eur") {
  if (amount == null || !Number.isFinite(Number(amount))) return null;
  const whole = Number.isInteger(Number(amount));
  return new Intl.NumberFormat("en-IE", { style: "currency", currency: String(currency).toUpperCase(), minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(Number(amount));
}

const lengthLabel = (sec) => (sec < 60 ? `${sec} s` : `${sec / 60} min`);
/** credits per video at each length; In This Town is one flat price at every length */
export function videoPrices(style) {
  if (style.planningOnly) return [];
  if (style.engine?.direct === "town") return TOWN_LENGTHS.map((s) => ({ seconds: s, credits: townPrice(s), label: `${s} s`, exact: true }));
  return style.lengths.map((seconds) => ({ seconds, credits: creditsFor(style, seconds), label: lengthLabel(seconds), exact: false }));
}
/** how many videos `credits` make, rounded down */
export const videosFor = (credits, perVideo) => (perVideo > 0 ? Math.floor(credits / perVideo) : 0);

/** the plan facts Maestro and its cards use: { plan, name, credits, monthly, yearly, currency } (prices may be null) */
export function planFacts(prices) {
  return PLAN_ORDER.map((plan) => ({
    plan, name: PLAN_NAMES[plan], credits: PLAN_CREDITS[plan],
    monthly: prices?.plans?.[plan]?.monthly ?? null, yearly: prices?.plans?.[plan]?.yearly ?? null, currency: prices?.currency ?? "eur",
  }));
}
export function packFacts(prices) {
  return Object.keys(TOPUP_CREDITS).map((pack) => ({ pack, name: PACK_NAMES[pack] ?? pack, credits: TOPUP_CREDITS[pack], price: prices?.topups?.[pack]?.price ?? null, currency: prices?.currency ?? "eur" }));
}

/** offers running right now (from the code that applies them at checkout); [] = no discount of any kind */
export function liveOffers(at = Date.now(), prices = null) {
  const out = [];
  if (launchDealLive(at)) {
    const m = prices?.plans?.[LAUNCH_DEAL.plan]?.monthly;
    out.push(`${PLAN_NAMES[LAUNCH_DEAL.plan]} monthly: ${LAUNCH_DEAL.percentOff}% off the first month${m != null ? ` (${money(launchDealPrice(m), prices.currency)} instead of ${money(m, prices.currency)})` : ""}, until ${new Date(LAUNCH_DEAL.endsAt).toUTCString()}.`);
  }
  // (2026-12-19) the Christmas deal (_shared/xmasDeal.js, the file checkout reads): monthly plans, no active paid plan
  if (xmasDealLive(at)) {
    const first = XMAS_DEAL.plans.map((id) => { const m = prices?.plans?.[id]?.monthly; return m != null ? `${PLAN_NAMES[id]} ${money(xmasDealPrice(m), prices.currency)} instead of ${money(m, prices.currency)}` : null; }).filter(Boolean);
    out.push(`Christmas deal: ${XMAS_DEAL.percentOff}% off the first month of ${XMAS_DEAL.plans.map((id) => PLAN_NAMES[id]).join(", ")} (monthly only)${first.length ? ` (${first.join("; ")})` : ""}, for accounts without an active paid plan, applied by itself at checkout, no code. Renewals are full price. Until ${new Date(XMAS_DEAL.endsAt).toUTCString()}.`);
  }
  if (offerLive(at)) out.push(`+${OFFER.bonusCredits} bonus credits on any plan upgrade, until ${new Date(OFFER.endsAt).toUTCString()}.`);
  return out;
}

/** the knowledge block of Maestro's prompt */
export function zyvoKnowledge({ prices = null, at = Date.now(), maestroLimits = null, styles = STYLES, live = LIVE, cutaway = null } = {}) {
  const plans = planFacts(prices);
  // Cutaway's switch (maestro-api reads it; brain.js cutawayState): unknown = custom topics off, the coded ready-made ones
  const cw = cutaway ?? { customOpen: false, topics: PREMADE.filter((t) => t.layout).map((t) => t.topic) };
  const cur = prices?.currency ?? "eur";
  const priced = Boolean(prices?.plans);
  const L = [];
  L.push("ZYVO FACTS. These come from Zyvo's own pricing data. Use ONLY these numbers; if a number isn't here, say you're not sure and point to the pricing page.");
  L.push("");
  L.push(`PLANS (monthly credits are added to the balance every month; prices ${priced ? (prices.vatIncluded ? "include VAT" : "are before VAT") : "are on the pricing page"}):`);
  for (const p of plans) {
    // the pricing page's plan-card counts, word for word (the same shared calculation, _shared/planEquivalents.js)
    const eq = planOutputs(p.credits);
    const price = priced ? `${money(p.monthly, cur)} a month, or ${money(p.yearly, cur)} a year (${money(Math.round((p.yearly / 12) * 100) / 100, cur)} a month)` : "price: see the pricing page";
    const more = PLAN_OUTPUT_UNITS.filter((u) => u.id !== "town" && u.id !== "townClaude").map((u) => `≈ ${fmt(eq[u.id])} ${u.label}${u.basis === "image" ? "" : ` (${u.basis})`}`).join(", ");
    L.push(`- ${p.name}: ${price}. ${fmt(p.credits)} credits a month. ${PLAN_LINES[p.plan].line} Best for: ${PLAN_FIT[p.plan]}. ${fmt(p.credits)} credits ≈ ${eq.town} ${TOWN_SECONDS}-second In This Town videos made on Zyvo, or ≈ ${eq.townClaude} with the Claude connection (${CLAUDE_TOWN_SECONDS} s each). Or instead: ${more}. Each number on its own, rounded down.`);
  }
  L.push("- There is no plan above Generative. Someone running several channels takes Generative and adds credit packs when needed.");
  L.push(`- Free: ${FREE_PLAN}`);
  L.push(`CREDIT PACKS (one-time, they never expire): ${packFacts(prices).map((k) => `${k.name}: ${fmt(k.credits)} credits${k.price != null ? ` for ${money(k.price, cur)}` : ""}`).join("; ")}.`);
  L.push("");
  L.push("WHAT EACH TEMPLATE COSTS, AND HOW MANY A PLAN'S MONTHLY CREDITS MAKE (credits ÷ price, rounded down; use these counts, never your own math):");
  for (const s of styles) {
    // (owner 2026-12-03) Scary Stories is made for real (its page, or offer_scary here): one flat price per episode
    if (s.directMake) { L.push(`- ${s.name}: ${SCARY_EPISODE_PRICE} credits per episode (70-80 s, first-person horror, 2-5 episodes per story) → ${plans.map((p) => `${p.name} ${videosFor(p.credits, SCARY_EPISODE_PRICE)}`).join(", ")} episodes. Accounts that never paid get their FIRST episode free.`); continue; }
    if (s.planningOnly) { L.push(`- ${s.name}: story planning and episode previews are available. Video rendering is not available yet.`); continue; }
    // Cutaway: customers make the ready-made topics (custom topics are not open to them: cutaway-api customOpen)
    if (s.id === "cutaway-explainer") { L.push(`- ${s.name} (paid plans): ready-made topics, ${CUTAWAY_SECONDS} s: ${fmt(CUTAWAY_CREDITS)} credits → ${plans.map((p) => `${p.name} ${videosFor(p.credits, CUTAWAY_CREDITS)}`).join(", ")}.${cw.customOpen ? "" : ` Only these ready-made topics right now: ${cw.topics.join(", ")}. Your own topic is not open yet: never plan or offer one.`}`); continue; }
    const rows = videoPrices(s).map((v) => `${v.label}: ${v.exact ? "" : "about "}${fmt(v.credits)} credits → ${plans.map((p) => `${p.name} ${videosFor(p.credits, v.credits)}`).join(", ")}`);
    L.push(`- ${s.name}${s.tier === "paid" ? " (paid plans)" : ""}: ${rows.join(" | ")}`);
  }
  L.push(`- Quick image: ${QUICK_IMAGE_CREDITS} credits each → ${plans.map((p) => `${p.name} ${videosFor(p.credits, QUICK_IMAGE_CREDITS)}`).join(", ")}. Quick clips (5-10 s, no voice): the card shows the exact price.`);
  L.push(`- In This Town, made in this chat: exactly ${TOWN_LENGTHS.map((s) => `${s} s ${townPrice(s)} credits`).join(", ")} (60 to 120 seconds; the button shows the same number). Other prices are our estimates: the template's page shows the exact price before anything is charged.`);
  L.push("");
  L.push("STUDIOS: " + STUDIOS.map((s) => `${s.name} (${s.line})`).join("; ") + ".");
  L.push("");
  L.push("CREDITS AND BILLING RULES (say them like this, nothing more):");
  for (const f of BILLING_FAQ) L.push(`- ${f.q} ${f.a}`);
  L.push(`- Failed videos: ${FAILED_RUNS}`);
  L.push(`- How to cancel: ${WHERE_TO_CANCEL}`);
  L.push("");
  const offers = liveOffers(at, prices);
  L.push(`OFFERS RIGHT NOW: ${offers.length ? offers.join(" ") : "No discount or coupon is running."} New accounts: +${SIGNUP_BONUS.credits} bonus credits on their first plan if they buy within ${SIGNUP_BONUS.days} days of signing up. Never mention any other discount.`);
  L.push("");
  const t = REWARDS.videoTiers;
  // only what is live (_shared/liveFeatures.js): a program that isn't live yet is never explained or offered
  if (live.rewards) L.push(`REWARDS (free credits; earning needs a paid plan, free accounts can look): post a video made with Zyvo; when it reaches ${t.map((x) => `${fmt(x.views)} views → ${fmt(x.credits)} credits`).join(", ")} (a re-check pays only the difference; up to ${REWARDS.submissionsPerWeek} video links a week). Invite a friend: when their FIRST purchase goes through you get ${REWARDS.invite.inviterCredits} credits and they get ${REWARDS.invite.friendCredits} (up to ${REWARDS.invite.maxPerMonth} invite rewards a month). On the Rewards page.`);
  if (live.affiliate) L.push(`AFFILIATE (for creators who share Zyvo): ${Math.round(AFFILIATE.cashRate * 100)}% in cash or ${Math.round(AFFILIATE.creditRate * 100)}% in credits of a referred person's FIRST payment, available after ${AFFILIATE.holdDays} days; cash is paid by PayPal or Wise from ${money(AFFILIATE.minCashPayoutEur, "eur")}. People who sign up with your code get ${AFFILIATE.signupBonusCredits} free credit${AFFILIATE.signupBonusCredits === 1 ? "" : "s"}; the affiliate gets nothing for a sign-up, only the commission. On the Affiliate page.`);
  L.push(`USE WITH CLAUDE: connect Zyvo to your own Claude (the Use with Claude page) and make In This Town videos from there. The free Zyvo Studio Kit builds the story in your own Roblox Studio for free (you record it). Through Claude, Zyvo can write the script (${WRITE_SCRIPT_CREDITS} credits), make the voice (a few credits), finish your recording (${FINISH_CREDITS} credits), or make the whole video in Zyvo (${VIDEO_CREDITS} credits).`);
  if (maestroLimits) L.push(`MAESTRO (this chat): included in every plan. Messages a day: Free ${maestroLimits.free}, Starter ${maestroLimits.starter}, Pro ${maestroLimits.pro}, Generative ${maestroLimits.generative}.`);
  return L.join("\n");
}

/** the one-line account note for this turn (plan, balance, subscription): never cached, never shown */
export function accountLine(u) {
  if (!u) return "ACCOUNT: not known.";
  const plan = PLAN_NAMES[u.plan] ?? "Free";
  const free = u.freeVideo ? " FREE VIDEO: this account has ONE free In This Town video waiting. Offer it (plan it, then offer_generate as usual): the card says \"Make my free video\", writes the whole script for free and makes the first 10 seconds now; the rest is made free once they pick a plan. Never quote credits for that video." : "";
  // (owner 2026-12-03) the free first Scary Stories episode (scary_free_status = OK)
  const scary = u.scaryFree ? ` FREE SCARY EPISODE: this account's first Scary Stories episode is free (0 credits instead of ${SCARY_EPISODE_PRICE}); it is one of our stories as it is (no own idea: that comes with a paid plan), kept for 4 days, and episode 2 needs a plan. Offer it with offer_scary when they want a Scary Story.` : "";
  // (owner 2026-12-09) wheel prizes waiting (won on the Zyvo wheel; each one free video of that template)
  const prizes = Array.isArray(u.prizes) && u.prizes.length ? ` WHEEL PRIZES: this account won ${u.prizes.map((p) => `"${p.label}" (prize_id ${p.id}, template ${p.template}, ${p.length} s)`).join(", ")}. Each one is one free video of that template, nothing charged. When they want to make a video, or ask what to make, steer them to use a prize first: call offer_prize with its prize_id (its card has the Create now button that opens the right page with the prize applied, the price shows Free). Never quote credits for a prize video.` : "";
  return `ACCOUNT (this user, now): plan ${plan}${u.hasSub ? " (an active subscription)" : ""}; balance ${u.credits == null ? "unknown" : `${fmt(u.credits)} credits`}.${free}${scary}${prizes}`;
}

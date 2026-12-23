// The pricing-page emails (owner, 2026-12-23): for someone who said yes to emails, never paid, and
//   a  stayed 10+ seconds on the pricing page or came back to it, or   b  ran out of credits making something
// without opening checkout. Counted from that moment:
//   1  24 hours   a: which plan fits what they answered at sign-up; b: what they were short and the cheapest plan that
//                 covers it. No discount.
//   2  4 days     one example video and 10% off their first payment, any plan, 48 hours (PRICING_OFFER, checkoutOffer.js)
// Opening checkout ends it for good: the checkout emails take over. The database picks the people and keeps the rules
// (20270111100000_pricing_emails.sql). Pure: timing, plan choice and texts are tested in node.
import { checkoutEmailPage } from "./checkoutEmailLayout.js";
import { checkoutOfferPrice, PRICING_OFFER } from "./checkoutOffer.js";
import { offerEnds, PLAN_NAMES } from "./checkoutReminders.js";
import { APP_URL, NIKO_ROOT_SENDER } from "./emailRules.js";
import { PLAN_OUTPUT_UNITS, planOutputs } from "./planEquivalents.js";
import { PLAN_CREDITS } from "./stripePlanPrices.js";

const H = 3600000;
export const STEPS = Object.freeze([1, 2]);
// when each email may go; a limit in the way (one marketing email a day, the first 24 hours after sign-up, a site offer)
// is waited out for 48 hours, then that email is skipped
export const TIMING = Object.freeze({ 1: { fromH: 24, untilH: 72 }, 2: { fromH: 96, untilH: 144 } });
export const PLAN_ORDER = Object.freeze(["starter", "pro", "generative"]);
export const LONG_FORM_MINUTES = 10; // the pricing page's own Long Form example (pricingMath LONG_FORM_HEADLINE_MINUTES)

/** What to do now for one series → { send: step } | { skip: step, why } | { wait: true } | { done: true }. sends: [{ step }] */
export function nextAction({ triggerAt, stopped = false }, sends = [], now = Date.now()) {
  const t0 = Date.parse(triggerAt);
  if (stopped || !Number.isFinite(t0)) return { done: true };
  const had = new Set(sends.map((s) => Number(s.step)));
  for (const step of STEPS) {
    if (had.has(step)) continue;
    if (now > t0 + TIMING[step].untilH * H) return { skip: step, why: "too_late" };
    if (now < t0 + TIMING[step].fromH * H) return { wait: true };
    return { send: step };
  }
  return { done: true };
}

export const versionOf = (step, trigger) => `${step === 1 ? "24h" : "4d"}_${trigger}`;
/** The email's own row on /admin/campaigns, its Resend tag and the r= in its links. */
export const flowOf = (step, trigger) => `pricing_${versionOf(step, trigger)}`;

// ---------- which plan ----------
const unit = (id) => PLAN_OUTPUT_UNITS.find((u) => u.id === id);
const lineOf = (id, credits) => { const u = unit(id); return [planOutputs(credits)[id].toLocaleString("en-US"), u.basis === "image" ? u.label : `${u.label} (${u.basis})`]; };
// the sign-up answers that say what someone wants to make ("Just exploring" doesn't)
const GOALS = Object.freeze({
  faceless: { wants: "faceless TikToks, Reels or Shorts", units: ["scary", "story", "wheel", "town"] },
  longform: { wants: "long YouTube videos", units: ["longForm"] },
  business: { wants: "content for a business or brand", units: ["cutaway", "town", "images"] },
});
/** Their first answer that says something, or null. */
export const goalOf = (goals) => (Array.isArray(goals) ? goals : []).find((g) => Object.hasOwn(GOALS, g)) ?? null;

/**
 * The plan to suggest → { plan, covers }.
 *   b: the cheapest plan whose monthly credits cover what they tried to make (covers: false when no plan does, or unknown)
 *   a: Pro for people who post regularly, else Starter
 */
export function suggestPlan({ trigger, needed = null, goals = [], experience = null }) {
  if (trigger === "b") {
    const plan = needed > 0 ? PLAN_ORDER.find((p) => PLAN_CREDITS[p] >= needed) : null;
    return { plan: plan ?? (needed > 0 ? "generative" : "starter"), covers: Boolean(plan) };
  }
  return { plan: goalOf(goals) && experience === "regular" ? "pro" : "starter", covers: false };
}

/** What one plan makes of what they want → rows for the list. longFormPerMinute: tool_prices longform:v2. */
export function outputRows(goal, plan, longFormPerMinute) {
  const credits = PLAN_CREDITS[plan];
  return GOALS[goal].units.map((id) => (id === "longForm"
    ? [String(Math.floor(credits / (longFormPerMinute * LONG_FORM_MINUTES))), `Long Form videos of ${LONG_FORM_MINUTES} minutes (V2 quality)`]
    : lineOf(id, credits)));
}

// ---------- the example video of email 2: our own renders, the ones the sign-up tutorial shows (src/data/onboardingExamples.js) ----------
export const EXAMPLES = Object.freeze({
  town_milo: { title: "Milo, the most ticklish kid in town", kind: "In This Town", image: "/email/examples/in-this-town-milo.jpg", video: "/in-this-town/stories/milo.mp4", unit: "town" },
  cutaway_landfill: { title: "How a landfill works", kind: "Cutaway Explainer", image: "/email/examples/cutaway-landfill.jpg", video: "/cutaway-explainer/demo-landfill-clean.mp4", unit: "cutaway" },
  cutaway_french_drain: { title: "How a French drain works", kind: "Cutaway Explainer", image: "/email/examples/cutaway-french-drain.jpg", video: "/cutaway-explainer/example-french-drain-clean.mp4", unit: "cutaway" },
});
export const exampleFor = (goals) => EXAMPLES[{ longform: "cutaway_landfill", business: "cutaway_french_drain" }[goalOf(goals)] ?? "town_milo"];

// ---------- the texts ----------
const TRIED = Object.freeze({
  in_this_town: "an In This Town video", cutaway: "a Cutaway Explainer video", clipping: "a Clipping Studio video",
  nightmare_wheel: "a Nightmare Wheel video", scary_stories: "a Scary Stories episode",
});
const WHY = Object.freeze({
  a: "You're getting this because you looked at our plans and updates are turned on for your account.",
  b: "You're getting this because you ran out of credits on Zyvo and updates are turned on for your account.",
});
const SIGN = { type: "p", text: "Niko, Zyvo" };
const money = (cents, currency = "eur") => new Intl.NumberFormat("en-IE", { style: "currency", currency: String(currency).toUpperCase() }).format(cents / 100);
const n = (x) => Number(x).toLocaleString("en-US");
const creditsWord = (x) => `${n(x)} credit${Number(x) === 1 ? "" : "s"}`;

/** Email 1's button: the pricing page with that plan highlighted. Counts the click (pricing_email_click). */
export function pricingLink({ id, plan, trigger }) {
  return `${APP_URL}/pricing?${new URLSearchParams({ plan, t: id, s: "p1", from: "email", r: flowOf(1, trigger) })}`;
}
/** Email 2's button: a fresh checkout for that plan, monthly (signing in first if needed); the server adds the 10%. */
export function checkoutLink({ id, plan, trigger }) {
  return `${APP_URL}/billing/continue?${new URLSearchParams({ plan, billing: "monthly", t: id, s: "p2", from: "email", r: flowOf(2, trigger) })}`;
}

/**
 * One email → { version, plan, subject, why, from, render(footer) → { html, text } }.
 *   r: { id, trigger, goals, experience, template, needed, short, prices: { starter, pro, generative } (monthly, cents),
 *        currency, longFormPerMinute, expiresAt (email 2) }
 */
export function pricingEmail(step, r) {
  const { plan, covers } = suggestPlan(r);
  const name = PLAN_NAMES[plan], credits = PLAN_CREDITS[plan];
  const price = (p) => `${money(r.prices[p], r.currency)} a month`;
  const box = (p, lines = []) => ({ type: "plan", name: PLAN_NAMES[p], price: price(p), lines: [`${n(PLAN_CREDITS[p])} credits every month`, ...lines] });
  const counted = { type: "small", text: "Each line on its own, or any mix. Counted from today's prices, rounded down." };
  const make = (subject, page) => ({ version: versionOf(step, r.trigger), plan, subject, why: WHY[r.trigger], from: NIKO_ROOT_SENDER, render: (footer) => checkoutEmailPage(page, footer) });

  if (step === 1 && r.trigger === "a") {
    const goal = goalOf(r.goals), url = pricingLink({ ...r, plan });
    if (!goal) {
      const makes = (p) => { const o = planOutputs(PLAN_CREDITS[p]); return `For example ${n(o.scary)} Scary Stories episodes, or ${n(o.wheel)} Nightmare Wheel videos`; };
      return make("Which Zyvo plan is which", {
        title: "The three plans, side by side",
        preview: `From ${price("starter")}. The difference is mostly how much you can make.`,
        blocks: [
          { type: "p", text: "You had a look at our plans. Here is the short version. They mainly differ in how many credits you get every month:" },
          ...PLAN_ORDER.map((p) => box(p, [makes(p)])),
          { type: "small", text: "Counted from today's prices, rounded down. You can mix, too." },
          { type: "p", text: "Not sure? Starter is the smallest, and you can move up later." },
          { type: "button", label: "See the plans", url },
          { type: "p", text: "Any question? Just reply." },
          SIGN,
        ],
      });
    }
    const rows = outputRows(goal, plan, r.longFormPerMinute);
    const regular = plan === "pro";
    return make(`Which plan fits ${GOALS[goal].wants}`, {
      title: `${name} should fit you`,
      preview: `About ${rows[0][0]} ${rows[0][1]} a month.`,
      blocks: [
        { type: "p", text: `When you signed up, you said you want to make ${GOALS[goal].wants}${regular ? ", and that you post regularly. For that I'd look at Pro" : ". For that, Starter is a good place to begin"}:` },
        box(plan),
        { type: "p", text: rows.length > 1 ? "If you used a whole month on one thing, that would be about:" : "In a month, that would be about:" },
        { type: "list", rows },
        rows.length > 1 ? counted : { type: "small", text: "If you used all your credits on it. Counted from today's prices, rounded down." },
        { type: "button", label: `See ${name}`, url },
        { type: "p", text: "Any question? Just reply." },
        SIGN,
      ],
    });
  }

  if (step === 1) {
    const what = TRIED[r.template] ?? "a video", url = pricingLink({ ...r, plan });
    const exact = r.needed > 0 && r.short > 0 && covers;
    const rest = exact && r.short < r.needed ? `, and you had ${n(r.needed - r.short)}` : exact ? ", and you had none left" : "";
    const enough = exact ? Math.floor(credits / r.needed) : 0;
    return make(exact ? `You were ${creditsWord(r.short)} short` : "You ran out of credits", {
      title: exact ? `${creditsWord(r.short)} short` : "You ran out of credits",
      preview: covers ? `${name} is the cheapest plan that covers it.` : "Here is what a plan gives you.",
      blocks: [
        { type: "p", text: exact ? `You wanted to make ${what}. It takes ${creditsWord(r.needed)}${rest}, so you were ${creditsWord(r.short)} short.` : `You wanted to make ${what}, but you didn't have enough credits for it.` },
        { type: "p", text: covers ? `The cheapest plan that covers it is ${name}:` : plan === "starter" ? "The smallest plan is Starter:" : `The plan with the most credits is ${name}:` },
        box(plan, enough > 1 ? [`Enough for about ${n(enough)} like the one you tried, every month`] : []),
        { type: "button", label: `See ${name}`, url },
        { type: "p", text: "Did something else go wrong? Reply and tell me." },
        SIGN,
      ],
    });
  }

  // 4 days: the example and the 10%
  const ex = exampleFor(r.goals), off = PRICING_OFFER.percentOff, now = money(checkoutOfferPrice(r.prices[plan], PRICING_OFFER), r.currency);
  return make(`${off}% off your first payment`, {
    title: `${off}% off your first payment`,
    preview: `${name}: ${now} instead of ${money(r.prices[plan], r.currency)} for your first month. Valid for 48 hours.`,
    blocks: [
      { type: "p", text: r.trigger === "b" ? "You ran out of credits a few days ago. If you'd like to keep going, here is a video made with Zyvo, and something off your first payment." : "You looked at our plans a few days ago. Here is a video made with Zyvo, and something off your first payment if you'd like to try it yourself." },
      { type: "image", url: `${APP_URL}${ex.video}`, src: `${APP_URL}${ex.image}`, alt: `Play the video: ${ex.title}`, caption: `${ex.title}. One of our own examples, made with ${ex.kind}.` },
      { type: "plan", name, price: `${now} for your first month`, was: money(r.prices[plan], r.currency), lines: [`${n(credits)} credits every month`, `Then ${price(plan)}. Cancel anytime.`] },
      { type: "button", label: `Get ${name} with ${off}% off`, url: checkoutLink({ ...r, plan }) },
      { type: "small", text: `The ${off}% is only for your account and works once, on any plan, monthly or yearly. It's valid until ${offerEnds(r.expiresAt)}. The button adds it for you, there's no code to type. Want another plan? Pick it on the pricing page and the ${off}% is added at checkout.` },
      { type: "p", text: "This is the last email about this. If something else stopped you, reply and tell me." },
      SIGN,
    ],
  });
}

/** Every version once, with made-up people: the owner's test copies and the screenshots. facts: { prices, currency, longFormPerMinute } */
export function samplePricingEmails(facts, now = Date.now()) {
  const base = { id: "00000000-0000-0000-0000-000000000000", trigger: "a", goals: ["faceless"], experience: "never", template: null, needed: null, short: null, expiresAt: new Date(now + PRICING_OFFER.hours * H).toISOString(), ...facts };
  const b = { ...base, trigger: "b", template: "scary_stories", needed: 15, short: 15 };
  return [
    ["24h-a-shorts", 1, base],
    ["24h-a-shorts-posts-regularly", 1, { ...base, experience: "regular" }],
    ["24h-a-youtube", 1, { ...base, goals: ["longform"] }],
    ["24h-a-business", 1, { ...base, goals: ["business"] }],
    ["24h-a-no-answer", 1, { ...base, goals: [] }],
    ["24h-b-short", 1, b],
    ["24h-b-amount-unknown", 1, { ...b, template: "unknown", needed: null, short: null }],
    ["4d-a-shorts", 2, base],
    ["4d-a-business", 2, { ...base, goals: ["business"] }],
    ["4d-b-youtube", 2, { ...b, goals: ["longform"] }],
  ].map(([key, step, r]) => ({ key, step, mail: pricingEmail(step, r) }));
}

/** The admin card's numbers, one row per email and version. sends: pricing_email_sends rows; opened: Set of Resend ids */
export function pricingStats(sends, opened = new Set()) {
  return ["24h_a", "24h_b", "4d_a", "4d_b"].map((version) => {
    const mine = sends.filter((s) => s.version === version && s.resend_id);
    return { version, sent: mine.length, opened: mine.filter((s) => opened.has(s.resend_id)).length, clicked: mine.filter((s) => s.clicked_at).length };
  });
}

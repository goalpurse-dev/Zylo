// The Christmas deal (owner, 2026-12-16): 20% off the first month of any plan (monthly), accounts without an active
// paid plan, until Thu 24 Dec 23:59 Finnish; one window for checkout, the bar, the popup and the pricing page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { XMAS_DEAL, xmasDealCheckoutExpiry, xmasDealFor, xmasDealForViewer, xmasDealLive, xmasDealMsLeft, xmasDealPrice } from "../supabase/functions/_shared/xmasDeal.js";

const END = Date.parse("2026-12-24T21:59:59.999Z");
const at = (iso) => Date.parse(iso);
const buy = (o = {}) => xmasDealFor({ plan: "pro", billing: "monthly", at: at("2026-12-18T12:00:00Z"), activePlan: false, ...o });

test("xmas: the window ends Thu 24 Dec 23:59:59 Finnish (EET) and the coupon is the one in Stripe", () => {
  assert.equal(Date.parse(XMAS_DEAL.endsAt), END);
  assert.equal(new Date(END).toLocaleString("en-GB", { timeZone: "Europe/Helsinki" }), "24/12/2026, 23:59:59");
  assert.equal(XMAS_DEAL.coupon, "XMAS20_FIRST_MONTH");
  assert.equal(XMAS_DEAL.percentOff, 20);
  assert.deepEqual(XMAS_DEAL.plans, ["starter", "pro", "generative"]);
  assert.ok(xmasDealLive(at("2026-12-17T10:00:00Z")));
  assert.ok(xmasDealLive(END));
  assert.ok(!xmasDealLive(END + 1));
  assert.equal(xmasDealMsLeft(END + 1), 0);
});

test("xmas: every plan, monthly only, no active plan, never after the deadline", () => {
  for (const plan of ["starter", "pro", "generative"]) assert.deepEqual(buy({ plan }), { apply: true });
  assert.equal(buy({ billing: "yearly" }).apply, false);
  assert.equal(buy({ plan: "mini" }).apply, false);
  assert.equal(buy({ activePlan: true }).why, "has an active plan");
  assert.equal(buy({ activePlan: null }).apply, false);
  assert.equal(buy({ at: END + 1000 }).why, "outside the deal window");
  assert.equal(buy({ at: at("2026-12-26T10:00:00Z") }).apply, false);
});

test("xmas: a checkout with the deal can't be paid after 23:59 (it expires by then; the last 31 minutes are normal)", () => {
  const t = at("2026-12-24T20:00:00Z");
  assert.equal(xmasDealCheckoutExpiry(t), Math.floor(END / 1000));
  assert.ok(xmasDealCheckoutExpiry(t) - t / 1000 >= 30 * 60); // Stripe's 30-minute minimum
  assert.equal(buy({ at: END - 30 * 60 * 1000 }).why, "less than 31 minutes left");
  assert.equal(buy({ at: END - 32 * 60 * 1000 }).apply, true);
  assert.ok(xmasDealCheckoutExpiry(END - 32 * 60 * 1000) * 1000 <= END);
  assert.ok(xmasDealCheckoutExpiry(at("2026-12-18T12:00:00Z")) - at("2026-12-18T12:00:00Z") / 1000 <= 23 * 3600);
});

test("xmas: first-month prices = Stripe's preview (€18 → 14.40, €38 → 30.40, €78 → 62.40)", () => {
  assert.equal(xmasDealPrice(18), 14.4);
  assert.equal(xmasDealPrice(38), 30.4);
  assert.equal(xmasDealPrice(78), 62.4);
});

test("xmas: shown only to people without an active plan (guests too), only while live, never while the plan loads", () => {
  assert.equal(xmasDealForViewer(true, { loading: false, hasSub: false, isPaid: false }), true);
  assert.equal(xmasDealForViewer(true, { loading: false, signedIn: false }), true);
  assert.equal(xmasDealForViewer(true, { loading: false, hasSub: true, isPaid: true }), false);
  assert.equal(xmasDealForViewer(true, { loading: false, hasSub: false, isPaid: true }), false);
  assert.equal(xmasDealForViewer(true, { loading: true }), false);
  assert.equal(xmasDealForViewer(false, { loading: false }), false);
});

test("checkout: the server adds the coupon only through xmasDealFor, with the expiry and the deal tag; never with a code box", () => {
  const src = readFileSync(new URL("../supabase/functions/create-checkout-session/index.ts", import.meta.url), "utf8");
  assert.match(src, /import \{ XMAS_DEAL, xmasDealCheckoutExpiry, xmasDealFor \} from "\.\.\/_shared\/xmasDeal\.js";/);
  assert.match(src, /\.select\("email, stripe_customer_id, plan_code"\)/);
  assert.match(src, /xmasDealFor\(\{ plan: sold\.plan, billing: sold\.billing, activePlan \}\)/);
  const block = src.slice(src.indexOf("const withXmas"), src.indexOf("if (xmas) withXmas();"));
  assert.match(block, /body\.delete\("allow_promotion_codes"\)/);
  assert.match(block, /discounts\[0\]\[coupon\]", XMAS_DEAL\.coupon/);
  assert.match(block, /expires_at", String\(xmasDealCheckoutExpiry\(\)\)/);
  // the live-subscription 409 comes before the deal, so "no active plan" holds for Stripe too
  assert.ok(src.indexOf("ALREADY_SUBSCRIBED") < src.indexOf("const withXmas"));
  // a refused coupon falls back to the normal checkout
  assert.match(src, /\(deal \|\| xmas \|\| offerId\) && \/coupon\|discount\|promotion\/i/);
});

test("site: the popup never shows during checkout, sign-up or onboarding; the old welcome screen and town popup are gone", async () => {
  const { NEWS_POPUP_HIDDEN } = { NEWS_POPUP_HIDDEN: /^\/(billing|checkout|signup|login|auth|welcome|onboarding|connect|admin)(\/|$)/ };
  const popup = readFileSync(new URL("../src/components/NewsPopup.jsx", import.meta.url), "utf8");
  assert.ok(popup.includes(String(NEWS_POPUP_HIDDEN).slice(1, -1).replace(/\//g, "\\/")) || popup.includes("billing|checkout|signup|login|auth|welcome|onboarding|connect|admin"));
  for (const p of ["/billing/success", "/billing/continue", "/signup", "/login", "/auth/callback", "/welcome/first-video"]) assert.ok(NEWS_POPUP_HIDDEN.test(p), p);
  for (const p of ["/", "/pricing", "/blog/what-is-zyvo", "/create/clipping", "/in-this-town"]) assert.ok(!NEWS_POPUP_HIDDEN.test(p), p);
  // (owner 2026-12-17) never over a making page's buttons: Short Form, the templates, Maestro, generate, the workspaces
  const making = new RegExp(popup.match(/NEWS_POPUP_MAKING = \/(.+)\/;/)[1]);
  for (const p of ["/create/short-form", "/create", "/maestro", "/maestro/first-video", "/generate", "/workspace/in-this-town", "/long-form"]) assert.ok(making.test(p), p);
  for (const p of ["/", "/pricing", "/blog/what-is-zyvo", "/in-this-town", "/creators"]) assert.ok(!making.test(p), p);
  assert.ok(popup.includes("NEWS_POPUP_HIDDEN.test(location.pathname) || NEWS_POPUP_MAKING.test(location.pathname)"));
  // (owner 2026-12-20) no promo card on the pricing page either
  const pricing = new RegExp(popup.match(/NEWS_POPUP_PRICING = \/(.+)\/;/)[1]);
  for (const p of ["/pricing", "/pricing/"]) assert.ok(pricing.test(p), p);
  for (const p of ["/", "/pricing-guide", "/blog/ai-fruit-story-pricing"]) assert.ok(!pricing.test(p), p);
  assert.ok(popup.includes("|| NEWS_POPUP_PRICING.test(location.pathname)"));
  assert.match(popup, /const SLIDE_MS = 7000;/);
  assert.match(popup, /mark_announcement_seen", \{ p_key: NEWS_POPUP_KEY \}/);
  const layout = readFileSync(new URL("../src/pages/workspace/layout.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(layout, /WelcomeScreen|WhatsNewModal/);
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /<NewsPopup \/>/);
});

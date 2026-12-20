// The "how many videos" numbers: ONE shared calculation (_shared/planEquivalents.js) read by the pricing page's plan
// cards and compare table, the landing page and Maestro. Each unit price is the one the server charges.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PLAN_OUTPUT_UNITS, planOutputs, planEquivalents, TOWN_VIDEO_CREDITS, CLAUDE_TOWN_CREDITS, NIGHTMARE_WHEEL_CREDITS,
  QUICK_IMAGE_CREDITS, STORY_CREDITS, CUTAWAY_CREDITS,
} from "../supabase/functions/_shared/planEquivalents.js";
import { PLAN_CREDITS } from "../supabase/functions/_shared/stripePlanPrices.js";
import { SCARY_EPISODE_PRICE, TOWN_PRICES } from "../supabase/functions/_shared/director/styles.js";
import { zyvoKnowledge, liveOffers } from "../supabase/functions/_shared/maestro/knowledge.js";
import { MAESTRO_STYLES, cutawayRefusal, cutawayState } from "../supabase/functions/_shared/maestro/brain.js";
import { XMAS_DEAL } from "../supabase/functions/_shared/xmasDeal.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const row = (file, key) => Number(new RegExp(`'${key}',\\s*null,\\s*(\\d+)`).exec(read(file))?.[1]);

test("each unit is the price the server charges", () => {
  assert.equal(TOWN_VIDEO_CREDITS, TOWN_PRICES[60]);
  assert.equal(TOWN_VIDEO_CREDITS, 219);
  assert.equal(CLAUDE_TOWN_CREDITS, 21); // finish 10 + voice 60 s 11 (zyvoMcp/config.js)
  assert.equal(NIGHTMARE_WHEEL_CREDITS, row("supabase/migrations/20261206120000_nightmare_wheel_charging.sql", "nightmare-wheel:60"));
  assert.equal(STORY_CREDITS, row("supabase/migrations/20270102100000_clipping_story_prices.sql", "clipping-story:60"));
  assert.equal(SCARY_EPISODE_PRICE, 15);
  assert.equal(CUTAWAY_CREDITS, 25);
  assert.equal(QUICK_IMAGE_CREDITS, 7);
});

test("counts per plan: credits ÷ unit, rounded down; In This Town first", () => {
  assert.deepEqual(PLAN_OUTPUT_UNITS.map((u) => u.id).slice(0, 2), ["town", "townClaude"]);
  assert.deepEqual(planOutputs(PLAN_CREDITS.starter), { town: 3, townClaude: 35, scary: 50, wheel: 21, story: 46, cutaway: 30, images: 107 });
  assert.deepEqual(planOutputs(PLAN_CREDITS.pro), { town: 7, townClaude: 76, scary: 106, wheel: 45, story: 100, cutaway: 64, images: 228 });
  assert.deepEqual(planOutputs(PLAN_CREDITS.generative), { town: 14, townClaude: 152, scary: 213, wheel: 91, story: 200, cutaway: 128, images: 457 });
  for (const u of PLAN_OUTPUT_UNITS) assert.ok(u.basis, `${u.id} says the length it is counted at`);
  assert.deepEqual(planEquivalents(750), { town: 3, images: 107 });
  assert.deepEqual(planOutputs(-5), { town: 0, townClaude: 0, scary: 0, wheel: 0, story: 0, cutaway: 0, images: 0 });
});

test("the plan cards, the compare table and the lead read the shared calculation, no typed counts", () => {
  const cards = read("src/components/pricing/PlanCards.jsx");
  assert.match(cards, /planOutputs\(credits\)/);
  assert.match(cards, /In This Town videos<\/b> made on Zyvo, or about/);
  assert.match(cards, /with the Claude connection \(\{CLAUDE_TOWN_SECONDS\} s each\)/);
  assert.doesNotMatch(cards, /social post|connected account/i, "Publish is not released");
  assert.match(read("src/components/pricing/OutputTables.jsx"), /PLAN_OUTPUT_UNITS\.map/);
  assert.doesNotMatch(read("src/components/pricing/OutputTables.jsx"), /Social posts|Connected accounts/);
  // (owner 2026-12-20) the old layout: plan cards first, no In This Town block on top; In This Town first among the examples
  const page = read("src/pages/Pricing.jsx");
  assert.doesNotMatch(page, /TownLead|Every count on this page/);
  assert.ok(page.indexOf("<PlanCards") < page.indexOf("<MadeWithZyvo"));
  const extras = read("src/components/pricing/PricingExtras.jsx");
  assert.match(extras, /tag: "Most popular"/);
  assert.match(extras, /<TallExample e=\{town\}[^>]*\/>\s*<TallExample e=\{wheel\} \/>/);
  assert.match(extras, /Make an In This Town video like this one/);
  assert.match(read("src/components/landing-home/LandingExtras.jsx"), /In This Town videos made on Zyvo, or about \{claudeTownVideos/);
});

test("Maestro gives the plan cards' numbers", () => {
  const prices = { currency: "eur", vatIncluded: true, plans: { starter: { monthly: 18, yearly: 180 }, pro: { monthly: 38, yearly: 384 }, generative: { monthly: 78, yearly: 780 } }, topups: {} };
  const text = zyvoKnowledge({ prices, styles: MAESTRO_STYLES, at: Date.parse("2026-12-26T12:00:00Z") });
  for (const [plan, name] of [["starter", "Starter"], ["pro", "Pro"], ["generative", "Generative"]]) {
    const line = text.split("\n").find((l) => l.startsWith(`- ${name}:`));
    const o = planOutputs(PLAN_CREDITS[plan]);
    assert.ok(line.includes(`≈ ${o.town} 60-second In This Town videos made on Zyvo, or ≈ ${o.townClaude} with the Claude connection`), line);
    for (const u of PLAN_OUTPUT_UNITS.slice(2)) assert.ok(line.includes(`≈ ${o[u.id].toLocaleString("en-US")} ${u.label}`), `${name}: ${u.label}`);
  }
  assert.match(text, /Cutaway Explainer \(paid plans\): ready-made topics, 30 s: 25 credits → Starter 30, Pro 64, Generative 128/);
  assert.doesNotMatch(text, /30 Days/);
});

test("Maestro tells the Christmas deal while it runs, and not the day after", () => {
  const prices = { currency: "eur", plans: { starter: { monthly: 18 }, pro: { monthly: 38 }, generative: { monthly: 78 } } };
  const during = liveOffers(Date.parse("2026-12-19T12:00:00Z"), prices).join(" ");
  assert.match(during, /Christmas deal: 20% off the first month of Starter, Pro, Generative \(monthly only\)/);
  assert.match(during, /Starter €14\.40 instead of €18; Pro €30\.40 instead of €38; Generative €62\.40 instead of €78/);
  assert.equal(liveOffers(Date.parse(XMAS_DEAL.endsAt) + 1, prices).some((o) => /Christmas/.test(o)), false);
  assert.equal(liveOffers(Date.parse("2026-12-25T12:00:00Z"), prices).some((o) => /Christmas/.test(o)), false);
});

test("Maestro's Cutaway: only the ready-made topics while own topics are off; the owner and an open switch are not limited", () => {
  const off = cutawayState({ customOpen: false, topics: ["Landfill", "French drain"] });
  assert.equal(cutawayRefusal("Landfill", off), null);
  assert.equal(cutawayRefusal("How a landfill works", off), null);
  assert.match(cutawayRefusal("How a volcano works", off), /only its ready-made topics right now: Landfill, French drain/);
  assert.ok(cutawayRefusal("Vending machine", off), "a topic without an approved layout is refused too");
  assert.equal(cutawayRefusal("How a volcano works", off, true), null);
  assert.equal(cutawayRefusal("How a volcano works", cutawayState({ customOpen: true, topics: [] })), null);
  // unknown (the settings row could not be read) = off, the coded topics with a layout
  assert.equal(cutawayState(null).customOpen, false);
  assert.ok(cutawayState(null).topics.includes("Landfill"));
  const text = zyvoKnowledge({ styles: MAESTRO_STYLES, cutaway: off });
  assert.match(text, /Only these ready-made topics right now: Landfill, French drain\. Your own topic is not open yet: never plan or offer one\./);
  assert.doesNotMatch(zyvoKnowledge({ styles: MAESTRO_STYLES, cutaway: { customOpen: true, topics: [] } }), /Only these ready-made topics/);
  const brain = read("supabase/functions/_shared/maestro/brain.js");
  assert.equal((brain.match(/cutawayRefusal\(/g) ?? []).length, 3, "the helper + make_plan + offer_generate");
  assert.match(read("supabase/functions/maestro-api/index.ts"), /cutaway_settings"\)\.select\("custom_enabled"\)/);
});

test("In This Town page: the flat price says the length it buys (owner 2026-12-20), price unchanged", () => {
  const data = readFileSync("src/data/inThisTownLanding.js", "utf8");
  assert.match(data, /export const IN_THIS_TOWN_LENGTH = "about 80 to 90 seconds";/);
  assert.match(data, /One price per video of \$\{IN_THIS_TOWN_LENGTH\}: \$\{BLENDER_FLAT\.credits\} credits/);
  const landing = readFileSync("src/pages/landing/InThisTownLanding.jsx", "utf8");
  assert.match(landing, /credits per video \(\{IN_THIS_TOWN_LENGTH\}\)/);
  assert.match(landing, /One video of \{IN_THIS_TOWN_LENGTH\}/);
  assert.match(readFileSync("src/components/viral-tools/blocky-worlds/BlenderMaker.jsx", "utf8"), /One price per video of \{IN_THIS_TOWN_LENGTH\}/);
});

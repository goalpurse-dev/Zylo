// What a number of credits makes. ONE copy, read by the pricing page's plan cards and compare table, the landing page,
// the upgrade popups (src/data/planEquivalents.js re-exports it) and by Maestro (_shared/maestro/knowledge.js), so every
// "how many videos" number on the site comes from the same prices and the same rounding (down).
// Every price below is IMPORTED from the code that charges it, except the two that live only in public.tool_prices
// (Nightmare Wheel, Quick Generate image): those are written here once and tests/planOutputs.test.mjs pins them to the
// migration rows. Change a price where it is charged and every count follows.
import { SCARY_EPISODE_PRICE, townPrice } from "./director/styles.js";
import { FINISH_CREDITS, voiceCredits } from "./zyvoMcp/config.js";
import { CLIP_STORY_PRICES } from "./clipping/config.js";
import { videoCredits as cutawayCredits } from "./cutaway/pricing.js";

export const TOWN_SECONDS = 60;
export const TOWN_VIDEO_CREDITS = townPrice(TOWN_SECONDS); // one 60 s In This Town video made on Zyvo (styles.js TOWN_PRICES; blocky-worlds:video-60)
// (owner 2026-12-17) a 60 s In This Town video made through the Claude connection (Use with Claude): the finish plus the
// voice, what the zyvo-mcp server charges (_shared/zyvoMcp/config.js); the story is built free in the user's Roblox Studio
export const CLAUDE_TOWN_SECONDS = TOWN_SECONDS;
export const CLAUDE_TOWN_CREDITS = FINISH_CREDITS + voiceCredits(CLAUDE_TOWN_SECONDS);
export const QUICK_IMAGE_CREDITS = 7; // one Quick Generate image (quote_tool_prices image:nano.2 at 2k; checked live 2026-12-19)
export const NIGHTMARE_WHEEL_SECONDS = 60;
export const NIGHTMARE_WHEEL_CREDITS = 35; // tool_prices nightmare-wheel:60 (migration 20261206120000; checked live 2026-12-19)
export const STORY_SECONDS = 60;
export const STORY_CREDITS = CLIP_STORY_PRICES[STORY_SECONDS]; // Reddit / Document Story, 60 s (clipping-story:60)
export const CUTAWAY_SECONDS = 30;
export const CUTAWAY_CREDITS = cutawayCredits("premade", CUTAWAY_SECONDS); // ready-made topics: the only Cutaway customers can make

/**
 * The plan cards' lines, in order (In This Town first). `per` is the unit's credits, `basis` the length it is counted
 * at, `label` the words after the count. Each count = floor(credits / per).
 */
export const PLAN_OUTPUT_UNITS = Object.freeze([
  Object.freeze({ id: "town", per: TOWN_VIDEO_CREDITS, basis: `${TOWN_SECONDS} s`, label: "In This Town videos made on Zyvo" }),
  Object.freeze({ id: "townClaude", per: CLAUDE_TOWN_CREDITS, basis: `${CLAUDE_TOWN_SECONDS} s`, label: "In This Town videos with the Claude connection" }),
  Object.freeze({ id: "scary", per: SCARY_EPISODE_PRICE, basis: "70-80 s", label: "Scary Stories episodes" }),
  Object.freeze({ id: "wheel", per: NIGHTMARE_WHEEL_CREDITS, basis: `${NIGHTMARE_WHEEL_SECONDS} s`, label: "Nightmare Wheel videos" }),
  Object.freeze({ id: "story", per: STORY_CREDITS, basis: `${STORY_SECONDS} s`, label: "Reddit or Document Story videos" }),
  Object.freeze({ id: "cutaway", per: CUTAWAY_CREDITS, basis: `${CUTAWAY_SECONDS} s`, label: "Cutaway Explainer videos" }),
  Object.freeze({ id: "images", per: QUICK_IMAGE_CREDITS, basis: "image", label: "quick images" }),
]);

const countOf = (credits, per) => (per > 0 ? Math.floor(Math.max(0, Number(credits) || 0) / per) : 0);

/** { town, townClaude, scary, wheel, story, cutaway, images }: how many of each the credits make on their own, rounded down */
export function planOutputs(credits) {
  return Object.fromEntries(PLAN_OUTPUT_UNITS.map((u) => [u.id, countOf(credits, u.per)]));
}

/** { town, images }: the two numbers the upgrade popups show (same rounding) */
export function planEquivalents(credits) {
  const o = planOutputs(credits);
  return { town: o.town, images: o.images };
}

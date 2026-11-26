// What a plan's monthly credits make, in the two things people know best (owner 2026-11-26): pricing page + upgrade popups.
import { BLENDER_FLAT } from "../../supabase/functions/_shared/blockyWorlds/blenderPricing.js";

export const TOWN_VIDEO_CREDITS = BLENDER_FLAT.credits; // one In This Town video: its flat price
export const QUICK_IMAGE_CREDITS = 7; // one Quick Generate image (the server's quote for nano.2 at 2k, 2026-11-26)

/** { town, images }: how many of each the credits make on their own, rounded down */
export function planEquivalents(credits) {
  const c = Math.max(0, Number(credits) || 0);
  return { town: Math.floor(c / TOWN_VIDEO_CREDITS), images: Math.floor(c / QUICK_IMAGE_CREDITS) };
}

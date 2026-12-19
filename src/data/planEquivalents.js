// What a plan's monthly credits make (pricing page, landing page, upgrade popups). The numbers live in one shared file,
// also read by Maestro: supabase/functions/_shared/planEquivalents.js.
export {
  QUICK_IMAGE_CREDITS, TOWN_VIDEO_CREDITS, TOWN_SECONDS, CLAUDE_TOWN_SECONDS, CLAUDE_TOWN_CREDITS,
  PLAN_OUTPUT_UNITS, planOutputs, planEquivalents,
} from "../../supabase/functions/_shared/planEquivalents.js";
import { CLAUDE_TOWN_CREDITS } from "../../supabase/functions/_shared/planEquivalents.js";

/** whole 60 s videos a plan's credits make through the Claude connection, rounded down */
export const claudeTownVideos = (credits) => Math.floor(credits / CLAUDE_TOWN_CREDITS);

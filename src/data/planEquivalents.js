// What a plan's monthly credits make (pricing page + upgrade popups). The numbers live in one shared file, also read
// by Maestro: supabase/functions/_shared/planEquivalents.js.
import { FINISH_CREDITS, voiceCredits } from "../../supabase/functions/_shared/zyvoMcp/config.js";
export { QUICK_IMAGE_CREDITS, TOWN_VIDEO_CREDITS, planEquivalents } from "../../supabase/functions/_shared/planEquivalents.js";

// (owner 2026-12-17) A 60 s In This Town video made through the Claude connection (Use with Claude): the finish plus
// the voice, the prices the zyvo-mcp server charges (_shared/zyvoMcp/config.js). Frontend only: Maestro's numbers stay.
export const CLAUDE_TOWN_SECONDS = 60;
export const CLAUDE_TOWN_CREDITS = FINISH_CREDITS + voiceCredits(CLAUDE_TOWN_SECONDS);
/** whole 60 s videos a plan's credits make through the Claude connection, rounded down */
export const claudeTownVideos = (credits) => Math.floor(credits / CLAUDE_TOWN_CREDITS);

// THE OLD FREE FLOWS, switched off for new sign-ups (owner, LAUNCH 2026-12-10): the onboarding "earn a spin" step (the
// wheel) is the only free-video path for accounts made from now on. Nothing is deleted: each flow keeps its code and a
// switch. An account made BEFORE the cutoff keeps the free thing it already had (an unused free episode, its previews).
//   SCARY_FREE_FIRST      the Scary Stories free first episode (scary-api)
//   SCARY_FOLLOWUP_NEW    the SCARY10 follow-up emails: new follow-ups only for free episodes finished before the cutoff
//                         (the ones already running carry on; scary-followup)
//   LONG_FORM_TEASER      the free Long Form preview (long-form-teaser)
// Each switch: "existing" (default: accounts made before the cutoff only) | "on" (everyone, as before) | "off" (nobody).
// Other old flows have their own switches: the Cutaway free preview = onboarding_settings.free_preview_on (false); the
// In This Town free video = FREE_VIDEO_UI in src/lib/freeVideo.js (false) + the engine's BLOCKY_WORLDS_PREVIEW; the
// Nightmare Wheel free short = accounts made before 7 Dec only (nw_free_state, SQL).
export const FREE_FLOWS_CUTOFF = "2026-12-10T20:20:00Z";

const env = (k) => { try { return globalThis.Deno?.env.get(k) ?? undefined; } catch { return undefined; } };
export const freeFlowMode = (name) => String(env(name) ?? "existing").trim().toLowerCase();

/** may an account made at createdAt (null = a signed-out visitor, i.e. a new account) still use this old free flow? */
export function oldFreeFlowOpen(mode, createdAt) {
  const m = String(mode ?? "existing").trim().toLowerCase();
  if (m === "on" || m === "all") return true;
  if (m === "off") return false;
  const t = Date.parse(createdAt ?? "");
  return Number.isFinite(t) && t < Date.parse(FREE_FLOWS_CUTOFF);
}

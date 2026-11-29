// Studio v2 (the chat-style Maestro, the Create hub and its studios, the Director, Quick Generate, the new menu, Home
// and Library): WHO SEES IT (owner, 2026-11-27: "owner-only, checked on the server, not just hidden in the browser").
//
// ONE switch, the function secret STUDIO_V2_ACCESS on maestro-api AND director-api:
//   owner  (the default, also for a missing or misspelled value) only the owner: a signed-in user whose VERIFIED email
//          is in the Blocky owner list (_shared/blockyWorlds/gate.js blockyOwners, the list Maestro already used)
//   all    every signed-in account (the stage 3 release, 2026-11-29: one step, and "owner" again is the rollback)
//   off    nobody, the owner included: the one-step rollback. Every page shows today's site again on its next load
//          (the browser's answer is kept at most 10 minutes), and both functions refuse every request.
//
// The page never decides: it asks maestro-api { action: "access" } (src/lib/studioV2.js) and shows Studio v2 only on
// { studioV2: true }. Every other action of both functions is refused (404, the same as an unknown function) before
// anything is read, written or sent to a model.
import { isAdmin } from "../contentMachine/adminGuard.js";

export const STUDIO_V2_MODES = Object.freeze(["owner", "all", "off"]);

/** the switch's value; anything but "off" or "all" is "owner" (the gate fails closed to the owner list) */
export function studioV2Mode(raw) {
  const v = String(raw ?? "").trim().toLowerCase();
  return v === "off" ? "off" : v === "all" ? "all" : "owner";
}
/** STUDIO_V2_TESTERS (comma / space separated emails): accounts that see Studio v2 in "owner" mode as NORMAL accounts
 *  (not owners: their plan, limits and the free video are their own), e.g. the owner's fresh test account */
export const studioV2Testers = (raw) => String(raw ?? "").split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e));

/** may this signed-in user (supabase-js user: email + email_confirmed_at) see and use Studio v2? */
export function studioV2Allowed({ mode, user, owners = [], testers = [] }) {
  const m = studioV2Mode(mode);
  if (m === "off") return false;
  if (m === "all") return Boolean(user?.id);
  return isAdmin(user, [...owners, ...testers]);
}

export const STUDIO_V2_CLOSED = Object.freeze({ code: "NOT_FOUND", message: "Requested function was not found" });

/**
 * (owner 2026-11-29: "the new interface for everyone, logged out too") may a SIGNED-OUT visitor see Studio v2's pages?
 * Only in "all": the same switch, so "owner" or "off" puts every visitor back on today's site in one step. A visitor can
 * look (the menu, Home, Maestro's page); anything that writes, plans or makes asks them to sign up first.
 */
export const studioV2ForGuests = (mode) => studioV2Mode(mode) === "all";

// WHO gets Gemini voices (owner 2026-12-14: owner-only). One switch, GEMINI_TTS_ACCESS: owner (default, also when the
// secret is missing) | all | off. "owner" = a signed-in user whose VERIFIED email is in the Blocky owner list
// (BLOCKY_WORLDS_OWNER_EMAILS, the list Studio v2 and Clipping use). Decided on the server only; a worker trusts the job.
import { blockyOwners } from "../blockyWorlds/gate.js";
import { isAdmin } from "../contentMachine/adminGuard.js";
import { geminiAccessMode } from "./provider.js";

/** may this supabase-js user (email + email_confirmed_at) get Gemini voices? */
export function geminiForUser({ user, mode, ownersRaw }) {
  const m = geminiAccessMode(mode);
  if (m === "off" || !user?.id) return false;
  if (m === "all") return true;
  return isAdmin(user, blockyOwners(ownersRaw).map((e) => String(e).toLowerCase()));
}

/** the same, from a user id (service-role client): for jobs started by a cron or a watchdog. Fails closed. */
export async function geminiForUserId(admin, userId, { mode, ownersRaw }) {
  const m = geminiAccessMode(mode);
  if (m === "off" || !userId) return false;
  if (m === "all") return true;
  try {
    const { data } = await admin.auth.admin.getUserById(userId);
    return geminiForUser({ user: data?.user, mode: m, ownersRaw });
  } catch {
    return false;
  }
}

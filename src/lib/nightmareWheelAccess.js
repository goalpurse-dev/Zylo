// NIGHTMARE WHEEL: ONE switch for everything on the site (owner 2026-12-06 round 8). The server decides
// (NIGHTMARE_WHEEL_ACCESS, read by maestro-api's `access` answer and by nightmare-wheel-api): owner = only the owner
// accounts, all = every signed-in account, off = nobody. Every Nightmare Wheel entry (Short Form card, template page,
// Home sections, the What's new item, Maestro's /nightmare-wheel) shows only on this hook's yes. Fails closed: loading
// or an error = hidden; signed out = shown only when the switch is all. The answer is remembered for STUDIO_V2_TTL_MS (10 min), so a flip reaches an
// open tab within 10 minutes (a reload after that, or a new sign-in, sees it at once).
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { GUEST, askStudioV2, nightmareWheelAllowed, nightmareWheelOpen, rememberedStudioV2 } from "./studioV2";

export const NIGHTMARE_WHEEL_PATH = "/create/nightmare-wheel";

/** { allowed, open, ready } for the signed-in account (open: the switch is "all", for the top banner) */
export function useNightmareWheelAccess() {
  const { user, loading } = useAuth() ?? {};
  // (owner 2026-12-07) signed out = the visitor's answer (yes only when NIGHTMARE_WHEEL_ACCESS=all); while the session
  // is still being read: hidden
  const id = user?.id ?? (loading ? null : GUEST);
  const [state, setState] = useState(() => ({ allowed: nightmareWheelAllowed(id), open: nightmareWheelOpen(id), ready: id ? rememberedStudioV2(id) != null : !loading }));
  useEffect(() => {
    if (!id) { setState({ allowed: false, open: false, ready: !loading }); return undefined; }
    if (rememberedStudioV2(id) != null) { setState({ allowed: nightmareWheelAllowed(id), open: nightmareWheelOpen(id), ready: true }); return undefined; }
    let live = true;
    askStudioV2(id).then(() => { if (live) setState({ allowed: nightmareWheelAllowed(id), open: nightmareWheelOpen(id), ready: true }); });
    return () => { live = false; };
  }, [id, loading]);
  return state;
}

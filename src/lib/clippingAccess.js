// CLIPPING STUDIO: ONE switch for everything on the site (owner 2026-12-07: "owner-only until I say it's ready, same
// gating as our other new stuff"). The server decides (CLIPPING_ACCESS on maestro-api's `access` answer and on
// clipping-api): owner = only the owner accounts (the default), all = every signed-in account, off = nobody. The sidebar
// item, the Create hub card, /create/clipping, the template cards and Maestro's /clipping-* tags show only on this
// hook's yes. Fails closed: loading, an error or signed out = hidden. Remembered for STUDIO_V2_TTL_MS (10 min).
// Localhost ?mock=1 (dev build only) shows it without asking and uses the laptop's renderer (scripts/clipping/localServer.mjs).
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { GUEST, STUDIO_V2_MOCK, askStudioV2, clippingAllowed, rememberedStudioV2 } from "./studioV2";

/** { allowed, ready } for the signed-in account */
export function useClippingAccess() {
  const { user, loading } = useAuth() ?? {};
  const id = user?.id ?? (loading ? null : GUEST);
  const [state, setState] = useState(() => ({ allowed: clippingAllowed(id), ready: id ? rememberedStudioV2(id) != null : !loading }));
  useEffect(() => {
    if (!id) { setState({ allowed: false, ready: !loading }); return undefined; }
    if (rememberedStudioV2(id) != null) { setState({ allowed: clippingAllowed(id), ready: true }); return undefined; }
    let live = true;
    askStudioV2(id).then(() => { if (live) setState({ allowed: clippingAllowed(id), ready: true }); });
    return () => { live = false; };
  }, [id, loading]);
  // localhost with ?mock=1 (a dev build only, like the other Studio v2 pages): shown, and it renders on the laptop
  if (STUDIO_V2_MOCK) return { allowed: true, ready: true };
  return state;
}

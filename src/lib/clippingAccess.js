// CLIPPING STUDIO: ONE switch for everything on the site (owner 2026-12-07: "owner-only until I say it's ready, same
// gating as our other new stuff"). The server decides (CLIPPING_ACCESS on maestro-api's `access` answer and on
// clipping-api): owner = only the owner accounts (the default), all = every signed-in account, off = nobody. The sidebar
// item, the Create hub card, /create/clipping, the template cards and Maestro's /clipping-* tags show only on this
// hook's yes. Fails closed: loading, an error or signed out = hidden. Remembered for STUDIO_V2_TTL_MS (10 min).
// Localhost ?mock=1 (dev build only) shows it without asking and uses the laptop's renderer (scripts/clipping/localServer.mjs).
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { GUEST, STUDIO_V2_MOCK, askStudioV2, clippingAllowed, clippingStreamerAllowed, rememberedStudioV2 } from "./studioV2";

// round 7: the streamer templates (Find best moments, Streamer Cutout, Streamer Split) have their own server switch
// (CLIPPING_STREAMER_ACCESS, owner by default), so the launch shows only Reddit Story + Document Story. In local mock mode
// ?mockuser=new|paid plays a normal user (no streamer templates); plain ?mock=1 is the owner (everything).
const mockNormalUser = () => {
  try {
    const q = new URLSearchParams(window.location.search).get("mockuser");
    if (q === "new" || q === "paid") return true;
    if (q === "off") return false;
    return Boolean(sessionStorage.getItem("zyvo:clip-mockuser"));
  } catch { return false; }
};
const read = (id) => ({ allowed: clippingAllowed(id), streamers: clippingStreamerAllowed(id) });

/** { allowed, streamers, ready } for the signed-in account */
export function useClippingAccess() {
  const { user, loading } = useAuth() ?? {};
  const id = user?.id ?? (loading ? null : GUEST);
  const [state, setState] = useState(() => ({ ...read(id), ready: id ? rememberedStudioV2(id) != null : !loading }));
  useEffect(() => {
    if (!id) { setState({ allowed: false, streamers: false, ready: !loading }); return undefined; }
    if (rememberedStudioV2(id) != null) { setState({ ...read(id), ready: true }); return undefined; }
    let live = true;
    askStudioV2(id).then(() => { if (live) setState({ ...read(id), ready: true }); });
    return () => { live = false; };
  }, [id, loading]);
  // localhost with ?mock=1 (a dev build only, like the other Studio v2 pages): shown, and it renders on the laptop
  if (STUDIO_V2_MOCK) return { allowed: true, streamers: !mockNormalUser(), ready: true };
  return state;
}

import { useMemo } from "react";
import { useShortFormTools } from "../workspace/CreateMenu";
import { STUDIOS, STYLES, NIGHTMARE_WHEEL, stylesInStudio, visibleStyles } from "../../data/styles";
import { useAuth } from "../../context/AuthContext";
import { nightmareWheelAllowed } from "../../lib/studioV2";
import { trackLaunch } from "../launch/launch";

/**
 * The styles this viewer may see. A row with a `gate` follows the same switch the old Short Form menu uses
 * (useShortFormTools: the Blocky Stories flag, the Cutaway tester check, In This Town's server access), so the Create
 * pages never show a template its own page would refuse.
 */
export function useVisibleStyles(studioId = null) {
  const tools = useShortFormTools();
  const auth = useAuth();
  // (owner 2026-12-04) the owner-only Nightmare Wheel: only in the all-templates list (Maestro's tags), only on the server's yes
  const wheel = !studioId && nightmareWheelAllowed(auth?.user?.id);
  return useMemo(() => {
    const gates = new Set(tools.map((t) => t.id));
    const list = visibleStyles(studioId ? stylesInStudio(studioId) : [...STYLES].sort((a, b) => a.sort - b.sort), gates);
    return wheel ? [...list, NIGHTMARE_WHEEL] : list;
  }, [tools, studioId, wheel]);
}

/** each studio with the number of templates this viewer sees in it */
export function useStudios() {
  const all = useVisibleStyles();
  return useMemo(() => [...STUDIOS].sort((a, b) => a.sort - b.sort).map((s) => ({ ...s, count: all.filter((x) => x.studios.includes(s.id)).length })), [all]);
}

/** Part D events (docs/studio-v2-plan.md): Vercel analytics + marketing_events, never blocking the page */
export function trackCreate(event, meta = {}) {
  trackLaunch(event, { placement: meta.placement ?? "create", target: meta.target ?? meta.style ?? null, ...meta });
}

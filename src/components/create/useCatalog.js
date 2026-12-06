import { useMemo } from "react";
import { useShortFormTools } from "../workspace/CreateMenu";
import { STUDIOS, STYLES, NIGHTMARE_WHEEL, stylesInStudio, visibleStyles } from "../../data/styles";
import { useNightmareWheelAccess } from "../../lib/nightmareWheelAccess";
import { trackLaunch } from "../launch/launch";

/**
 * The styles this viewer may see. A row with a `gate` follows the same switch the old Short Form menu uses
 * (useShortFormTools: the Blocky Stories flag, the Cutaway tester check, In This Town's server access), so the Create
 * pages never show a template its own page would refuse.
 */
export function useVisibleStyles(studioId = null) {
  const tools = useShortFormTools();
  // (owner 2026-12-06 round 8) Nightmare Wheel: in the all-templates list (Maestro's tags, Home's trending) and in the
  // Short Form studio, only on the server's yes (NIGHTMARE_WHEEL_ACCESS, the one switch)
  const nw = useNightmareWheelAccess();
  const wheel = nw.allowed && (!studioId || NIGHTMARE_WHEEL.studios.includes(studioId));
  return useMemo(() => {
    const gates = new Set(tools.map((t) => t.id));
    const list = visibleStyles(studioId ? stylesInStudio(studioId) : [...STYLES].sort((a, b) => a.sort - b.sort), gates);
    return wheel ? [...list, NIGHTMARE_WHEEL].sort((a, b) => a.sort - b.sort) : list;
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

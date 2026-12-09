import { useMemo } from "react";
import { useShortFormTools } from "../workspace/CreateMenu";
import { STUDIOS, STYLES, NIGHTMARE_WHEEL, stylesInStudio, visibleStyles } from "../../data/styles";
import { useNightmareWheelAccess } from "../../lib/nightmareWheelAccess";
import { useClippingAccess } from "../../lib/clippingAccess";
import { CLIPPING_STUDIO, CLIPPING_TEMPLATES } from "../../data/clipping";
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
  // (owner 2026-12-07) Clipping Studio's templates: only on the server's yes (CLIPPING_ACCESS, owner-only for now)
  const clip = useClippingAccess();
  const clipping = clip.allowed && (!studioId || studioId === CLIPPING_STUDIO.id);
  return useMemo(() => {
    const gates = new Set(tools.map((t) => t.id));
    const list = visibleStyles(studioId ? stylesInStudio(studioId) : [...STYLES].sort((a, b) => a.sort - b.sort), gates);
    // (round 7) the streamer templates only on CLIPPING_STREAMER_ACCESS's yes (the launch: Reddit + Document Story only)
    const clips = clipping ? CLIPPING_TEMPLATES.filter((t) => clip.streamers || t.kind === "story") : [];
    const extra = [...(wheel ? [NIGHTMARE_WHEEL] : []), ...clips];
    return extra.length ? [...list, ...extra].sort((a, b) => a.sort - b.sort) : list;
  }, [tools, studioId, wheel, clipping, clip.streamers]);
}

/** the studios this viewer sees (Clipping only on the server's yes): the sidebar, the hub cards */
export function useStudioList() {
  const clip = useClippingAccess();
  return useMemo(() => [...STUDIOS, ...(clip.allowed ? [CLIPPING_STUDIO] : [])].sort((a, b) => a.sort - b.sort), [clip.allowed]);
}

/** each studio with the number of templates this viewer sees in it */
export function useStudios() {
  const all = useVisibleStyles();
  const list = useStudioList();
  return useMemo(() => list.map((s) => ({ ...s, count: all.filter((x) => x.studios.includes(s.id)).length })), [all, list]);
}

/** Part D events (docs/studio-v2-plan.md): Vercel analytics + marketing_events, never blocking the page */
export function trackCreate(event, meta = {}) {
  trackLaunch(event, { placement: meta.placement ?? "create", target: meta.target ?? meta.style ?? null, ...meta });
}

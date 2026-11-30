// THE FREE FIRST VIDEO, the site side (docs/free-first-video-plan.md; the engine's contract 2026-11-29, zylo-6c):
//   access.freeVideo = { available, used, runId, resumedAs, templates: ["in-this-town"] }   (only while the engine's
//     switch BLOCKY_WORLDS_PREVIEW is on for the account: owner now, later the A/B cohort)
//   saveScript { ..., preview: true } -> previewStart { draftId, browserId } -> status: preview { seconds, lines, nextLine,
//     stoppedAt, resumedAs }, etaSec -> after a paid plan: previewResume { runId } -> a NEW full run (credits 0, fromPreview)
//   refusals: BUSY 503 (the $40 day), LIMIT 429 (already made / network / browser), NOT_READY 422 (confirm the email /
//     a real address), OFF 403 (the switch is off)
// Nothing here shows unless the engine says a free video is available for this account.
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { worldsCall } from "../components/viral-tools/blocky-worlds/api/blockyWorldsApi";
import { trackCreate } from "../components/create/useCatalog";
import usePlanCode from "../hooks/usePlanCode";

/**
 * (owner 2026-11-30: "The free preview is being switched off in the engine. Remove every free video promise from the site
 * so nobody is offered something that doesn't work") the whole free-video interface is OFF on the site, whatever the
 * engine answers: no first message, no bar / popup / notification, no "Make my free video", no studio pointer. Turning
 * it back on = true here (and the engine's switch).
 */
export const FREE_VIDEO_UI = false;

/** Maestro's first message for an account with a free video (the owner's words, plan section 1) */
export const FREE_FIRST_MESSAGE = "You can make one In This Town video for free. Tell me your idea and I'll write the whole script, then make the first 10 seconds right away.";
export const FREE_BAR = "You have one free video waiting";

/** a stable id for this browser (the engine's 2-per-browser rule); never anything personal */
export function browserId() {
  try {
    let id = localStorage.getItem("zyvo:browser-id");
    if (!id) { id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).slice(0, 64); localStorage.setItem("zyvo:browser-id", id); }
    return id;
  } catch { return "no-storage"; }
}

/**
 * (owner 2026-11-29: no 50/50 at the release, every new sign-up gets the free video; the engine's switch decides who, the
 * site never splits. Kept only for a later test.)
 * THE A/B SPLIT (plan: 50/50 against today's flow): one fixed half of new accounts by their id (FNV-1a), the same answer
 * on the site and on any server that imports this (the engine's switch can use the same rule). "free" = the free first
 * video; "today" = today's onboarding.
 */
export function freeVideoCohort(userId) {
  let h = 0x811c9dc5;
  for (const ch of String(userId ?? "")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return userId ? (h % 2 === 0 ? "free" : "today") : null;
}

/** the funnel (plan section 6): one event per step, with the template */
export const freeFunnel = (step, extra = {}) => { try { trackCreate(`free_video_${step}`, { target: "maestro", ...extra }); } catch { /* analytics off */ } };

// the access answer, once per page load per account (and again when a free video is used)
let ask = null, askFor = null;
const listeners = new Set();
export function refreshFreeVideo() { ask = null; listeners.forEach((l) => l()); }

/**
 * { available, used, runId, resumedAs, templates, owner } or null. The free first video is for accounts WITHOUT a paid
 * plan: a paid account gets null here (the owner, never limited, would otherwise always "have" one), except { raw: true }:
 * the engine's answer as it is (the owner's "Test: make it as a free video").
 */
export function useFreeVideo({ raw = false } = {}) {
  const plan = usePlanCode();
  const fv = useFreeVideoAnswer();
  if (!FREE_VIDEO_UI) return null;
  if (raw) return fv;
  return plan.loading || plan.isPaid ? null : fv;
}
function useFreeVideoAnswer() {
  const { user } = useAuth() ?? {};
  const [fv, setFv] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { const l = () => setTick((x) => x + 1); listeners.add(l); return () => listeners.delete(l); }, []);
  useEffect(() => {
    if (!user?.id || !FREE_VIDEO_UI) { setFv(null); return undefined; }
    let live = true;
    if (!ask || askFor !== user.id) { askFor = user.id; ask = worldsCall("access").then((a) => (a?.freeVideo && typeof a.freeVideo === "object" ? { ...a.freeVideo, owner: a.owner === true } : null)).catch(() => null); }
    ask.then((v) => { if (live) setFv(v); });
    return () => { live = false; };
  }, [user?.id, tick]);
  return fv;
}
/**
 * WHERE THE SURVEY SENDS A NEW ACCOUNT (owner 2026-11-29): into Maestro when it sees the new UI (maestro-api access) AND
 * the engine says it has a free video (the A/B's free half at the release; the owner's testers before); else null (today's
 * first-video page). Any error: null (today's flow).
 */
export async function freeVideoLanding(userId) {
  try {
    const { askStudioV2 } = await import("./studioV2");
    if (!(await askStudioV2(userId))) return null;
    // (owner 2026-11-29) Cutaway's free preview is being switched off and every new sign-up goes to the In This Town free
    // video, no 50/50: an account with the new UI always lands in Maestro (which offers the free video when the engine
    // has one for it, else the plans); never today's first-video page
    return "/maestro";
  } catch { return null; }
}
/** the account has a free video it can still start */
export const freeAvailable = (fv, styleId = "in-this-town") => Boolean(fv?.available) && !fv.used && (fv.templates ?? ["in-this-town"]).includes(styleId);

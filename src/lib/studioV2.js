// Studio v2 in the browser: is the new UI on for this account? (owner 2026-11-27: owner-only, decided on the SERVER)
// The answer is maestro-api's { action: "access" } (supabase/functions/_shared/studioV2/access.js). The browser only
// remembers it for 10 minutes. Anything but a clear "yes" (signed out, still loading, an error, an old answer for
// another account) shows today's site. A signed-out visitor never asks.
// Localhost with ?mock=1 (the pages' mock mode, never in a production build) shows it without asking.
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "./supabaseClient";
import { LOCAL_TEST, LOCAL_URLS } from "./localTest";

async function localAccess() {
  try {
    const { data: s } = await supabase.auth.getSession();
    const r = await fetch(LOCAL_URLS.maestro, { method: "POST", headers: { Authorization: `Bearer ${s?.session?.access_token ?? ""}`, "Content-Type": "application/json" }, body: JSON.stringify({ action: "access" }) });
    return { data: await r.json().catch(() => null), error: r.ok ? null : new Error(String(r.status)) };
  } catch (e) { return { data: null, error: e }; }
}

const KEY = "zyvo_studio_v2_v1";
// (owner 2026-11-29: "the new interface for everyone, logged out too") a signed-out visitor asks as GUEST: maestro-api
// answers yes only while the switch is "all" ("owner" / "off" send visitors back to today's site too). Until it answers,
// the visitor's last answer is shown (none yet = the new UI, which is what the switch says today), so Home doesn't flash.
export const GUEST = "guest";
// the pre-render (vite build --ssr) runs in a fake browser (jsdom: window and localStorage exist), so ask Vite instead
const SSR = Boolean(import.meta.env?.SSR);
// (owner 2026-11-30: "On refresh, the old UI shows for a split second... the old page never shows") the pre-rendered
// HTML is hidden from any browser that may see the new interface (scripts/generateSeoHtml.js V2_GUARD), and while the server's answer is on its way the page shows the
// last answer this browser had (any age), or the new interface. A rollback (STUDIO_V2_ACCESS=owner) then shows the new
// interface for a moment before today's site.
export const DEFAULT_ON = true;
/** the last answer this browser had for this account (any age), or null */
const lastAnswer = (userId) => { try { const c = JSON.parse(localStorage.getItem(KEY) || "null"); return c && (!userId || c.userId === userId) ? c.allowed === true : null; } catch { return null; } };
const GUEST_KEY = "zyvo_studio_v2_guest";
// (the pre-render on the server has no browser: it keeps today's site, exactly as before, and the page switches on load)
// (owner 2026-12-20: "signed-out visitors and Google should see the pre-built page content straight away") the pre-render
// draws what a signed-out visitor gets: the new interface, while STUDIO_V2_ACCESS is "all" (guests are told yes). The
// page is no longer hidden for them (scripts/generateSeoHtml.js V2_GUARD hides it only for a signed-in browser or a
// visitor told "no"). A ROLLBACK to owner/off: set this to false too, so the pre-render is today's site again.
export const PRERENDER_GUEST_V2 = true;
const guestGuess = () => { if (SSR) return PRERENDER_GUEST_V2; try { const c = JSON.parse(localStorage.getItem(GUEST_KEY) || "null"); return c ? c.allowed === true : true; } catch { return true; } };
export const STUDIO_V2_TTL_MS = 10 * 60 * 1000;
export const STUDIO_V2_MOCK = Boolean(import.meta.env?.DEV) && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mock") === "1";
const asking = new Map(); // userId -> Promise<boolean>

/** the remembered answer for this account, if it is fresh: true / false, or null */
export function rememberedStudioV2(userId, now = Date.now()) {
  if (!userId) return false;
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!c || c.userId !== userId || !(now - Number(c.at) < STUDIO_V2_TTL_MS)) return null;
    return c.allowed === true;
  } catch { return null; }
}

/** asks the server (once at a time per account); an error is "no" and is not remembered */
export function askStudioV2(userId) {
  if (!userId) return Promise.resolve(false);
  if (!asking.has(userId)) {
    asking.set(userId, (async () => {
      try {
        // LOCAL TEST: the laptop's maestro-api answers (the same owner-only gate)
        const { data, error } = LOCAL_TEST ? await localAccess() : await supabase.functions.invoke("maestro-api", { body: { action: "access" } });
        if (error) return false;
        const allowed = data?.studioV2 === true;
        if (userId === GUEST) { try { localStorage.setItem(GUEST_KEY, JSON.stringify({ allowed, at: Date.now() })); } catch { /* no storage */ } }
        // (owner 2026-12-04) Nightmare Wheel rides on the same answer (owner-only on the server: NIGHTMARE_WHEEL_ACCESS)
        const nightmareWheel = allowed && data?.nightmareWheel === true;
        const nightmareWheelOpen = nightmareWheel && data?.nightmareWheelOpen === true;
        // (owner 2026-12-07) Clipping Studio rides on the same answer (owner-only on the server: CLIPPING_ACCESS)
        const clipping = allowed && data?.clipping === true;
        const clippingStreamer = clipping && data?.clippingStreamer === true;
        try { localStorage.setItem(KEY, JSON.stringify({ userId, allowed, nightmareWheel, nightmareWheelOpen, clipping, clippingStreamer, at: Date.now() })); } catch { /* no storage */ }
        return allowed;
      } catch { return false; } finally { setTimeout(() => asking.delete(userId), 1000); }
    })());
  }
  return asking.get(userId);
}

/** Nightmare Wheel for this account: only the server's remembered yes (fails closed) */
/** (round 9) Nightmare Wheel is open to everyone (NIGHTMARE_WHEEL_ACCESS=all): the top banner announces it only then */
export function nightmareWheelOpen(userId) {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? "null"); return Boolean(userId && r?.userId === userId && r?.nightmareWheelOpen === true); } catch { return false; }
}
/** Clipping Studio for this account: only the server's remembered yes (fails closed) */
// the streamer templates (Find best moments, Streamer Cutout, Streamer Split): CLIPPING_STREAMER_ACCESS (round 7)
export function clippingStreamerAllowed(userId) {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? "null"); return Boolean(userId && r?.userId === userId && r?.clipping === true && r?.clippingStreamer === true); } catch { return false; }
}

export function clippingAllowed(userId) {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? "null"); return Boolean(userId && r?.userId === userId && r?.clipping === true); } catch { return false; }
}
export function nightmareWheelAllowed(userId) {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? "null"); return Boolean(userId && r?.userId === userId && r?.nightmareWheel === true); } catch { return false; }
}

/** { on, ready }: on = show the new UI; ready = the server has answered (or there is nothing to ask) */
export function useStudioV2() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const start = () => {
    if (STUDIO_V2_MOCK) return { on: true, ready: true };
    if (!userId && SSR) return { on: PRERENDER_GUEST_V2, ready: !loading };   // the pre-render draws the signed-out visitor's page (src/entry-server.jsx writes each page once)
    if (!userId) {
      // the session is still being read: the last answer this browser had (an account's or a visitor's)
      if (loading) return { on: lastAnswer(null) ?? guestGuess(), ready: false };
      const g = rememberedStudioV2(GUEST); return g == null ? { on: guestGuess(), ready: false } : { on: g, ready: true };
    }
    const r = rememberedStudioV2(userId);
    return r == null ? { on: lastAnswer(userId) ?? DEFAULT_ON, ready: false } : { on: r, ready: true };
  };
  const [state, setState] = useState(start);
  useEffect(() => {
    if (STUDIO_V2_MOCK) return undefined;
    let live = true;
    if (!userId) {
      if (loading) return undefined;   // the session is still being read: keep what is shown
      const g = rememberedStudioV2(GUEST);
      if (g != null) setState({ on: g, ready: true });
      else askStudioV2(GUEST).then((on) => { if (live) setState({ on, ready: true }); });
      return () => { live = false; };
    }
    const r = rememberedStudioV2(userId);
    if (r != null) setState({ on: r, ready: true });
    else askStudioV2(userId).then((on) => { if (live) setState({ on, ready: true }); });
    return () => { live = false; };
  }, [userId, loading]);
  return state;
}

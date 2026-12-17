// REWARDS WHEEL on the site (owner 2026-12-09): the client of wheel-api, one shared state for the top bar, the inbox,
// the onboarding spin and Maestro's prize card, and the "armed" prize a Create button sends with the start.
// The server decides everything (who may, the roll, the prize); the page only shows it. Local test (?mock=1 on
// localhost) talks to scripts/clipping/localServer.mjs, which plays the same rules with mock accounts.
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { supabase } from "./supabaseClient";
import { useAuth } from "../context/AuthContext";
import { LOCAL } from "./clippingApi";
import { onAccountSwitch } from "./accountStorage";
import { LOCAL_URLS } from "./localTest";
import { PRIZES, prizeById, prizeForTemplate as prizeByTemplate } from "../../supabase/functions/_shared/wheel/config.js";
import { studioPath } from "../data/styles";
import { NIGHTMARE_WHEEL_PATH } from "./nightmareWheelAccess";
import { BLOCKY_WORLDS_PATH } from "../data/blockyWorlds";

export { PRIZES, prizeById };
export const WHEEL_MOCK = LOCAL;

const mockUser = () => { try { return sessionStorage.getItem("zyvo:clip-mockuser"); } catch { return null; } };
export async function wheelCall(action, body = {}) {
  if (WHEEL_MOCK) {
    const r = await fetch(`${LOCAL_URLS.clipping}/api`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: `wheel_${action}`, ...body, mockUser: mockUser() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error ?? "SERVER"), { code: j.code ?? "SERVER" });
    return j;
  }
  const { data, error } = await supabase.functions.invoke("wheel-api", { body: { action, ...body } });
  if (error) {
    let j = null;
    try { j = await error.context?.json?.(); } catch { /* no body */ }
    throw Object.assign(new Error(j?.error ?? "SERVER"), { code: j?.code ?? (error.context?.status === 404 ? "NOT_FOUND" : "SERVER") });
  }
  return data;
}

// ---------------------------------------------------------------- one shared state
const EMPTY = Object.freeze({ ready: false, allowed: false, level: { level: 1, progress: 0 }, newLevels: [], spins: [], prizes: [], onboarding: "no", odds: [] });
let state = EMPTY;
let loading = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f());
export const wheelState = () => state;
/** the shared wheel state without asking the server (for parts drawn inside a signed-in page: the wheel itself) */
export const useWheelSnapshot = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, wheelState, wheelState);
/** ask the server again (after a spin, a start, a finished video, focus) */
export function refreshWheel() {
  if (loading) return loading;
  loading = (async () => {
    try {
      const a = state.ready && state.allowed ? { allowed: true } : await wheelCall("access");
      if (!a.allowed) { state = { ...EMPTY, ready: true }; return state; }
      const s = await wheelCall("state");
      // level-ups the user has not seen yet (the server says them once; kept until the popup is closed)
      const seen = new Set(state.newLevels);
      state = { ...EMPTY, ...s, ready: true, allowed: true, newLevels: [...state.newLevels, ...(s.newLevels ?? []).filter((n) => !seen.has(n))] };
    } catch { state = { ...state, ready: true }; }
    finally { loading = null; emit(); }
    return state;
  })();
  return loading;
}
export const dismissLevelUps = () => { state = { ...state, newLevels: [] }; emit(); };
export function resetWheel() { state = EMPTY; emit(); }
// (owner 2026-12-11, PRIVACY) another account (or signed out): the last account's spins and prizes are gone at once
onAccountSwitch(resetWheel);

// ONE shared poller for every useWheel on the page (owner 2026-12-16, Edge Function calls: wheel-api was the most called
// function, ~30k/day: each mounted hook had its own 2-minute timer, hidden tabs kept polling, every focus asked again).
// Now: every 5 minutes and only while the tab is visible; focus / back to the tab asks again at most once a minute;
// a change on the page (a spin, a start, a finished video: wheelChanged) always asks at once.
const POLL_MS = 300_000, FOCUS_MIN_MS = 60_000;
let lastAsk = 0, users = 0, timer = null, poller = null;
// (Part B) an account the server said no to is asked once per page load, never again on focus / the timer / a change
const ask = () => { if (state.ready && !state.allowed) return undefined; lastAsk = Date.now(); return refreshWheel(); };
function startPoller() {
  const visible = () => typeof document === "undefined" || document.visibilityState === "visible";
  const arm = () => { clearInterval(timer); timer = visible() ? setInterval(() => { if (visible()) ask(); }, POLL_MS) : null; };
  const onBack = () => { arm(); if (visible() && Date.now() - lastAsk > FOCUS_MIN_MS) ask(); };
  const onChanged = () => ask();
  window.addEventListener("focus", onBack);
  document.addEventListener("visibilitychange", onBack);
  window.addEventListener("zyvo:wheel-changed", onChanged);
  arm();
  return () => { clearInterval(timer); timer = null; window.removeEventListener("focus", onBack); document.removeEventListener("visibilitychange", onBack); window.removeEventListener("zyvo:wheel-changed", onChanged); };
}

/** the wheel state for this signed-in account (null user = nothing); refreshes on mount, on a change, and while visible */
export function useWheel(userId) {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, wheelState, wheelState);
  useEffect(() => {
    if (!userId) { resetWheel(); return undefined; }
    if (!state.ready || Date.now() - lastAsk > FOCUS_MIN_MS) ask();
    if (users++ === 0) poller = startPoller();
    return () => { if (--users === 0) { poller?.(); poller = null; } };
  }, [userId]);
  return userId ? s : EMPTY;
}
export const wheelChanged = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event("zyvo:wheel-changed")); };

// ---------------------------------------------------------------- the armed prize (Create now -> that page's start)
const ARMED = "zyvo:prize-armed";
/** remember which prize the next start of this template uses (set by Create now; the page shows Prize · Free) */
export function armPrize(prize) { try { sessionStorage.setItem(ARMED, JSON.stringify({ id: prize.id, template: prize.template, label: prize.label })); } catch { /* blocked */ } }
export function disarmPrize() { try { sessionStorage.removeItem(ARMED); } catch { /* blocked */ } }
/** the armed prize for this template, if the user still holds it ready (the server checks again at start) */
export function armedPrize(template, s = state) {
  let a = null;
  try { a = JSON.parse(sessionStorage.getItem(ARMED) ?? "null"); } catch { a = null; }
  if (!a || a.template !== template) return null;
  const p = s.prizes.find((x) => x.id === a.id && x.status === "ready");
  return p ?? (s.ready ? null : a);
}
/** a ?prize=<id> in the address arms it for this page's template (the inbox, Maestro's card and the onboarding
 *  button open pages with it) */
export function armFromUrl(template = null) {
  if (typeof window === "undefined") return;
  const id = new URLSearchParams(window.location.search).get("prize");
  if (!id) return;
  const p = state.prizes.find((x) => x.id === id);
  if (p) armPrize(p);
  else { try { const t = template ?? new URLSearchParams(window.location.search).get("t") ?? null; sessionStorage.setItem(ARMED, JSON.stringify({ id, template: t ?? "", label: "Free video" })); } catch { /* blocked */ } }
}
/** a page's start button: the won prize armed for this template (null = none), with its length; arms ?prize= */
export function usePrizeFor(template, enabled = true) {
  const { user } = useAuth() ?? {};
  const w = useWheel(enabled ? user?.id ?? (WHEEL_MOCK ? "local" : null) : null);
  useEffect(() => { if (enabled && template) armFromUrl(template); }, [template, enabled]);
  const p = enabled && template ? armedPrize(template, w) : null;
  // (2026-12-17) the same object until the prize changes: pages list it in effect dependencies, and a new object on
  // every render looped them forever (Clipping after the onboarding spin: the page froze, links changed only the address)
  const id = p?.id ?? null, length = p ? p.length ?? prizeByTemplate(template)?.length ?? 60 : null, label = p?.label ?? null;
  return useMemo(() => (id ? { id, length, label } : null), [id, length, label]);
}
/** a prize was used by a start: forget it here and ask the server again */
export function prizeUsed() { disarmPrize(); wheelChanged(); }

// ---------------------------------------------------------------- the email link (LAUNCH 2026-12-10)
// https://tryzyvo.com/?spin=1 (plus UTM tags): signed in = their spin opens straight away (WheelTopBar); signed out =
// the login page first, then back to the same link (afterLogin), and the spin opens.
export function hasSpinLink() {
  try { return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("spin") === "1"; } catch { return false; }
}
/** take ?spin=1 out of the address (the UTM tags stay) so a refresh or Back doesn't open it again */
export function clearSpinLink() {
  try { const u = new URL(window.location.href); u.searchParams.delete("spin"); window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}${u.hash}`); } catch { /* old browser */ }
}
/** the spin the link opens: the email gift spin first, then any other waiting spin (null = none left) */
export const linkSpin = (spins = []) => spins.find((s) => s.source === "email-launch-dec") ?? spins[0] ?? null;

/** where a prize is made: Clipping for Reddit / Document Story, the template's own page for the rest */
export function prizeRoute(p) {
  const q = `prize=${encodeURIComponent(p.id)}`;
  if (p.template === "clipping-reddit" || p.template === "clipping-document") return `${studioPath("clipping")}?new=1&t=${p.template}&${q}`;
  if (p.template === "nightmare-wheel") return `${NIGHTMARE_WHEEL_PATH}?${q}`;
  if (p.template === "scary-stories") return `${studioPath("short-form")}?template=the-witness&${q}`;
  return `${BLOCKY_WORLDS_PATH}?${q}`;
}
/** open a prize: arm it, then go */
export function openPrize(p, navigate) { armPrize(p); navigate(prizeRoute(p)); }

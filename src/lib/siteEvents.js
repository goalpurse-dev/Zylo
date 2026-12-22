// Tracking in our own database (owner 2026-12-22, step 5): the EXISTING funnel event log (funnel_events through the
// track_funnel_event function). Never throws, never waits on the page, never blocks a click.
//   - signed-in visitors: tied to the account; signed-out visitors (pricing page only): a random id kept in this
//     browser after the cookie banner's "Accept" (anonId), sent with signed-in rows too, so a later sign-up can be
//     joined to earlier visits in a query; without "Accept", a per-page-load id that is never stored.
//   - the owner's look (admin preview) records nothing.
import { supabase } from "./supabaseClient";
import { adminPreviewMode } from "./onboarding";
import { COOKIE_CONSENT_COOKIE } from "./cookieConsent";

const ANON_KEY = "zyvo:aid";
const uuid = () => (globalThis.crypto?.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (Math.random() * 16) >> (c / 4)).toString(16)));

// Without "Accept" on the cookie banner nothing is stored in the browser: the id then lives only in this page's
// memory (a new one on every page load), so rows can't be joined across visits.
const pageOnlyId = uuid();
const cookiesAccepted = () => {
  try { return `; ${document.cookie}`.includes(`; ${COOKIE_CONSENT_COOKIE}=accepted`); } catch { return false; }
};

/** This browser's random tracking id (no personal data in it); kept only after the cookie banner's "Accept". */
export function anonId() {
  if (!cookiesAccepted()) return pageOnlyId;
  try {
    let id = localStorage.getItem(ANON_KEY);
    if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) { id = uuid(); localStorage.setItem(ANON_KEY, id); }
    return id;
  } catch { return pageOnlyId; }
}

/** One page visit's id, for grouping the rows of that visit. */
export const newVisitId = () => uuid();

let countryAsk = null;
/** The visitor's country (two letters) from /api/geo, asked once per page load (kept in memory only); null when unknown. */
export function visitorCountry() {
  countryAsk ??= fetch("/api/geo", { headers: { Accept: "application/json" } })
    .then((r) => (r.ok ? r.json() : null)).then((j) => (/^[A-Z]{2}$/.test(j?.country ?? "") ? j.country : null)).catch(() => null);
  return countryAsk;
}

/** One row in the funnel event log. */
export function trackEvent(event, props = {}) {
  if (adminPreviewMode()) return;
  try { supabase.rpc("track_funnel_event", { p_event: event, p_props: props, p_anon_id: anonId() }).then(() => {}, () => {}); } catch { /* never breaks the page */ }
}

/**
 * The same, for a page that is closing (the visit's summary row): a keepalive request that outlives the page.
 * Signed in: with the session token; signed out: as the anonymous visitor.
 */
let token = null, watching = false;
/** Keeps the session token at hand for trackOnLeave (started from the page, never at import: the prerender imports this). */
export function watchSession() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  supabase.auth?.getSession?.().then(({ data }) => { token = data?.session?.access_token ?? null; }, () => {});
  supabase.auth?.onAuthStateChange?.((_e, session) => { token = session?.access_token ?? null; });
}
export function trackOnLeave(event, props = {}) {
  if (adminPreviewMode()) return;
  try {
    const url = `${String(import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/$/, "")}/rest/v1/rpc/track_funnel_event`;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
    fetch(url, {
      method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${token ?? key}` },
      body: JSON.stringify({ p_event: event, p_props: props, p_anon_id: anonId() }),
    }).catch(() => {});
  } catch { /* never breaks the page */ }
}

/**
 * Credits ran out: a template's server said "not enough credits". Recorded once per account (the first time); the
 * server reads the balance itself, the page only says the template and what it needed.
 */
export function noteCreditsShort(template, needed) {
  const n = Number(needed);
  trackEvent("credits_ran_out", { template, needed: Number.isFinite(n) && n > 0 ? Math.round(n) : null });
}

// The page the visitor was on before this one, inside the app (SiteTracking calls rememberPath on every route change).
let prevPath = null, curPath = null;
export function rememberPath(path) {
  if (path !== curPath) { prevPath = curPath; curPath = path; }
}
/** The previous page of the app (child pages ask before the app has noted the new route, so both cases are covered). */
export const lastPath = () => (typeof window !== "undefined" && curPath && curPath !== window.location.pathname ? curPath : prevPath);

// Scary Stories: the site's door to scary-api (supabase/functions/scary-api). The server decides who may use it
// (SCARY_STORIES_ACCESS) and checks credits before anything runs; the page only asks.
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import { useAuth } from "../context/AuthContext";

const BASE = `${String(import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/$/, "")}/functions/v1/scary-api`;

export class ScaryError extends Error {
  constructor(code, message, extra = {}) { super(message); this.code = code; Object.assign(this, extra); }
}

async function call(action, body = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new ScaryError("SIGN_IN", "Sign in to make a video.");
  let res;
  try {
    res = await fetch(BASE, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) });
  } catch {
    throw new ScaryError("NETWORK", "We're having a short outage, try again soon.");
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new ScaryError(out?.code ?? "SERVER", out?.error ?? "We're having a short outage, try again soon.", out ?? {});
  return out;
}

/** a new series and its episode 1: { scenario, twist, idea, episodes } -> { run, series, price } */
// (owner 2026-12-03) a start may use the free first episode: the access answers are asked again afterwards
export const startScarySeries = async (input) => { const r = await call("start", input); answers.clear(); return r; };
/** the next episode of a series: -> { run, series, price } */
export const startNextEpisode = (seriesId) => call("start", { seriesId });
export const scaryStatus = (runId) => call("status", { runId });
export const scaryQuote = (episodes) => call("quote", { episodes });
export const scaryList = () => call("list");
// (owner 2026-12-04) the free episode waiting for its episode 2 (Home's "Finish your next episode" popup)
export const scaryPending = () => call("pending");
/** when a free episode is removed, in the viewer's own time: "Monday 7 December, 10:00" */
export const removalDay = (iso) => new Date(iso).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
/** the story so far + the next episode and its price (Maestro's card) */
export const scarySeries = (seriesId) => call("series", { seriesId });

// the access answer per viewer ("guest" or the account id), so signing in asks again
const answers = new Map();
/** a logged-out visitor asks with the public key: the server answers only "is it open?" + the price */
async function guestAccess() {
  const { data, error } = await supabase.functions.invoke("scary-api", { body: { action: "access" } });
  if (error) throw new ScaryError("SERVER", "Scary Stories is not available right now.");
  return data ?? {};
}
/** may this account make Scary Stories videos? (owner-only until the switch opens it) + the price of one episode */
export function useScaryAccess(enabled = true) {
  const { user, loading: authLoading } = useAuth();
  const who = authLoading ? null : user?.id ?? "guest";
  const [state, setState] = useState(() => (who && answers.get(who)) || { loading: true, allowed: false, perEpisode: null });
  useEffect(() => {
    if (!enabled || !who) return;
    if (answers.has(who)) { setState(answers.get(who)); return; }
    let live = true;
    (who === "guest" ? guestAccess() : call("access"))
      .then((r) => { const a = { loading: false, allowed: Boolean(r.allowed), perEpisode: r.perEpisode ?? null, freeFirst: Boolean(r.freeFirst) }; answers.set(who, a); if (live) setState(a); })
      .catch(() => { if (live) setState({ loading: false, allowed: false, perEpisode: null }); });
    return () => { live = false; };
  }, [enabled, who]);
  return enabled ? state : { loading: false, allowed: false, perEpisode: null };
}

export const scaryRunPath = (runId) => `/create/scary/${runId}`;

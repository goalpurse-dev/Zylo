// Scary Stories: the site's door to scary-api (supabase/functions/scary-api). The server decides who may use it
// (SCARY_STORIES_ACCESS) and checks credits before anything runs; the page only asks.
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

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
export const startScarySeries = (input) => call("start", input);
/** the next episode of a series: -> { run, series, price } */
export const startNextEpisode = (seriesId) => call("start", { seriesId });
export const scaryStatus = (runId) => call("status", { runId });
export const scaryQuote = (episodes) => call("quote", { episodes });
export const scaryList = () => call("list");
/** the story so far + the next episode and its price (Maestro's card) */
export const scarySeries = (seriesId) => call("series", { seriesId });

let cached = null;
/** may this account make Scary Stories videos? (owner-only until the switch opens it) + the price of one episode */
export function useScaryAccess(enabled = true) {
  const [state, setState] = useState(cached ?? { loading: true, allowed: false, perEpisode: null });
  useEffect(() => {
    if (cached || !enabled) return;
    let live = true;
    call("access").then((r) => { cached = { loading: false, allowed: Boolean(r.allowed), perEpisode: r.perEpisode ?? null }; if (live) setState(cached); })
      .catch(() => { if (live) setState({ loading: false, allowed: false, perEpisode: null }); });
    return () => { live = false; };
  }, [enabled]);
  return enabled ? state : { loading: false, allowed: false, perEpisode: null };
}

export const scaryRunPath = (runId) => `/create/scary/${runId}`;

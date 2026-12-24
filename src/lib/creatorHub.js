// THE CREATOR HUB on the site (owner 2026-12-24, step 13): the client of hub-api, what is kept in this browser, and the
// addresses. Who sees the hub, the one free preview, the money and the finished video are all decided by the server.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient";
import { trackEvent } from "./siteEvents";
import { HUB_PATH, hubDemo, hubPath } from "./hubPath";
import { defaultSettings, hubTemplate } from "../../supabase/functions/_shared/hub/settings.js";
import { showcaseVideos } from "../../supabase/functions/_shared/clipping/showcase.js";

export { HUB_PATH, hubDemo, hubPath };

// ---------------------------------------------------------------- the example videos (real ones, made with Zyvo)
// public/creator-hub: the strongest seconds of each, cut so that the first frame (and the picture) shows a character
const reddit = showcaseVideos("clipping-reddit").find((v) => v.id === "reddit-classic-city") ?? showcaseVideos("clipping-reddit")[0];
const cut = (name, video) => ({ poster: `/creator-hub/${name}.webp`, clip: `/creator-hub/${name}.mp4`, video });
export const EXAMPLES = Object.freeze({
  "scary-stories": cut("grandmas-rules", "/styles/scary-stories/grandmas-rules.mp4"),
  "nightmare-wheel": cut("nightmare-wheel", "/styles/nightmare-wheel/examples/bloody-mary-vs-medusa.mp4"),
  "in-this-town": cut("in-this-town", "/in-this-town/stories/milo.mp4"),
  "clipping-reddit": cut("clipping-reddit", reddit?.web ?? reddit?.src ?? null),
});
/** the example next to the settings follows the story they pick */
export const exampleFor = (id, settings) => (id === "scary-stories" && settings?.scenario
  ? cut(settings.scenario, `/styles/scary-stories/${settings.scenario}.mp4`) : EXAMPLES[id]);

// ---------------------------------------------------------------- hub-api
export async function hubCall(action, body = {}) {
  const demo = hubDemo();
  if (import.meta.env.DEV && demo) return (await import("./creatorHubDemo.js")).demoCall(demo, action, body);
  const { data, error } = await supabase.functions.invoke("hub-api", { body: { action, ...body } });
  if (error) {
    let j = null;
    try { j = await error.context?.json?.(); } catch { /* no body: the connection */ }
    throw Object.assign(new Error(j?.error ?? "We could not reach Zyvo. Check your connection and try again."), { code: j?.code ?? "NETWORK" });
  }
  return data;
}

/**
 * Is the hub this account's first page? { open, has }: asked once per page load; anything that goes wrong, or takes
 * longer than 4 seconds, means "no" and today's flow.
 */
let asked = null;
export function hubStatus(userId, { fresh = false } = {}) {
  if (hubDemo()) return Promise.resolve({ open: true, has: true });
  if (!userId) return Promise.resolve({ open: false, has: false });
  if (!fresh && asked?.userId === userId) return asked.answer;
  const no = { open: false, has: false };
  const answer = Promise.race([
    supabase.rpc("hub_status").then(({ data, error }) => (error || !data ? no : data), () => no),
    new Promise((r) => setTimeout(() => r(no), 4000)),
  ]);
  asked = { userId, answer };
  return answer;
}

// ---------------------------------------------------------------- the choices, kept in this browser
// localStorage, so a refresh, Back and a later visit find them. Another account wipes it (accountStorage.js).
const DRAFT = "zyvo:hub-draft";
const read = () => { try { return JSON.parse(localStorage.getItem(DRAFT) ?? "null") ?? {}; } catch { return {}; } };
export function readDraft() {
  const d = read();
  return { template: hubTemplate(d.template)?.id ?? null, settings: d.settings && typeof d.settings === "object" ? d.settings : {}, plan: d.plan === "pro" ? "pro" : "starter" };
}
export function writeDraft(patch) {
  const d = readDraft();
  try { localStorage.setItem(DRAFT, JSON.stringify({ ...d, ...patch, settings: { ...d.settings, ...(patch.settings ?? {}) } })); } catch { /* storage blocked: the choices live in this page only */ }
}
/** the settings to show: what is being made (fixed) > what was typed here > what the server kept > the defaults */
export function settingsFor(id, video) {
  const base = defaultSettings(id), kept = readDraft().settings[id];
  if (video && settingsFixed(video)) return { ...base, ...video.settings };
  return { ...base, ...(kept ?? video?.settings ?? {}) };
}
export const settingsFixed = (v) => ["queued", "working", "ready"].includes(v?.preview) || (v?.finish ?? "none") !== "none";

/** everything the pages need, kept fresh while something is being made */
export function useHub() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const live = useRef(true), timer = useRef(null);
  const load = useCallback(async () => {
    try { const s = await hubCall("state"); if (live.current) { setData(s); setError(null); } return s; } catch (e) { if (live.current) setError(e); return null; }
  }, []);
  useEffect(() => { live.current = true; load(); return () => { live.current = false; clearTimeout(timer.current); }; }, [load]);
  const vs = data?.videos ?? [];
  const wait = vs.some((v) => ["queued", "working"].includes(v.preview)) ? 2500 : vs.some((v) => ["starting", "making"].includes(v.finish)) ? 6000 : null;
  useEffect(() => {
    clearTimeout(timer.current);
    if (!wait && !error) return undefined;
    // a hidden tab doesn't ask; it looks again the moment it is opened. A lost connection is tried again by itself
    const visible = () => document.visibilityState !== "hidden";
    timer.current = setTimeout(() => { if (visible()) load(); }, error ? 5000 : wait);
    const back = () => { if (visible()) load(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(timer.current); document.removeEventListener("visibilitychange", back); };
  }, [data, error, wait, load]);
  return { data, error, reload: load, setData };
}

/** a computer (1024 px and wider: no bottom nav) */
export function useWide() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => { const m = window.matchMedia("(min-width: 1024px)"), on = () => setWide(m.matches); on(); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  return wide;
}

/** one row in the existing event log (nothing in the demo) */
export const hubTrack = (event, props = {}) => { if (!hubDemo()) trackEvent(event, props); };

export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

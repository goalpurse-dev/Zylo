// The creator hub without a server, for npm run dev only (creatorHub.js loads it only there; it is not in the live site).
// ?hub_demo=1        the whole way with example videos; nothing is generated, charged or sent
//   fail   the first preview fails, the retry works      fail2  both fail         refused  the writer refuses the idea
//   limit  today's previews are used up                  used   the preview was used on Scary Stories already
//   slow   a preview that takes long                     paid   an account that has a plan and credits
//   deal   15% off for this person                       unknown  the amount can't be known   videofail  the paid video fails
import { checkedJob, HUB_PRICE_KEYS, hubTemplate, videoTitle } from "../../supabase/functions/_shared/hub/settings.js";
import { exampleFor } from "./creatorHub";

const KEY = "zyvo:hub-demo-world";
const PRICES = { "scary-stories:episode": 15, "nightmare-wheel:60": 35, "nightmare-wheel:90": 45, "nightmare-wheel:120": 55, "blocky-worlds:video-60": 219, "blocky-worlds:video-90": 313, "blocky-worlds:video-120": 407, "clipping-story:30": 8, "clipping-story:60": 16, "clipping-story:120": 24, "clipping-story:180": 27, "clipping-story:300": 30 };
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const save = (w) => sessionStorage.setItem(KEY, JSON.stringify(w));
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };

export async function demoCall(mode, action, body) {
  await new Promise((r) => setTimeout(r, 350));
  const w = { videos: [], credits: mode === "paid" ? 750 : 0, plan: mode === "paid" ? "starter" : "free", gift: null, ...load() };
  if (mode === "used" && !w.videos.length) w.videos.push({ id: "d0", template: "scary-stories", settings: checkedJob("scary-stories", { scenario: "back-seat" }).settings, preview: "ready", attempts: 1, finish: "none", t: Date.now() });
  const now = Date.now(), mine = (t) => w.videos.find((v) => v.template === t);
  for (const v of w.videos) { // time passes
    const secs = mode === "slow" ? 90 : 7;
    if (v.preview === "queued" && now - v.t > 1500) v.preview = "working";
    if (v.preview === "working" && now - v.t > secs * 1000) { v.preview = mode === "fail2" || mode === "refused" || (mode === "fail" && v.attempts === 1) ? "failed" : "ready"; v.refused = mode === "refused"; }
    if (["starting", "making"].includes(v.finish)) { v.finish = now - v.f > 2500 ? "making" : "starting"; v.progress = Math.min(99, Math.round((now - v.f) / 160)); if (now - v.f > 16000) v.finish = mode === "videofail" ? "failed" : "done"; if (v.finish === "failed") w.credits += v.price; }
    if (v.wanted && v.finish === "none" && w.plan !== "free" && w.credits >= PRICES[v.priceKey]) { Object.assign(v, { finish: "starting", f: now, price: PRICES[v.priceKey] }); w.credits -= v.price; }
  }
  const used = w.videos.find((v) => v.attempts > 0);
  const left = !w.gift && (!used || (used.preview === "failed" && used.attempts < 2 && used.finish === "none"));
  const view = (v) => ({ ...v, at: new Date(v.t ?? now).toISOString(), title: videoTitle(v.template, v.settings), retry: v.preview === "failed" && v.attempts < 2, previewUrl: v.preview === "ready" ? exampleFor(v.template, v.settings).clip : null, videoUrl: v.finish === "done" ? exampleFor(v.template, v.settings).video : null, charged: v.finish === "failed" || undefined });
  const state = () => ({ open: true, videos: w.videos.map(view), prices: Object.fromEntries(HUB_PRICE_KEYS.map((k) => [k, PRICES[k]])), credits: w.credits, plan: w.plan, paid: w.plan !== "free", previewLeft: left, previewOf: used?.template ?? null, full: mode === "limit", gift: w.gift });
  const keep = (extra) => {
    const c = checkedJob(body.template, body.settings, "demo");
    let v = mine(body.template);
    if (!v) w.videos.unshift(v = { id: `d${now}`, template: body.template, preview: "none", attempts: 0, finish: "none" });
    if (["none", "failed"].includes(v.preview)) Object.assign(v, { settings: c.settings, priceKey: c.priceKey });
    return Object.assign(v, extra);
  };
  let out = { ok: true };
  if (action === "state") out = state();
  else if (action === "save") out = { video: view(keep({})) };
  else if (action === "preview") {
    if (!hubTemplate(body.template)?.preview) fail("NO_PREVIEW", "This template has no preview.");
    if (mode === "limit") out = { result: "limit" };
    else if (["queued", "working", "ready"].includes(mine(body.template)?.preview)) out = { result: "same", video: view(mine(body.template)) };
    else if (!left) out = { result: "used" };
    else { const n = used?.attempts ?? 0; if (used) used.attempts = 0; out = { result: "started", video: view(keep({ preview: "queued", attempts: n + 1, t: now })) }; }
  } else if (action === "offer") {
    const plan = (credits, full) => ({ credits, full, pay: mode === "unknown" ? null : mode === "deal" ? { today: Math.round(full * 0.85), full, percentOff: 15, why: "checkout15" } : { today: full, full, percentOff: 0, why: null } });
    out = { currency: "eur", plans: { starter: plan(750, 1800), pro: plan(1600, 3800) } };
  } else if (action === "want" || action === "finish") { for (const v of w.videos) v.wanted = v.template === body.template; if (action === "finish") out = state(); }
  else if (action === "demo_paid") { w.plan = body.plan; w.credits += body.plan === "pro" ? 1600 : 750; }
  else if (action === "not_now") for (const v of w.videos) v.wanted = false;
  else if (action === "gift") out = { gift: w.gift = { id: "demo", status: "ready" } };
  save(w);
  return out;
}

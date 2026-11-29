// In This Town's LIVE FEED in the chat (owner 2026-11-27; the contract is docs/in-this-town-live-feed.md, written with
// the engine). It rides on the status call the chat already makes every 8 s: `live` is there only for the owner's
// Three.js runs, so everything here is optional and the chat falls back to the step line + percent.
//   - the current step in plain words
//   - a grid that fills in one still at a time, with "17 of 38 shots"
//   - a repaired shot REPLACES its old still (same shot number, a higher version), never the other way round
//   - then the finished video (the existing finalUrl)

/**
 * about how long an In This Town video takes, in minutes (owner 2026-11-27: "about 10 minutes" on the making card).
 * From the owner's first chat run: 60 s finished in 8.4 min (planning ~3 min + ~5.5 min per minute of video).
 */
// (the engine, 2026-11-29, owner path v36 stage-first directing: ~18-20 min from the order to the review; after "Make my video"
// 6-9 min, or 2-3 min when pressed within 10 min while the GPU stays warm)
export const TOWN_ETA = "About 20 minutes to your review, then 3-9 minutes after Make my video.";
/** when nothing has moved for this long after "Make my video", the card says so and offers it again */
export const STALL_MS = 30 * 1000;
/**
 * the wait in line (the engine's status.queue: { queuePosition, lane: "video" | "preview", etaSec = until it starts,
 * doneEtaSec = until it's finished }) in plain words, or null when it isn't waiting
 */
export function queueWords(q) {
  const pos = Number(q?.queuePosition);
  if (!Number.isFinite(pos) || pos < 1) return null;
  const min = (s) => Math.max(1, Math.round(Number(s) / 60));
  const start = Number(q.etaSec) > 0 ? ` · starts in about ${min(q.etaSec)} min` : "";
  const done = Number(q.doneEtaSec) > 0 ? `, ready in about ${min(q.doneEtaSec)} min` : "";
  return `You're number ${pos} in line${start}${done}.`;
}
export const townMinutes = (seconds) => Math.max(5, Math.round(3 + (5.5 * (Number(seconds) || 60)) / 60));

/** keep a still's signed link while it is fresh (the server re-signs every answer; reloading 38 images every 8 s is waste) */
export const THUMB_KEEP_MS = 40 * 60 * 1000;

/** the steps the feed names, in order, with the words the chat shows when the engine sends none */
export const TOWN_STEPS = Object.freeze([
  { id: "voice", words: "Recording the voice" },
  { id: "directing", words: "Planning every shot" },
  { id: "previews", words: "Test-shooting every shot" },
  { id: "checking", words: "Checking every shot" },
  { id: "fixing", words: "Fixing weak shots" },
  { id: "rendering", words: "Making the final video" },
  { id: "finishing", words: "Finishing" },
  { id: "done", words: "Done" },
]);
const STAGE_OF = { queued: "voice", voice: "voice", plan: "directing", render: "rendering", done: "done" };

/**
 * merges one status answer's `live` into what the chat shows. prev = the last merged feed (or null), now = Date.now().
 * Returns null while there is no feed (a customer run, the old engine, or the planner hasn't started).
 */
const urlOf = (x) => (typeof x === "string" && /^(https?:|\/|blob:|data:)/.test(x) ? x : null);
/** { start, mid, end } image links (the status answer signs them; a plain path or a *Url field both work), or null */
export function framesOf(f) {
  if (!f || typeof f !== "object") return null;
  const pick = (k) => urlOf(f[`${k}Url`] ?? f[k]);
  const out = { start: pick("start"), mid: pick("mid"), end: pick("end") };
  return out.start || out.mid || out.end ? out : null;
}
/** a shot's versions: [{ v, label, stillUrl, thumbUrl, frames, ok, why, note }] (the original is always first) */
export function versionsOf(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((x) => Number.isInteger(Number(x?.v)) && Number(x.v) > 0).map((x) => ({
    v: Number(x.v), label: String(x.label ?? (Number(x.v) === 1 ? "Original" : `Fix ${Number(x.v) - 1}`)).slice(0, 30),
    stillUrl: urlOf(x.stillUrl ?? x.still), thumbUrl: urlOf(x.thumbUrl ?? x.thumb) ?? urlOf(x.stillUrl ?? x.still), frames: framesOf(x.frames),
    ok: x.ok !== false, why: x.why ? String(x.why).slice(0, 200) : null, note: x.note ? String(x.note).slice(0, 200) : null,
  })).sort((a, b) => a.v - b.v);
}

export function mergeLive(prev, live, now = Date.now()) {
  if (!live || live.v !== 1 || !Array.isArray(live.shots)) return prev ?? null;
  const old = new Map((prev?.shots ?? []).map((s) => [s.n, s]));
  const shots = [];
  for (const s of live.shots) {
    const n = Number(s?.n);
    if (!Number.isInteger(n) || n < 1) continue;
    const o = old.get(n);
    const v = Math.max(0, Number(s.v) || 0);
    // an answer that is older than what is on screen never brings an old still back
    if (o && o.v > v) { shots.push(o); continue; }
    const sameStill = Boolean(o && o.v === v && o.thumbUrl);
    const keepLink = sameStill && now - o.linkAt < THUMB_KEEP_MS;
    shots.push({
      // the words spoken over this shot (the engine's "said"), else its line
      n, line: Number(s.line) || null, text: String(s.said ?? s.text ?? "").slice(0, 400), busy: Boolean(s.busy),
      state: ["pending", "pass", "fail", "repaired", "safe"].includes(s.state) ? s.state : "pending",
      v, why: s.why ? String(s.why) : null,
      // why a repaired / replaced shot was changed, in plain words (the engine's "change"; a plain default otherwise)
      change: changeWords(s),
      // the director review: a shot that needs a look (plain reason + the engine's suggested fix), null when fine
      flag: s.flag && typeof s.flag === "object" && s.flag.why ? { why: String(s.flag.why).slice(0, 200), suggest: s.flag.suggest ? String(s.flag.suggest).slice(0, REVIEW_NOTE_MAX) : null } : null,
      stillUrl: keepLink && o.stillUrl ? o.stillUrl : (s.stillUrl ?? null),
      // the quick fixes that fit this shot (e.g. "Wrong character" only with people in it); else review.quick
      quick: quickOf(s.quick),
      thumbUrl: keepLink ? o.thumbUrl : (s.thumbUrl ?? null),
      // (2026-11-29) the shot's start / middle / end frames (the movement) and its versions (Original, Fix 1 ...): the
      // chosen one goes in the video; picking another is free (reviewPick)
      frames: framesOf(s.frames),
      versions: versionsOf(s.versions),
      chosen: Number.isInteger(Number(s.chosen)) && Number(s.chosen) > 0 ? Number(s.chosen) : null,
      linkAt: keepLink ? o.linkAt : now,
      // a repair that arrived in THIS answer: the tile shows it with a short flash
      replacedAt: o && v > o.v && o.v > 0 ? now : (o?.replacedAt ?? null),
    });
  }
  shots.sort((a, b) => a.n - b.n);
  const total = Number(live.count?.total) || shots.length;
  const done = Number(live.count?.done) || shots.filter((s) => s.v > 0).length;
  return {
    stage: String(live.step?.stage ?? "directing"),
    words: String(live.step?.words ?? "") || stepWords(live.step?.stage),
    detail: String(live.step?.detail ?? "") || (total ? `${done} of ${total} shots` : ""),
    count: { done, total, pass: Number(live.count?.pass) || 0, fail: Number(live.count?.fail) || 0 },
    shots, videoReady: live.video?.ready === true, updatedAt: live.updatedAt ?? null,
    review: withFlagCount(reviewOf(live.review), shots),
  };
}

/**
 * THE REVIEW PAUSE (owner 2026-11-27; the proposed contract in docs/in-this-town-live-feed.md "review"): after the test
 * shots the run waits for the owner: Continue, or a change to one shot; with no answer it carries on by itself at
 * `until` (60 s). Absent = no pause (the chat shows nothing extra).
 *   live.review = { open: boolean, until: ISO, seconds: 60, notes: [{ n, note, state: "queued" | "done" | "skipped" }] }
 */
/*
 * THE DIRECTOR REVIEW (owner 2026-11-28: "the customer is the director"; docs/in-this-town-live-feed.md "The director
 * review"): no countdown, it waits for "Make my video". Optional: flagged, fixes {used,max}, help, quick chips, aiFix.
 */
export function reviewOf(r) {
  if (!r || typeof r !== "object") return null;
  const nums = (a) => (Array.isArray(a) ? a.map(Number).filter(Number.isInteger) : []);
  // (2026-11-29) the AI fix is off for customers (the engine: aiFix null + aiFixOn false); only an aiFixOn that isn't false shows it
  const ai = r.aiFixOn !== false && r.aiFix && typeof r.aiFix === "object" && Number(r.aiFix.credits) > 0 ? r.aiFix : null;
  const max = Number(r.fixes?.max) || 0;
  return {
    open: r.open === true,
    openedAt: r.openedAt ? String(r.openedAt) : null, // when the review opened (the 24-hour reminder); optional
    // the customer is the director: never a countdown, even if an older engine still sends `until`
    until: null, seconds: 0,
    flagged: Math.max(0, Number(r.flagged) || 0),
    fixCredit: Math.max(0, Number(r.fixCredit) || 0), // what a fix past the free ones costs (owner 2026-11-28: 1 credit)
    fixes: max > 0 ? { used: Math.min(max, Math.max(0, Number(r.fixes.used) || 0)), max } : null,
    help: r.help ? String(r.help).slice(0, 200) : null,
    quick: quickOf(r.quick),
    // the machine stops while the customer reviews: a fix or "Make my video" first starts it again (~30-60 s)
    // (2026-11-29) the engine's own plain line and its time ("Starting the video machine (try 2 of 3)", busy.at), kept for
    // any step: "Make my video" shows it, and a busy that stops changing for 30 s is said (TownLiveFeed)
    busy: r.busy && (["starting", "shooting", "checking"].includes(r.busy.what) || r.busy.text) ? { what: ["starting", "shooting", "checking"].includes(r.busy.what) ? r.busy.what : "working", shots: nums(r.busy.shots), text: r.busy.text ? String(r.busy.text).slice(0, 160) : null, at: r.busy.at ? String(r.busy.at) : null } : null,
    aiFix: ai ? {
      // (2026-11-29) credits = the engine's capped price (min(cap, 5 x flagged)), the one shown and charged; full = uncapped
      credits: Number(ai.credits), ...(Number(ai.full) > 0 ? { full: Number(ai.full) } : {}), ...(Number(ai.cap) > 0 ? { cap: Number(ai.cap) } : {}), shots: nums(ai.shots), state: ["ready", "running", "done"].includes(ai.state) ? ai.state : "ready",
      fixing: nums(ai.fixing), fixed: nums(ai.fixed), failed: nums(ai.failed), refunded: Math.max(0, Number(ai.refunded) || 0),
    } : null,
    // check: the new still checked against the customer's own words; ok:false = it still doesn't show what they asked
    notes: Array.isArray(r.notes) ? r.notes.filter((x) => Number.isInteger(Number(x?.n))).map((x) => ({
      n: Number(x.n), note: String(x.note ?? "").slice(0, 300), state: String(x.state ?? "queued"),
      ...(x.check && typeof x.check === "object" ? { check: { ok: x.check.ok !== false, why: x.check.why ? String(x.check.why).slice(0, 200) : null } } : {}),
      // a fix that couldn't be done ("There's nobody in this shot to change."), not counted, with the closest offer
      ...(x.why ? { why: String(x.why).slice(0, 200), offer: x.offer ? String(x.offer).slice(0, REVIEW_NOTE_MAX) : null } : {}),
    })) : [],
  };
}
function quickOf(list) {
  return Array.isArray(list) ? list.filter((q) => q?.id && q?.label).slice(0, 8).map((q) => ({ id: String(q.id), label: String(q.label).slice(0, 30) })) : [];
}
/** what the engine is doing during the review, in plain words (null when idle) */
export function busyWords(busy) {
  if (!busy) return null;
  if (busy.text) return busy.text;   // the engine's own plain line wins
  const which = busy.shots.length ? ` ${busy.shots.length === 1 ? "shot" : "shots"} ${busy.shots.join(", ")}` : "";
  return busy.what === "starting" ? "Getting the camera ready…" : busy.what === "shooting" ? `Shooting${which || " your change"}…` : `Checking${which || " the new shot"}…`;
}
const withFlagCount = (review, shots) => (review && !review.flagged ? { ...review, flagged: shots.filter((s) => s.flag).length } : review);
/** no countdown any more (the director review waits for the customer): kept so old callers read 0 */
export const reviewLeft = () => 0;
export const REVIEW_NOTE_MAX = 300;
/** the owner's review tutorial (owner 2026-11-28: "linking to my tutorial once I've made it"): set the link here */
export const REVIEW_TUTORIAL = null;
/** the prompt bar is never empty (owner 2026-11-28): the engine's suggested fix, else this hint */
export const REVIEW_HINT = "What should change? e.g. the monster looks in through the window while crouching";
export const REVIEW_HELP = "Tap any shot to change it. Press Make my video when you're happy."; // the owner's words (2026-11-28)
/** "6 shots need a look" / "1 shot needs a look"; null when none */
export const flaggedWords = (n) => (n > 0 ? `${n} ${n === 1 ? "shot needs" : "shots need"} a look` : null);
/** "Fixes left: 12 of 15" */
/** "Fixes left: 12 of 15" (+ the price after the free ones, when the engine sends one) */
export const fixesWords = (f, credit = 0) => (!f ? null : f.used >= f.max && credit > 0 ? `Free fixes used. More fixes: ${credit} ${credit === 1 ? "credit" : "credits"} each` : `Fixes left: ${f.max - f.used} of ${f.max}${credit > 0 ? `, then ${credit} ${credit === 1 ? "credit" : "credits"} each` : ""}`);

/** why a shot was changed, for a customer: the engine's own words, else a plain default (never "SIMPLER", never a code) */
export function changeWords(s) {
  if (s?.change) return String(s.change).slice(0, 200);
  if (s?.state === "repaired") return "The first try had a problem, so we shot it again.";
  if (s?.state === "safe") return "The planned shot didn't come out right, so we used a simpler shot of the same moment.";
  return null;
}

export const stepWords = (stage) => TOWN_STEPS.find((s) => s.id === stage)?.words ?? "Making your video";

/** the step line for any run (with or without a feed): { words, detail } */
export function stepLine(status, feed) {
  if (feed) return { words: feed.words, detail: feed.detail };
  const stage = status?.progress?.stage ?? status?.stage ?? STAGE_OF[status?.status] ?? null;
  return { words: stepWords(stage), detail: String(status?.progress?.detail ?? "") };
}

/*
 * THE REVIEW REMINDER (owner 2026-11-28): a review left open for 24 hours brings a top bar ("Your video is waiting for
 * your review") and a browser notification. The chat notes each open review here (first time it saw it open, or the
 * engine's review.openedAt); the reminder in the owner's layout reads it, checks the run is still waiting, then shows.
 */
export const REVIEW_REMIND_MS = 24 * 60 * 60 * 1000;
export const REVIEW_STORE_KEY = "zyvo:town-reviews-open";
/** the store after one status answer: an open review is kept (its first time), a closed one removed */
export function noteReview(store, runId, open, info = {}, now = Date.now()) {
  const next = { ...(store ?? {}) };
  if (!runId) return next;
  if (!open) { delete next[runId]; return next; }
  const old = next[runId];
  const at = Date.parse(info.openedAt ?? "") || old?.openedAt || now;
  next[runId] = { openedAt: Math.min(at, old?.openedAt ?? at), path: info.path ?? old?.path ?? "/maestro", title: String(info.title ?? old?.title ?? "").slice(0, 80), notified: old?.notified ?? false };
  return next;
}
/** the reviews open 24 hours or longer, oldest first */
export const dueReviews = (store, now = Date.now()) => Object.entries(store ?? {})
  .filter(([, r]) => r && now - r.openedAt >= REVIEW_REMIND_MS).map(([runId, r]) => ({ runId, ...r })).sort((a, b) => a.openedAt - b.openedAt);
export function readReviews() { try { return JSON.parse(localStorage.getItem(REVIEW_STORE_KEY) ?? "{}") ?? {}; } catch { return {}; } }
export function writeReviews(store) { try { localStorage.setItem(REVIEW_STORE_KEY, JSON.stringify(store)); window.dispatchEvent(new Event("zyvo:town-reviews")); } catch { /* full */ } }

// owner-only failure words and service warnings (blocky-worlds-api, zylo-15 2026-11-28): a failed run's `cause` is one
// plain sentence ("Our GPU render service (RunPod) is out of credit…"); customers only get `reason`
export const FAIL_DEFAULT = "It didn't work. Your credits were given back.";
export const failWords = (v) => String(v?.cause || v?.reason || FAIL_DEFAULT).slice(0, 400);
/** `warnings` at the top of status / list answers: [{ kind, text, balance?, at }] -> the texts to show (deduped, max 3) */
export function warningsOf(v) {
  const list = Array.isArray(v?.warnings) ? v.warnings : [];
  const seen = new Set();
  return list.map((w) => String(w?.text ?? "").trim().slice(0, 300)).filter((t) => t && !seen.has(t) && seen.add(t)).slice(0, 3);
}
/** a video's title as a file name (owner 2026-11-28: the Download saves under the title): no path or reserved characters */
export function titleFilename(title, suffix = "") {
  const t = String(title ?? "").replace(/[\u0000-\u001f<>:"/\\|?*]+/g, " ").replace(/\s+/g, " ").replace(/^[ .]+|[ .]+$/g, "").slice(0, 80).trim();
  return `${t || "In This Town video"}${suffix}.mp4`;
}

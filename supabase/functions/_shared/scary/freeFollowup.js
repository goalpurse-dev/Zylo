// SCARY STORIES: the follow-up after a FREE first episode (owner 2026-12-04), while the user buys nothing:
//   step 1   60 min   "Episode 2 of <story> is waiting"
//   step 2   1 day    "10% off to finish <story>" (the Stripe promotion code in scary_followup_settings.code)
//   step 3   3 days   "Last chance": the free episode is removed at 4 days
//   4 days            the video is deleted and its episode 2 can't be made any more (scary-followup does it)
// Buying anything (a plan or credits) stops it all and nothing is removed. Pure: the scary-followup function, the
// scary-api status and the tests share it.
import { APP_URL } from "../emailRules.js";

const MIN = 60000, H = 60 * MIN;
export const FOLLOWUP = Object.freeze({
  keepH: 96,             // the free episode is kept 4 days, then removed (unless they bought)
  percentOff: 10,
  // when each email may go, and the last moment it still makes sense (later = skipped, never sent late)
  steps: Object.freeze({
    1: { fromMin: 60, untilH: 20 },
    2: { fromMin: 24 * 60, untilH: 60 },
    3: { fromMin: 72 * 60, untilH: 92 },  // at least 4 hours before the removal
  }),
});
export const STEPS = Object.freeze([1, 2, 3]);
export const STEP_LABELS = Object.freeze({ 1: "60 min: episode 2 is waiting", 2: "1 day: 10% off", 3: "3 days: last chance" });

/** when a free episode finished at doneAt is removed */
export const expiresAt = (doneAt) => new Date(Date.parse(doneAt) + FOLLOWUP.keepH * H).toISOString();

/**
 * What to do now for one follow-up → { send: step } | { skip: step, why } | { wait: true } | { done: true }.
 *   f: { doneAt, stopped }   sends: [{ step, sentAt, skipped }]   hasCode: the 10% code is set (step 2 waits for it)
 */
export function nextAction(f, sends = [], now = Date.now(), { hasCode = false } = {}) {
  if (f?.stopped) return { done: true };
  const done = Date.parse(f?.doneAt);
  if (!Number.isFinite(done)) return { done: true };
  const had = new Set(sends.map((s) => Number(s.step)));
  for (const step of STEPS) {
    if (had.has(step)) continue;
    const t = FOLLOWUP.steps[step];
    if (now > done + t.untilH * H) return { skip: step, why: step === 2 && !hasCode ? "no code" : "too late" };
    if (now < done + t.fromMin * MIN) return { wait: true };
    if (step === 2 && !hasCode) return { wait: true };
    return { send: step };
  }
  return { done: true };
}

/** is this free episode due to be removed now? f: { expiresAt, paidAt, expiredAt } */
export const expiryDue = (f, now = Date.now()) => Boolean(f && !f.paidAt && !f.expiredAt && Number.isFinite(Date.parse(f.expiresAt)) && now >= Date.parse(f.expiresAt));

/** "in about 20 hours" / "in about 2 days" */
export function timeLeft(expires, now = Date.now()) {
  const h = Math.max(1, Math.round((Date.parse(expires) - now) / H));
  return h < 36 ? `in about ${h} hour${h === 1 ? "" : "s"}` : `in about ${Math.round(h / 24)} days`;
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const button = (url, label) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 18px"><tr><td style="border-radius:10px;background:#F43F5E">
  <a href="${esc(url)}" style="display:inline-block;padding:13px 24px;font-family:Arial,sans-serif;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none">${esc(label)}</a></td></tr></table>`;
const p = (s) => `<p style="margin:0 0 14px">${s}</p>`;
const page = (inner, footer) => `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#222222;max-width:520px">${inner}${footer.html}</div>`;

/** the button: their episode's page (it shows the episode, the deadline and the unlock button) */
export const episodeLink = (runId, step) => `${APP_URL}/create/scary/${runId}?from=email&s=${step}`;

/**
 * One email → { subject, why, render(footer) → { html, text } }.
 *   f: { runId, title, expiresAt, code }
 */
export function followupEmail(step, f, now = Date.now()) {
  const title = String(f.title || "your scary story");
  const link = episodeLink(f.runId, step);
  const left = timeLeft(f.expiresAt, now);
  const why = "You're getting this because you made a free Scary Stories episode on Zyvo.";
  const codeLine = f.code ? `Use code ${f.code} at checkout for ${FOLLOWUP.percentOff}% off your first payment.` : "";
  const mail = (subject, lines, cta) => ({
    subject, why,
    render: (footer) => ({
      html: page(`${lines.map((l) => p(l.bold ? `<b>${esc(l.text)}</b>` : esc(l.text))).join("")}${button(link, cta)}${p("Niko, Zyvo")}`, footer),
      text: [...lines.flatMap((l) => [l.text, ""]), `${cta}: ${link}`, "", "Niko, Zyvo", "", footer.text].join("\n"),
    }),
  });
  if (step === 1) {
    return mail(`Episode 2 of ${title} is waiting`, [
      { text: "Hi," },
      { text: `Your free Scary Stories episode, ${title}, ended on a cliffhanger. Episode 2 picks up right where it stopped: the same characters, the same villain.` },
      { text: "Unlock it with a Zyvo plan and make every episode of your story." },
      { text: `Your free episode stays in your account for ${FOLLOWUP.keepH / 24} days.` },
    ], "Make episode 2");
  }
  if (step === 2) {
    return mail(`${FOLLOWUP.percentOff}% off to finish ${title}`, [
      { text: "Hi," },
      { text: `Episode 2 of ${title} is still waiting for you.` },
      { text: codeLine, bold: true },
      { text: `Your free episode is removed ${left} unless you pick a plan.` },
    ], "Finish my story");
  }
  return mail(`Last chance: ${title} is removed ${left}`, [
    { text: "Hi," },
    { text: `Your free episode of ${title} and its episode 2 will be removed ${left}. After that, episode 2 can't be made any more.` },
    { text: "Pick a plan before then to keep it and finish the story." },
    ...(codeLine ? [{ text: codeLine, bold: true }] : []),
  ], "Keep my story");
}

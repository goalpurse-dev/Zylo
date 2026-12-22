// _shared/campaigns.js — the scheduled campaigns: what each one says, and when a
// running one must stop. Plain JS, no imports from Deno: the campaign-sender
// function, scripts/warmupCampaign.mjs and the tests read this one file.
// WHO gets a campaign and WHEN is in the database (email_campaigns,
// email_campaign_queue); every send still passes the email gate.
import { APP_URL, NIKO_ROOT_SENDER, REPLY_TO, SENDERS } from "./emailRules.js";
import { sampleCheckoutEmails } from "./checkoutReminders.js";
import { OFFER_EMAIL_LINE, offerLive } from "./offer.js";
import { LAUNCH_DEAL_EMAIL_LINE, launchDealLive } from "./launchDeal.js";

export const CAMPAIGN_WHY = "You're getting this because product updates are turned on for your Zyvo account.";
// The Cutaway Explainer page (src/data/cutawayExplainer.js: CUTAWAY_PATH).
// A one-time campaign's link with its own name on it (owner, 2026-12-22): the site records the click (OnboardingGate, once
// the person is signed in) and /admin/campaigns shows clicked, paid and came back. Resend's click tracking stays off.
export function trackedLink(url, campaign) {
  const u = new URL(url);
  u.searchParams.set("from", "email");
  u.searchParams.set("r", campaign);
  return u.toString();
}
export const CUTAWAY_URL = `${APP_URL}/workspace/cutaway-explainer`;
// The Blocky Stories template page (src/data/blockyStories.js: BLOCKY_STORIES_PATH).
export const BLOCKY_URL = `${APP_URL}/workspace/blocky-stories`;
// The In This Town page (src/data/blockyWorlds.js: BLOCKY_WORLDS_PATH; open to everyone, signed-out visitors may browse).
export const TOWN_URL = `${APP_URL}/workspace/in-this-town`;
// The free In This Town: the MCP template page with the free Roblox Studio kit (src/data/studioKit.js:
// mcpTemplatePath("in-this-town"); open to every signed-in account since 2026-11-21, no plan or credits needed).
export const TOWN_FREE_URL = `${APP_URL}/workspace/mcp/templates/in-this-town`;
// The Scary Stories page: the Short Form studio with the Scary Stories template (style id the-witness; main
// src/components/scary/ScaryHomeSection.jsx TEMPLATE_PATH). Open to every account since 2026-12-02 (SCARY_STORIES_ACCESS=all).
export const SCARY_URL = `${APP_URL}/create/short-form?template=the-witness`;
// The Nightmare Wheel template page (main src/lib/nightmareWheelAccess.js NIGHTMARE_WHEEL_PATH); open to signed-out
// visitors since 2026-12-07 (Start asks for the sign-in).
export const NW_URL = `${APP_URL}/create/nightmare-wheel`;
// The launch spin link (owner, 2026-12-10; main src/lib/wheel.js hasSpinLink): signed in = their gift spin opens straight
// away; signed out = the login page first, then back to the same link. The UTM tags stay in the address (firstTouch).
export const SPIN_URL = `${APP_URL}/?spin=1&utm_source=email&utm_medium=email&utm_campaign=launch_dec_spin`;
// The Christmas email's one link (owner, 2026-12-16): the pricing page, where the deal shows; shown as tryzyvo.com/pricing.
export const XMAS_URL = `${APP_URL}/pricing?utm_source=email&utm_medium=email&utm_campaign=xmas_dec`; // the owner's tag (2026-12-11), matches the launch tracking
// The one picture: a Reddit Story demo (5 s, 240 px, 815 KB), cut from the clipping-showcase preview reddit-classic-city;
// in public-assets because clipping-showcase takes only mp4/webp.
export const SPIN_GIF = "https://ilpiwoxubnevmxxikyvx.supabase.co/storage/v1/object/public/public-assets/email/spin-dec-reddit.gif";

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// A plain personal email: paragraphs, a signature with the one link, the footer. No images, no layout.
function plainEmail(paragraphs, signature) {
  return (footer) => ({
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#222222;max-width:560px;">
${paragraphs.map((p) => `<p style="margin:0 0 16px 0;">${esc(p)}</p>`).join("\n")}
<p style="margin:0;">${esc(signature)}<br><a href="${APP_URL}" style="color:#1a56db;">tryzyvo.com</a></p>
${footer.html}
</div>`,
    text: `${paragraphs.join("\n\n")}\n\n${signature}\ntryzyvo.com\n\n--\n${footer.text}`,
  });
}

// A plain email whose one link sits inside a paragraph: the paragraph that contains "tryzyvo.com"
// gets it as a link to `opts.link` (decided when the email is sent). No other link but the footer's unsubscribe.
// offerBefore: the paragraph that the +50 bonus offer line goes in front of, only while the offer is
// live at `opts.at` (default: now, the moment the email is rendered = sent; _shared/offer.js).
// opts.offer === false leaves the line out even while the offer is live (a test copy without it).
// fullLinkText: the link shows the whole address (tryzyvo.com/workspace/…), as the plain text does, not just "tryzyvo.com".
function plainEmailInlineLink(allParagraphs, signature, { offerBefore, fullLinkText = false, linkText } = {}) {
  return (footer, opts = {}) => {
    const href = opts.link ?? APP_URL;
    const paragraphs = offerBefore && opts.offer !== false && offerLive(opts.at ?? Date.now())
      ? allParagraphs.flatMap((p) => (p === offerBefore ? [OFFER_EMAIL_LINE, p] : [p]))
      : allParagraphs;
    const shown = linkText ?? (fullLinkText ? href.replace(/^https:\/\/www\./, "").replace(/[?]from=email&r=.*$/, "") : "tryzyvo.com");
    const para = (p) => {
      const at = p.indexOf("tryzyvo.com");
      const body = at < 0 ? esc(p) : `${esc(p.slice(0, at))}<a href="${esc(href)}" style="color:#1a56db;">${esc(shown)}</a>${esc(p.slice(at + "tryzyvo.com".length))}`;
      // a paragraph with line breaks (a short list, 2026-11-30) keeps them in the HTML too
      return `<p style="margin:0 0 16px 0;">${body.replace(/\n/g, "<br>")}</p>`;
    };
    return {
      html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#222222;max-width:560px;">
${paragraphs.map(para).join("\n")}
<p style="margin:0;">${esc(signature).replace(/\n/g, "<br>")}</p>
${footer.html}
</div>`,
      text: `${paragraphs.map((p) => p.replace("tryzyvo.com", href.replace(/^https:\/\/www\./, ""))).join("\n\n")}\n\n${signature}\n\n--\n${footer.text}`,
    };
  };
}

// A plain personal email with NO link at all (owner, 2026-10-29): paragraphs, the signature, the footer.
// The footer keeps its unsubscribe link: that one is required.
function plainEmailNoLink(paragraphs, signature) {
  return (footer) => ({
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#222222;max-width:560px;">
${paragraphs.map((p) => `<p style="margin:0 0 16px 0;">${esc(p)}</p>`).join("\n")}
<p style="margin:0;">${esc(signature)}</p>
${footer.html}
</div>`,
    text: `${paragraphs.join("\n\n")}\n\n${signature}\n\n--\n${footer.text}`,
  });
}

// The warm-up email, days 1–3 (owner's text). Only the line about when they signed up differs between the days.
const warmup = (signedUpLine, extra = {}) => ({
  from: SENDERS.niko,
  replyTo: REPLY_TO.niko,
  subject: "quick question",
  why: CAMPAIGN_WHY,
  plain: true,
  render: plainEmail([
    "Hey,",
    `I'm Niko, I built Zyvo. ${signedUpLine} and I wanted to say thanks.`,
    "Quick question: what are you hoping to make with Zyvo?",
    "Just hit reply, I read every answer.",
  ], "Niko"),
  ...extra,
});

// The warm-up email from day 4 on (owner's text, second version, 2026-10-26). Its one link always
// goes to tryzyvo.com (owner: "Link always to tryzyvo.com for these days, not the Cutaway page").
const facelessEmail = {
  from: SENDERS.niko,
  replyTo: REPLY_TO.niko,
  subject: "you can make this without showing your face",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  render: plainEmailInlineLink([
    "Hey,",
    "It's Niko from Zyvo. Thanks for signing up. Here's what you can make with it.",
    "Pick a template and Zyvo makes the whole faceless video for you. Ready to post on TikTok, Shorts or Reels. No camera, no editing.",
    "There are different styles, like 3D, so you can find one that fits your page.",
    "Try it here: tryzyvo.com",
    "If you make something, reply and send it to me. I want to see it.",
  ], "Niko", { offerBefore: "Try it here: tryzyvo.com" }), // owner, 2026-10-26: the offer line, only while it is live
};

// "Still want to hear from me?" for people who signed up more than 6 months ago (built 2026-10-26,
// NOT queued: the owner decides when). Gentle version: nothing to do to stay, one click to leave.
const stillWantToHear = {
  from: SENDERS.niko,
  replyTo: REPLY_TO.niko,
  subject: "still want to hear from me?",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  render: plainEmail([
    "Hey,",
    "It's Niko from Zyvo. You signed up a while back, and I don't want to fill your inbox with emails you don't read.",
    "So, quick check: do you still want the occasional update from me? New templates, new ways to make videos without showing your face.",
    "If yes, you don't need to do anything. If not, the unsubscribe link is right below: one click and you won't hear from me again.",
    "Either way, thanks for trying Zyvo.",
  ], "Niko"),
};

// The Gmail reputation week (owner, 2026-10-29, after Day 4 landed in spam): plain, no images,
// no link, no offer; only to the engaged group (public.engaged_group), best first.
const didYouTry = {
  from: SENDERS.niko,
  replyTo: REPLY_TO.niko,
  subject: "did you get to try it?",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  render: plainEmailNoLink([
    "Hey,",
    "It's Niko from Zyvo. Quick check-in.",
    "Did you get to make a video with Zyvo yet? What kind of page are you making videos for?",
    "Just hit reply, I read every answer.",
  ], "Niko"),
};

// The same check-in from the main domain (owner, 2026-11-04: both seed inboxes got it in Gmail's
// Primary from niko@tryzyvo.com). A one-off test of 20 real people; everything else stays on mail.
// Open tracking: the owner switched it on for tryzyvo.com before the send (2026-11-04).
export const ROOT_NIKO = NIKO_ROOT_SENDER;
const didYouTryRoot = { ...didYouTry, from: ROOT_NIKO };

// The Blocky niche email (owner's text, 2026-11-06): plain, no images, one link (the Blocky Stories
// page, shown in full), from the main domain.
const blockyNiche = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "this niche is blowing up right now",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "blocky",
  render: plainEmailInlineLink([
    "Hey,",
    "It's Niko from Zyvo.",
    "Roblox-style blocky videos are one of the biggest niches on TikTok right now. Some get hundreds of thousands of likes.",
    "You can make them with Zyvo now. Pick an idea and it makes the whole video for you.",
    "Try it here: tryzyvo.com",
    "If you make one, reply and send it to me. I want to see it.",
  ], "Niko", { fullLinkText: true }),
};

// "In This Town" early access (owner's text, 2026-11-15): plain, no images, NO link but the unsubscribe;
// replies ("me") go to Niko. TOWN_DAY is the owner's launch day for "It's coming ___."
export const TOWN_DAY = "next week"; // owner, 2026-11-15
const townEarly = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "i've been working on this for weeks",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  render: plainEmailNoLink([
    "Hey,",
    "It's Niko from Zyvo.",
    "I've been working on the biggest thing we've ever made, and I wanted you to hear about it first.",
    "It makes \"In This Town\" Roblox shorts, the ones blowing up on TikTok and YouTube right now. Instead of using AI video generators, it animates the whole story, so every scene looks clean and consistent from start to finish.",
    `It's coming ${TOWN_DAY}.`,
    "Want early access? Just reply \"me\" and I'll let you in before everyone else.",
  ], "Niko"),
};

// "In This Town" launch (owner's text, 2026-11-17): plain, one link (the In This Town page, shown in full) plus the
// unsubscribe. No shard gift exists, so no gift line; the page is Starter and up, so the owner chose an honest line
// ("It's on the Starter plan and up. See it here:") in place of "Make your first one here:".
const townLaunch = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "in this town is live",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "town",
  render: plainEmailInlineLink([
    "Hey,",
    "It's Niko from Zyvo.",
    "It's here. You can now make \"In This Town\" Roblox shorts on Zyvo.",
    "This one's different. Instead of just using AI video generators, it actually animates the whole story, so every scene stays clean and consistent from start to finish. It's the best thing we've ever made.",
    "It's on the Starter plan and up. See it here: tryzyvo.com",
    "Send me what you make, I want to see it.",
  ], "Niko", { fullLinkText: true }),
};

// "In This Town" launch, second round (owner, 2026-11-19): the same subject to people who didn't get the first one,
// "Make your first one here" linking to In This Town, and the launch deal line while the deal runs (_shared/launchDeal.js:
// Starter 20% off the first month until Sunday 23:59 Finnish). Outside the deal window the line is left out by itself.
const townLaunch2Lines = (deal) => [
  "Hey,",
  "It's Niko from Zyvo.",
  "It's here. You can now make \"In This Town\" Roblox shorts on Zyvo.",
  "This one's different. Instead of just using AI video generators, it actually animates the whole story, so every scene stays clean and consistent from start to finish. It's the best thing we've ever made.",
  ...(deal ? [LAUNCH_DEAL_EMAIL_LINE] : []),
  "Make your first one here: tryzyvo.com",
  "Send me what you make, I want to see it.",
];
const townLaunch2 = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "in this town is live",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "town",
  render: (footer, opts = {}) => plainEmailInlineLink(townLaunch2Lines(TOWN_LAUNCH2_DEAL && launchDealLive(opts.at ?? Date.now())), "Niko", { fullLinkText: true })(footer, opts),
};
// The owner's 14:00 rule: if the deal isn't built and tested by then, the email goes without the deal line (set false).
export const TOWN_LAUNCH2_DEAL = true;

// "You can try it free now" (owner, 2026-11-21): the free In This Town (the free kit's template page), the deal line
// while the launch deal runs (left out by itself after Sunday 23:59 Finnish). One link plus the unsubscribe.
const townFree1Lines = (deal) => [
  "Hey,",
  "It's Niko from Zyvo.",
  "Some of you told me you wanted to try In This Town before paying. So now you can.",
  "There's a free version of In This Town. Make your first Roblox short without paying anything.",
  "Try it here: tryzyvo.com",
  "(or in Zyvo: MCP → Templates → In This Town)",
  ...(deal ? ["And if you want the full version, Starter is still 20% off until Sunday."] : []),
  "Send me what you make, I want to see it.",
];
const townFree1 = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "you can try it free now",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "town_free",
  // Owner, 2026-11-21 17:25 ("move it to today at 17.30"): Runware was paused (balance under $3) and moved this email
  // to Sunday; the free kit uses neither Runware nor the voice provider, so this one email skips that start check.
  skipProviderCheck: true,
  render: (footer, opts = {}) => plainEmailInlineLink(townFree1Lines(launchDealLive(opts.at ?? Date.now())), "Niko", { fullLinkText: true })(footer, opts),
};

// "Your In This Town video is waiting" (owner, 2026-11-23): the free In This Town again (the free kit's template page),
// one link plus the unsubscribe. The owner's text; the menu path says MCP → Templates (the live menu has no top-level
// Templates: In This Town under Short Form is the paid one).
const townFree2 = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "your in this town video is waiting",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "town_free",
  render: plainEmailInlineLink([
    "Hey,",
    "It's Niko from Zyvo.",
    "In This Town is the best thing we've ever made, and people are already making their first Roblox shorts with it.",
    "You can make yours for free. Open Zyvo, go to MCP, then Templates, then In This Town.",
    "Make yours here: tryzyvo.com",
    "Send me what you make, I want to see it.",
  ], "Niko", { fullLinkText: true }),
};

// "This one is going viral" (owner, 2026-12-07): Nightmare Wheel, Mon 7 Dec. One link (the Nightmare Wheel page) plus
// the unsubscribe, shown in full. The free line is the owner's; if the free short does not work by 11:30 it becomes
// "Make your first one in a few minutes." (owner's fallback: put NW1_FALLBACK_LINE in nw1 and redeploy).
const nw1Lines = (freeLine) => [
  "Hey,",
  "It's Niko from Zyvo.",
  "We just dropped a new horror template called Nightmare Wheel, and the videos are blowing up right now.",
  freeLine,
  "Make yours here: tryzyvo.com",
  "Send me what you make, I want to see it.",
];
export const NW1_FREE_LINE = "Your first horror short is completely free. Just open the link, sign in, and make one.";
export const NW1_FALLBACK_LINE = "Make your first one in a few minutes.";
const nw1 = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "this one is going viral",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "nw",
  render: plainEmailInlineLink(nw1Lines(NW1_FREE_LINE), "Niko", { fullLinkText: true }),
};

// "We just made something scary" (owner, 2026-12-02): Scary Stories, Thu 3 Dec. One link (the Scary Stories page)
// plus the unsubscribe; shown in full like town_update1.
const scary1 = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "we just made something scary",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "scary",
  render: plainEmailInlineLink([
    "Hey,",
    "It's Niko from Zyvo.",
    "Horror story shorts are pulling millions of views right now, so we built a template for them.",
    "It's called Scary Stories. Give it an idea and it makes a full horror story in episodes, up to 5 parts, so people keep coming back for the next one.",
    "Make your first one here: tryzyvo.com",
    "Send me what you make, I want to see it.",
  ], "Niko", { fullLinkText: true }),
};

// "In this town got a big update" (owner, 2026-11-29): the new engine, the scenes before the video, 60-120 s.
// One link (the In This Town page; since the 2026-11-29 release it opens the new In This Town in Maestro) plus the
// unsubscribe. The free-10-seconds line is in: existing free accounts get the free first 10 seconds
// (BLOCKY_WORLDS_PREVIEW=all, checked 2026-11-29 22:00 Finnish).
const townUpdate1 = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "in this town got a big update",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "town",
  render: plainEmailInlineLink([
    "Hey,",
    "It's Niko from Zyvo.",
    "A lot of you tried In This Town and told me what wasn't working. So I rebuilt it.",
    "What's new:\n- A new engine, so every scene looks much better\n- You see the scenes before your video is made, and can tell it what to change\n- Videos are now 60 to 120 seconds",
    "You can try the first 10 seconds free.",
    "Try it here: tryzyvo.com",
    "Send me what you make, I want to see it.",
  ], "Niko", { fullLinkText: true }),
};

// "We added a spin to your account" (owner, 2026-12-10): the launch email, Fri 11 Dec 13:00–18:00 Finnish. The one
// designed email: dark like the site, Zyvo green buttons, one GIF on top, all three links (picture + 2 buttons) go to
// SPIN_URL, plus the footer's unsubscribe and tryzyvo.com. The grand-prize half of the first line is there only while
// the In This Town prize can really be won (opts.townPrize = WHEEL_TOWN_PRIZE on, decided when each email is sent).
// The gift spins (source email-launch-dec) were granted 2026-12-10 20:34 UTC and expire Thu 17 Dec 22:34 Finnish, so
// the email names the day instead of "in 7 days".
export const SPIN1_PREVIEW = "Every spin wins a free video. Yours is waiting.";
export const SPIN1_GRAND = " and there's a rare grand prize: a full In This Town video";
export const SPIN1_EXPIRES = "Your spin expires next Thursday, so go spin it now 👇";
const spin1Render = (footer, opts = {}) => {
  const href = opts.link ?? SPIN_URL;
  const grand = opts.townPrize === true;
  const first = `Every spin wins a free video${grand ? SPIN1_GRAND : ""}.`;
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;";
  const p = (t, extra = "") => `<p style="margin:0 0 16px 0;${font}font-size:16px;line-height:1.6;color:#E8EAF0;${extra}">${t}</p>`;
  const button = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:8px auto 28px auto;"><tr><td align="center" bgcolor="#BEF25E" style="border-radius:999px;background:#BEF25E;">
<a href="${esc(href)}" style="display:inline-block;padding:14px 34px;${font}font-size:17px;font-weight:700;color:#0A0A0A;text-decoration:none;border-radius:999px;">Spin the wheel</a></td></tr></table>`;
  const item = (name, rest) => p(`<strong style="color:#FFFFFF;">${esc(name)}</strong> ${esc(rest)}`);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"></head>
<body style="margin:0;padding:0;background:#0A0A0A;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(SPIN1_PREVIEW)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0A0A0A" style="background:#0A0A0A;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;"><tr><td bgcolor="#12141A" style="background:#12141A;border:1px solid #1F2230;border-radius:18px;padding:28px 26px 8px 26px;">
<div style="text-align:center;margin:0 0 24px 0;"><a href="${esc(href)}"><img src="${SPIN_GIF}" width="240" height="427" alt="A Reddit Story video made with Zyvo" style="display:inline-block;width:240px;max-width:100%;height:auto;border:0;border-radius:14px;"></a></div>
${p("Hey,")}
${p("We just added a free spin to your Zyvo account. 🎡")}
${p(esc(first))}
${button}
${p("What's new on Zyvo:", "font-weight:700;color:#FFFFFF;")}
${item("Reddit Story videos:", "the kind pulling millions of views. Full-screen parkour, the post card at the start, big pop captions and an AI voice. Paste a story, or let Zyvo write one for you. 30 s to 5 min.")}
${item("Document Story videos:", "turn any text or PDF into a narrated video over satisfying gameplay.")}
${item("Level up:", "every video you make fills your level bar, and every new level gives you another spin.")}
${p(esc(SPIN1_EXPIRES))}
${button}
${p("– Niko, Zyvo")}
</td></tr></table>
${footer.html}
</td></tr></table>
</body></html>`;
  const text = [
    "Hey,",
    "We just added a free spin to your Zyvo account. 🎡",
    first,
    `Spin the wheel: ${href}`,
    "What's new on Zyvo:",
    "Reddit Story videos: the kind pulling millions of views. Full-screen parkour, the post card at the start, big pop captions and an AI voice. Paste a story, or let Zyvo write one for you. 30 s to 5 min.",
    "Document Story videos: turn any text or PDF into a narrated video over satisfying gameplay.",
    "Level up: every video you make fills your level bar, and every new level gives you another spin.",
    SPIN1_EXPIRES,
    `Spin the wheel: ${href}`,
    "– Niko, Zyvo",
  ].join("\n\n") + `\n\n--\n${footer.text}`;
  return { html, text };
};
// Sender: tryzyvo.com (the address every campaign since 15 Nov went from, 0 complaints), NOT notify.tryzyvo.com: notify
// carries the welcome, sign-up and "your clips are ready" emails and is kept free of campaigns (emailRules.js, 2026-11-03).
// (owner 2026-12-11) EXACTLY the From of nw1 and scary1 as Resend logged them: "Niko <niko@tryzyvo.com>", reply-to niko@tryzyvo.com.
export const SPIN1_FROM = ROOT_NIKO;
const spin1 = {
  from: SPIN1_FROM,
  replyTo: REPLY_TO.niko,
  subject: "We added a spin to your account",
  why: CAMPAIGN_WHY,
  plain: false,
  opensTracked: true,
  linkTo: "spin",
  render: spin1Render,
  // (owner 2026-12-11 21:3x: "send tomorrow 12-16 without ANY CHECKS") no Runware / voice check before the start (Runware
  // has been paused since 8 Dec and moved the Friday send a day), and up to 2 emails per tick so more fit in 4 hours.
  skipProviderCheck: true,
  perTick: 2,
};

// "a little christmas gift from me" (owner, 2026-12-16): Thu 17 Dec 12:00–17:00 Finnish, plain, no images, one link
// (/pricing, where the Christmas deal shows) plus the unsubscribe. The owner's text word for word. Only people without an
// active paid plan (the pick in the migration). No Runware/voice start check: the link needs neither.
export const XMAS1_LINES = [
  "Hey,",
  "It's Niko from Zyvo.",
  "A lot happened on Zyvo this month:\n- Nightmare Wheel, the horror shorts that are going viral\n- Scary Stories, horror stories in episodes\n- Clipping: Reddit Story and Document Story videos",
  "For Christmas, you get 20% off your first month on any plan, until 24 December.",
  "Pick yours here: tryzyvo.com",
];
export const XMAS1_SIGNATURE = "Merry Christmas,\nNiko";
const xmas1 = {
  from: ROOT_NIKO,
  replyTo: REPLY_TO.niko,
  subject: "a little christmas gift from me",
  why: CAMPAIGN_WHY,
  plain: true,
  opensTracked: true,
  linkTo: "xmas",
  render: plainEmailInlineLink(XMAS1_LINES, XMAS1_SIGNATURE, { linkText: "tryzyvo.com/pricing" }),
  skipProviderCheck: true,
  perTick: 2,
};

// The one-time win-back of 25 Dec 2026 (owner, 2026-12-22): 15% off the plan each person last opened checkout for. The
// text is per person (campaign-sender's winbackPerson, _shared/checkoutReminders.js); what stands here is the sample a
// test copy shows. onlyBetween: outside it the campaign is stopped, so it can never go on another day or next year.
const winbackSample = sampleCheckoutEmails().find((e) => e.version === "winback").mail;
const checkout_winback1 = {
  from: winbackSample.from,
  replyTo: REPLY_TO.niko,
  subject: winbackSample.subject,
  why: winbackSample.why,
  render: (footer) => winbackSample.render(footer),
  personal: "checkout_winback",
  onlyBetween: ["2026-12-25T16:00:00Z", "2026-12-25T20:05:00Z"],
  skipProviderCheck: true, // the button goes to checkout: it needs neither Runware nor the voice provider
};

export const CAMPAIGNS = {
  // Day 1 (2026-10-11): the 200 newest people who are ON. Sent before open tracking was switched on.
  warmup_day1: warmup("You signed up recently"),
  // Days 2 and 3 (owner, 2026-10-12): the next 300, then the next 500, older sign-ups. Day 3 runs
  // only if day 2 went well (email_campaigns.depends_on, previousCampaignProblem below).
  // opensTracked: open tracking is on for mail.tryzyvo.com since 2026-10-12 (the owner's choice).
  warmup_day2: warmup("You signed up for Zyvo a while ago", { opensTracked: true }),
  warmup_day3: warmup("You signed up for Zyvo a while ago", { opensTracked: true }),
  // Days 4–7 (owner, 2026-10-26): the new email. Day 4: the 1,000 who got "quick question";
  // days 5–7: people from the last 6 months who had no warm-up email yet (1,250, 1,500, the rest).
  warmup_day4: facelessEmail,
  warmup_day5: facelessEmail,
  warmup_day6: facelessEmail,
  warmup_day7: facelessEmail,
  // "Still want to hear from me?" (owner, 2026-10-26: the gentle version), for the people who are
  // ON and signed up before 2026-04-26, split over two days after day 7.
  still_want_updates: stillWantToHear,
  still_want_updates_1: stillWantToHear,
  still_want_updates_2: stillWantToHear,
  // The reputation week, Thu 29 Oct – Wed 4 Nov: 50, 100, 150, 200, 300, 400, 500, 16:00–21:00
  // Finnish time. A seed copy goes to the owner's test inbox at 15:00; a day sends only after the
  // owner's "go" (status waiting → approved), and only if the day before went well (depends_on).
  checkin_day1: didYouTry,
  checkin_day2: didYouTry,
  checkin_day3: didYouTry,
  checkin_day4: didYouTry,
  checkin_day5: didYouTry,
  checkin_day6: didYouTry,
  checkin_day7: didYouTry,
  // Wed 4 Nov 11:00–13:00 Finnish: 20 people, ON, logged in during the 48 hours before, no check-in yet, mostly Gmail.
  checkin_root1: didYouTryRoot,
  // Thu 5 Nov 40, Fri 6 Nov 80 (owner, 2026-11-04), same people rule, picked at 10:50 that morning
  // (fill_checkin_root). Each starts only if the day before had 0 complaints, bounces under 2%
  // (depends_on) and at least 2 real opens (minRealOpensBefore).
  checkin_root2: { ...didYouTryRoot, minRealOpensBefore: 2 },
  checkin_root3: { ...didYouTryRoot, minRealOpensBefore: 2 },
  // Mon 9 Nov 150, Tue 10 Nov 250, Wed 11 Nov 400 (owner, 2026-11-06), picked at 10:50 that morning
  // (fill_blocky_niche). Days 2 and 3 start only if the day before had 0 complaints, not 2+ bounces over 2%
  // (depends_on) and real opens of at least 8% of what it sent (minRealOpenRateBefore).
  blocky_niche1: blockyNiche,
  blocky_niche2: { ...blockyNiche, minRealOpenRateBefore: 0.08 },
  blocky_niche3: { ...blockyNiche, minRealOpenRateBefore: 0.08 },
  // Owner, 2026-11-08: Mon 9 Nov 250 (blocky_niche4), Tue 10 Nov 400 (blocky_niche5) only if Monday had 0 complaints,
  // fewer than 2 real bounces and real opens of at least 5% by 11:00 Tuesday.
  blocky_niche4: blockyNiche,
  blocky_niche5: { ...blockyNiche, minRealOpenRateBefore: 0.05, maxRealBouncesBefore: 2 },
  // Owner, 2026-11-15: Sun 15 Nov 18:00–21:00 Finnish, group 1 (real opens / came back since 4 Nov) then group 2.
  town_early1: townEarly,
  // Owner, 2026-11-17: Tue 17 Nov 18:00–21:00 Finnish, 1,000: "me" replies, Sunday's real openers, real opens /
  // came back since 4 Nov, then active 30 days with no marketing email yet.
  town_launch1: townLaunch,
  town_launch2: townLaunch2,
  // Owner, 2026-11-21: Sat 21 Nov 16:00–21:00 Finnish, up to 3,000: real openers of the In This Town emails, came
  // back since 4 Nov, real openers since 4 Nov, then never had a marketing email.
  town_free1: townFree1,
  // Owner, 2026-11-23: Mon 23 Nov 13:00–21:00 Finnish, up to 4,000: real openers of any In This Town email (incl.
  // town_free1), came back since 4 Nov, real openers since 4 Nov, then never had a marketing email.
  town_free2: townFree2,
  // Owner, 2026-11-29: Mon 30 Nov 13:00–20:00 Finnish, 5,000: In This Town openers, came back, openers since 4 Nov,
  // never had marketing, then (only after groups 1–4 reach 5% real Gmail opens) the "2 emails, no open" people.
  town_update1: townUpdate1,
  scary1,
  nw1,
  // Owner, 2026-12-10: the launch email (the free wheel spin), Fri 11 Dec 13:00–18:00 Finnish.
  spin1,
  // Owner, 2026-12-16: the Christmas email (20% off the first month), Thu 17 Dec 12:00–17:00 Finnish.
  xmas1,
  checkout_winback1,
};

// The 12-hour open check (owner, 2026-10-29): opens of a day under its min_open_rate 12 hours after
// it started → stop. n: campaignNumbers. → the problem in words, or null.
export function openRateProblem(minRate, n) {
  if (minRate == null || !n || n.sent === 0) return null;
  const rate = (n.opened ?? 0) / n.sent;
  return rate < minRate ? `opens ${(rate * 100).toFixed(1)}% (${n.opened ?? 0} of ${n.sent}) 12 hours after the start, under ${Math.round(minRate * 100)}%` : null;
}

// The owner's stop rules for a running campaign (2026-10-10):
//   - any spam complaint                         → stop
//   - bounces over 2% of the emails sent so far  → stop (a single bounce never
//     stops it on its own: 1 of the first 20 is 5%, and it says nothing yet)
// And one of ours: Resend refusing 5 sends means something is broken.
export const MAX_BOUNCE_RATE = 0.02;

// A real open (owner, 2026-11-04): the email's first open came more than a minute after it was
// delivered; an open within seconds is mostly mail software. rows: email_events of one campaign
// { resend_id, type, created_at }. → how many emails had a real open.
export const REAL_OPEN_AFTER_MS = 60_000;
export function realOpenCount(rows = []) {
  const first = (type) => {
    const m = new Map();
    for (const r of rows) {
      if (r.type !== type) continue;
      const t = Date.parse(r.created_at);
      if (!m.has(r.resend_id) || t < m.get(r.resend_id)) m.set(r.resend_id, t);
    }
    return m;
  };
  const delivered = first("email.delivered");
  let n = 0;
  for (const [id, opened] of first("email.opened")) if (delivered.has(id) && opened - delivered.get(id) > REAL_OPEN_AFTER_MS) n++;
  return n;
}

// The real-opens rules for starting a day (def: its CAMPAIGNS entry): at least minRealOpensBefore real opens,
// and real opens of at least minRealOpenRateBefore of the emails the day before sent. → the problem, or null.
export function realOpensProblem(prevId, real, sent, def = {}) {
  if (def.minRealOpensBefore && real < def.minRealOpensBefore) return `${prevId} had ${real} real opens, under ${def.minRealOpensBefore}`;
  if (def.minRealOpenRateBefore) {
    const rate = sent > 0 ? real / sent : 0;
    if (rate < def.minRealOpenRateBefore) return `${prevId} had real opens of ${(rate * 100).toFixed(1)}% (${real} of ${sent}), under ${Math.round(def.minRealOpenRateBefore * 100)}%`;
  }
  return null;
}
// Only real bounces count (owner, 2026-11-08): a "mailbox full" bounce is the reader's full inbox, not a bad address
// or a block, so it never stops a day (the address is switched off instead). realBounced = bounced − mailbox full.
export const realBounces = (n) => n.realBounced ?? n.bounced ?? 0;
export function campaignStopReason(n) {
  const { sent = 0, complained = 0, failed = 0 } = n;
  const bounced = realBounces(n);
  if (complained > 0) return `a spam complaint (${complained})`;
  if (bounced >= 2 && bounced > sent * MAX_BOUNCE_RATE) return `bounces over 2%: ${bounced} of ${sent} sent`;
  if (failed >= 5) return `Resend refused ${failed} sends`;
  return null;
}

// A campaign with depends_on may only run if the one before it went well (owner, 2026-10-12):
// it finished, with 0 spam complaints, and not 2 or more bounces that are also over 2% of what it sent
// (owner, 2026-11-05: one bounce alone never stops the next day, the same as the stop rule above). → the problem, or null.
// prev: the earlier campaign's row (or null), n: its campaignNumbers.
// def.maxRealBouncesBefore (owner, 2026-11-09 for blocky_niche5): that many real bounces the day before stop the next
// day whatever their share ("fewer than 2 real bounces").
export function previousCampaignProblem(prev, n, def = {}) {
  if (!prev) return "the campaign before it does not exist";
  if (prev.status === "stopped") return `${prev.id} was stopped (${prev.stop_reason ?? "no reason recorded"})`;
  if (prev.status !== "done") return `${prev.id} has not finished (it is "${prev.status}")`;
  if (!n || n.sent === 0) return `${prev.id} sent nothing`;
  if (n.complained > 0) return `${prev.id} had a spam complaint (${n.complained})`;
  const bounced = realBounces(n);
  if (def.maxRealBouncesBefore && bounced >= def.maxRealBouncesBefore) return `${prev.id} had ${bounced} real bounces (the limit is under ${def.maxRealBouncesBefore})`;
  if (bounced >= 2 && bounced > n.sent * MAX_BOUNCE_RATE) return `${prev.id} had bounces over 2%: ${bounced} of ${n.sent}`;
  return null;
}

// The owner's rule of 2026-10-26: a day does not START if the owner alerts showed Runware or the
// voice provider failing in the last 3 hours. Then that day and every later day move one day
// forward (postpone_campaigns) and the owner is emailed; nothing is cancelled. The alerts are emails; what they are sent from is in
// the database, and that is what this reads (the same conditions that send those alert emails):
//   runware: the provider_balance_guard row for "runware" — paused now (out of balance, low
//            balance or "failing every scene"), or an alert sent in the window
//   voice:   system_logs of generate-long-form-narration-audio — a voiceover failed for good, the
//            provider refused our account (401/402/403, quota, payment, key), or a voiceover
//            paused 3 times or more ("keeps failing")
// Only REAL USERS ON LIVE TEMPLATES count (owner, 2026-10-26): failures from the owner's own
// accounts (the emails in ADMIN_EMAILS and CUTAWAY_TEST_USERS) and from the Cutaway template
// (not live; the owner tests it) never block a day. ownerProjectIds: Long Form projects of
// those accounts. sceneLogs: render-long-form-scene failures in the window (they are what puts
// Runware in "outage"); a Runware outage counts only when a real user's scene failed. A low or
// empty balance counts whoever noticed it: it stops everyone.
// → the problem in words, or null.
const VOICE_ACCOUNT = /\b40[123]\b|quota_exceeded|insufficient|payment|invalid_api_key|unusual_activity|missing_permissions/i;
const fromRealUser = (owners) => (l) => {
  const project = l.details?.projectId ?? null;
  const source = String(l.source ?? "") + " " + String(l.details?.tool ?? l.details?.template ?? "");
  return !/cutaway/i.test(source) && !(project && owners.has(String(project)));
};
export function providerProblem({ runware, voiceLogs = [], sceneLogs = [], ownerProjectIds = [], sinceIso }) {
  const owners = new Set([...ownerProjectIds].map(String));
  const real = fromRealUser(owners);
  const out = [];
  if (runware && (runware.paused === true || (runware.alerted_at && runware.alerted_at >= sinceIso))) {
    const sceneOutage = /^outage/i.test(String(runware.last_error ?? ""));
    const realSceneFailures = sceneLogs.filter(real).length;
    if (!sceneOutage || realSceneFailures > 0) {
      out.push(`Runware is ${runware.paused ? "paused" : "alerting"} (${String(runware.last_error ?? "no detail").slice(0, 100)}${sceneOutage ? `; ${realSceneFailures} failed scenes of real users` : ""})`);
    }
  }
  const voice = voiceLogs.filter(real);
  const failed = voice.filter((l) => l.event === "narration_failed").length;
  const refused = voice.filter((l) => l.event === "narration_paused" && VOICE_ACCOUNT.test(String(l.details?.error ?? ""))).length;
  const stuck = voice.filter((l) => l.event === "narration_paused" && Number(l.details?.tries ?? 0) >= 3).length;
  if (failed || refused || stuck) out.push(`the voice provider is failing for real users (${failed} voiceovers failed for good, ${refused} refusals of our account, ${stuck} paused 3+ times)`);
  return out.length ? out.join("; and ") : null;
}

// The owner's own accounts: the emails in ADMIN_EMAILS and CUTAWAY_TEST_USERS (comma-separated).
export const ownerEmailsFrom = (...lists) => [...new Set(lists.flatMap((v) => String(v ?? "").split(/[,\s]+/)).map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))];

// Plans bought within `hours` of a person's campaign email (owner, 2026-10-26).
// recipients: [{ profile_id, sent_at }], grants: credit_grants rows of those people
// ({ user_id, reason, created_at }) from before the first email on. A purchase is a grant made by a
// payment: "plan_upgrade", "topup", or "plan_renewal" when it is that person's FIRST paid plan
// (a renewal of a plan they already had is not caused by an email and is not counted).
const PAID = new Set(["plan_renewal", "plan_upgrade", "topup"]);
export function purchasesAfter(recipients, grants, hours = 48) {
  const sentAt = new Map(recipients.map((r) => [r.profile_id, Date.parse(r.sent_at)]));
  const byUser = new Map();
  for (const g of grants) if (PAID.has(g.reason) && sentAt.has(g.user_id)) (byUser.get(g.user_id) ?? byUser.set(g.user_id, []).get(g.user_id)).push(g);
  const out = { people: 0, firstPlan: 0, upgrade: 0, topup: 0 };
  for (const [user, list] of byUser) {
    const t0 = sentAt.get(user), t1 = t0 + hours * 3600_000;
    const hadPlanBefore = list.some((g) => (g.reason === "plan_renewal" || g.reason === "plan_upgrade") && Date.parse(g.created_at) < t0);
    const kinds = new Set();
    for (const g of list) {
      const t = Date.parse(g.created_at);
      if (t < t0 || t > t1) continue;
      if (g.reason === "plan_upgrade") kinds.add("upgrade");
      else if (g.reason === "topup") kinds.add("topup");
      else if (!hadPlanBefore) kinds.add("firstPlan");
    }
    if (kinds.size) { out.people++; for (const k of kinds) out[k]++; }
  }
  return out;
}

// All rows of a query, 1,000 at a time (PostgREST returns at most 1,000 per call).
async function allRows(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

// Everything the stop rules and the report need, counted fresh. sb: a service-role Supabase client.
// withPurchases: also count plans bought within 48 hours (for the reports, not for every tick).
export async function campaignNumbers(sb, id, startsAt, { withPurchases = false } = {}) {
  // A failed read throws, it never counts as 0: "0 waiting" closed checkin_day1 early with 41 still queued (2026-10-30),
  // and 0 bounces or complaints would blind the stop rules. The caller sends nothing and the next tick reads again.
  const count = async (table, build) => {
    const { count: c, error } = await build(sb.from(table).select("id", { count: "exact", head: true }).eq("campaign", id));
    if (error || c === null || c === undefined) throw new Error(`campaign numbers of ${id}: ${table} could not be counted: ${error?.message ?? "no count"}`);
    return c;
  };
  const q = (status) => count("email_campaign_queue", (x) => x.eq("status", status));
  const ev = (type) => count("email_events", (x) => x.eq("type", type));
  // email_events holds one row per email and type, so "opened" counts emails opened at least once.
  const [sent, queued, sending, skipped, failed, delivered, bounces, suppressed, complained, opened, permanent, mailboxFull] = await Promise.all([
    q("sent"), q("queued"), q("sending"), q("skipped"), q("failed"),
    ev("email.delivered"), ev("email.bounced"), ev("email.suppressed"), ev("email.complained"), ev("email.opened"),
    count("email_events", (x) => x.eq("type", "email.bounced").ilike("detail", "permanent%")),
    count("email_events", (x) => x.eq("type", "email.bounced").ilike("detail", "%mailboxfull%")),
  ]);
  // Unsubscribes of this campaign's recipients since it started (the email-unsubscribe function logs each one; an Undo takes it back).
  const recipients = await allRows(() => sb.from("email_campaign_queue").select("profile_id, sent_at").eq("campaign", id).eq("status", "sent").order("id"));
  const got = new Set(recipients.map((r) => r.profile_id));
  const log = await allRows(() => sb.from("system_logs").select("user_id, event").eq("source", "email-unsubscribe").gte("created_at", startsAt).order("created_at"));
  const out = new Set();
  for (const u of log) {
    if (!got.has(u.user_id)) continue;
    if (u.event === "email_unsubscribed") out.add(u.user_id); else out.delete(u.user_id);
  }
  const n = { sent, queued: queued + sending, skipped, failed, delivered, bounced: bounces + suppressed, bouncedPermanent: permanent + suppressed, realBounced: bounces + suppressed - mailboxFull, mailboxFull, complained, opened, unsubscribed: out.size };
  if (withPurchases && recipients.length) {
    const ids = [...got];
    const grants = [];
    for (let i = 0; i < ids.length; i += 200) {
      grants.push(...await allRows(() => sb.from("credit_grants").select("user_id, reason, created_at").in("user_id", ids.slice(i, i + 200)).in("reason", [...PAID]).order("id")));
    }
    n.purchases = purchasesAfter(recipients, grants, 48);
  }
  return n;
}

// The numbers of a campaign in a few lines (the report email and scripts/warmupCampaign.mjs --report).
export function campaignReportText(id, c, n) {
  const pct = (x) => (n.sent ? ` (${((x / n.sent) * 100).toFixed(1)}%)` : "");
  const p = n.purchases;
  return [
    `Campaign ${id}: ${c.status}${c.stop_reason ? ` — stopped because of ${c.stop_reason}` : ""}`,
    `Planned: ${c.planned}`,
    `Sent: ${n.sent}`,
    `Delivered (accepted by the receiving mail server): ${n.delivered}`,
    `Bounced: ${n.bounced}${pct(n.bounced)}${n.bounced ? ` — permanent ${n.bouncedPermanent}, temporary ${n.bounced - n.bouncedPermanent}${n.mailboxFull ? `, mailbox full ${n.mailboxFull}` : ""}` : ""}`,
    `Spam complaints: ${n.complained}`,
    `Unsubscribes: ${n.unsubscribed}${pct(n.unsubscribed)}`,
    `Not sent: ${n.skipped} skipped by the lock or the window, ${n.failed} failed, ${n.queued} still waiting`,
    CAMPAIGNS[id]?.opensTracked
      ? `Opened: ${n.opened ?? 0}${pct(n.opened ?? 0)} — a rough number: some mail apps open every email by themselves, and readers who block images are not counted`
      : "Opens: not measured (open tracking was off for this one).",
    ...(p ? [`Bought within 48 hours of their email: ${p.people}${pct(p.people)} — first plan ${p.firstPlan}, upgrade ${p.upgrade}, credit top-up ${p.topup} (renewals of a plan they already had are not counted; the 48 hours may still be running)`] : []),
    "Replies: they arrive at niko@tryzyvo.com; they can't be counted from here.",
    "Gmail does not report spam complaints to us: its spam rate shows in Google Postmaster Tools a day or two later.",
  ].join("\n");
}

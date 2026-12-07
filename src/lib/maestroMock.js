// LOCAL DEV ONLY (?mock=1 on localhost): a fake Maestro in the browser (sessionStorage) that walks the real flow: it asks
// the template's questions, makes a plan (through the fake Director, so the plan card opens a real mock draft), changes
// it, and offers Generate now. No Claude call, no account, no credits.
import { styleById, variantOf } from "../../supabase/functions/_shared/director/styles.js";
import { generatePrice, howMade } from "../../supabase/functions/_shared/maestro/brain.js";
import { mockDirector } from "./directorMock.js";

const KEY = "zyvo:maestro-mock";
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{"chats":[],"messages":[]}'); } catch { return { chats: [], messages: [] }; } };
const save = (s) => sessionStorage.setItem(KEY, JSON.stringify(s));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const planCard = (d) => ({ type: "plan", draftId: d.id, styleId: d.style_id, title: d.title, hook: d.hook, seconds: d.scenes.reduce((a, s) => a + s.seconds, 0), format: d.format, variant: d.extras?.variant ?? null, scenes: d.scenes.map((s) => ({ narration: s.narration, seconds: s.seconds })) });

async function answer(s, chat, text, templateId) {
  const lower = text.toLowerCase();
  const style = styleById(templateId ?? chat.style_id ?? "");
  const lastPlan = [...s.messages].reverse().find((m) => m.chat_id === chat.id && m.cards?.some((c) => c.type === "plan"))?.cards.find((c) => c.type === "plan");
  // (clipping v2) the clip finder card: the real Maestro's answer to "find the 5 funniest moments in my stream" (2026-12-07)
  if (!style && /\b(my clips|clip folders)\b/.test(lower)) return { text: "Here are your clip folders.\nCLIP_FIND {\"open\":\"folders\"}" };
  if (!style && /\b(stream|vod|moments)\b/.test(lower)) return { text: "Finding your 5 funniest moments. Add your stream (upload the file, or paste a Twitch VOD, Kick VOD, Google Drive or Dropbox link) on the next screen. YouTube links don't work, so upload the file for those.\nCLIP_FIND {\"prompt\":\"funniest moments\",\"count\":5,\"length\":\"auto\",\"link\":null,\"captionsLang\":\"auto\"}" };
  if (!style && /idea/.test(lower)) return { text: "Here are 3 ideas that tend to do well:\n\n1. **In this town, every time you laugh you grow.** A kid who can't stop laughing at the worst moment.\n2. **How a landfill really works**, from truck to top layer.\n3. **POV: it's 2AM in a mall made of candy.**\n\nWant me to plan one of them?" };
  if (!style) return { text: "Which kind of video? **In This Town** is great for a funny or spooky blocky story; **Cutaway Explainer** shows how something works inside. Pick one above the box, or tell me more." };
  if (lastPlan && /(generate|make it|go ahead|looks good|do it)/.test(lower)) {
    const p = generatePrice(style, lastPlan.seconds);
    return { text: "Great. Here it is with the price. Press **Generate now** when you're ready.", cards: [{ type: "generate", draftId: lastPlan.draftId, styleId: style.id, title: lastPlan.title, credits: p.credits, exact: p.exact, how: howMade(style), seconds: lastPlan.seconds }] };
  }
  if (lastPlan && /(hook|change|shorter|funnier|ending|scene)/.test(lower)) {
    const r = await mockDirector("revise", { draftId: lastPlan.draftId, ask: text });
    return { text: "Done, I changed only that. Anything else, or shall we make it?", cards: [planCard(r.draft)] };
  }
  const asked = s.messages.some((m) => m.chat_id === chat.id && m.role === "assistant" && /Quick questions/.test(m.text));
  if (!asked) {
    const v = style.variants?.length ? `\n- **Version:** ${style.variants.map((x) => x.name).join(", ")} (default ${style.variants[0].name})` : "";
    return { text: `Love it. Quick questions for **${style.name}**:\n\n- **Length:** ${style.lengths.join(", ")} seconds (default ${style.lengths[0]})${v}\n\nOr just say **go** and I'll use the defaults.` };
  }
  const variant = variantOf(style, (style.variants ?? []).find((x) => lower.includes(x.name.toLowerCase()))?.id) ?? style.variants?.[0] ?? null;
  const len = style.lengths.find((l) => lower.includes(String(l))) ?? style.lengths[0];
  const firstIdea = s.messages.find((m) => m.chat_id === chat.id && m.role === "user")?.text ?? text;
  const r = await mockDirector("plan", { styleId: style.id, variantId: variant?.id, idea: firstIdea, lengthSec: len, format: style.formats[0] });
  return { text: `Here's your plan: **${r.draft.scenes.length} scenes, ${len} seconds**. Want any changes, like a stronger hook? Or say **make it**.`, cards: [planCard(r.draft)] };
}

export async function mockMaestro(action, b) {
  const s = load();
  const now = new Date().toISOString();
  if (action === "status") return { plan: "free", limit: 10, used: 0, left: 10, smart: false };
  if (action === "compact") {
    const row = { id: s.messages.length + 1, chat_id: b.chatId, role: "assistant", text: "I tidied up this chat so it keeps working. I kept your plan and choices.", cards: [{ type: "compacted", summary: "The user is making an In This Town video (funny, 60 s). The current plan is the one above.", at: now }], at: now };
    s.messages.push(row); save(s);
    return { messages: [row] };
  }
  if (action === "chats") return { chats: s.chats.filter((c) => !c.deleted).sort((a, c) => c.updatedAt.localeCompare(a.updatedAt)) };
  if (action === "chat") {
    const chat = s.chats.find((c) => c.id === b.chatId && !c.deleted);
    if (!chat) throw Object.assign(new Error("We couldn't find that chat."), { code: "NOT_FOUND" });
    return { chat, messages: s.messages.filter((m) => m.chat_id === chat.id) };
  }
  if (action === "delete") { const c = s.chats.find((x) => x.id === b.chatId); if (c) c.deleted = true; save(s); return { ok: true }; }
  if (action === "send") {
    await wait(900);
    let chat = s.chats.find((c) => c.id === b.chatId);
    if (!chat) { chat = { id: crypto.randomUUID(), title: String(b.text).slice(0, 60), styleId: b.templateId ?? null, style_id: b.templateId ?? null, updatedAt: now }; s.chats.push(chat); }
    if (b.templateId) { chat.style_id = b.templateId; chat.styleId = b.templateId; }
    const mine = { id: s.messages.length + 1, chat_id: chat.id, role: "user", text: b.text, cards: [], templateId: b.templateId ?? null, at: now };
    s.messages.push(mine);
    // a scanned reference video (the page sends its card along in mock mode): the card, then 2 lines on what is copied
    const refCard = b.reference?.id && b.referenceCard ? { type: "reference", scanId: b.reference.id, card: b.referenceCard, copy: b.reference.copy } : null;
    const base = await answer(s, chat, String(b.text), b.templateId);
    const copied = refCard ? Object.entries(refCard.copy ?? {}).filter(([k, on]) => on && k !== "topic").map(([k]) => k).join(", ") : "";
    const a = refCard ? { text: `Got it. I'll copy its ${copied}: about ${refCard.card.shots} shots, ${refCard.card.pace}, the same kind of hook.
What's new: your story, your characters, no words or logos from that video.

${base.text}`, cards: [refCard, ...(base.cards ?? [])] } : base;
    const reply = { id: s.messages.length + 1, chat_id: chat.id, role: "assistant", text: a.text, cards: a.cards ?? [], templateId: null, at: now };
    s.messages.push(reply);
    chat.updatedAt = now;
    save(s);
    return { chat, messages: [mine, reply], left: 9 };
  }
  throw new Error("unknown action");
}

/**
 * DEV ONLY (?mock=1): an In This Town run's status with the owner's live feed (docs/in-this-town-live-feed.md), so the
 * chat's grid can be checked without a render: 12 shots fill in one at a time, then THE DIRECTOR REVIEW waits for the
 * customer (shots 4, 7 and 11 flagged; changes, a described scene and "Let AI fix" all answered by mockTownReview),
 * and only "Make my video" goes on to the final render and the finished video.
 */
export const newMockReview = () => ({ continuedAt: null, aiAt: null, used: 0, changed: {}, missed: {}, scenes: 0 });
const MOCK_REVIEW = newMockReview();
const MOCK_FLAGS = {
  4: { why: "Her face is cut off at the top.", suggest: "move the camera back so her whole face shows" },
  7: { why: "It's too dark to see the monster.", suggest: "turn the porch light on so the monster shows" },
  11: { why: "This shows the kitchen, but the line is about the yard.", suggest: "show the yard behind the house" },
};
// the engine's numbers (zylo-15, 2026-11-28): 15 free fixes per video; AI fix 5 credits per flagged shot, 5 back per
// shot it can't improve; quick-fix ids as the engine names them
const MOCK_FIX_MAX = 15, MOCK_AI_SHOTS = [4, 7, 11], MOCK_AI_CREDITS = 5 * MOCK_AI_SHOTS.length;
const MOCK_QUICK = [{ id: "wrong_place", label: "Wrong place" }, { id: "wrong_character", label: "Wrong character" }, { id: "bigger_thing", label: "Make it bigger" }, { id: "closer", label: "Camera closer" }, { id: "further", label: "Camera further" }, { id: "too_dark", label: "Too dark" }, { id: "other_angle", label: "Other angle" }, { id: "redo", label: "Redo this shot" }];

export function mockTownStatus(startedAt, now = Date.now(), st = MOCK_REVIEW) {
  const t = (now - startedAt) / 1000;
  const total = 12;
  const stills = ["/in-this-town/stories/milo.webp", "/in-this-town/stories/plane.webp", "/in-this-town/stories/tower.webp"];
  const done = Math.max(0, Math.min(total, Math.floor((t - 2) / 1.2)));
  const after = st.continuedAt ? (now - st.continuedAt) / 1000 : -1;
  // the AI fix: one shot every 2 s; shot 11 can't be improved (its 5 credits come back)
  const aiT = st.aiAt ? (now - st.aiAt) / 1000 : -1;
  const aiFixed = aiT < 0 ? [] : MOCK_AI_SHOTS.filter((n, i) => aiT >= 2 * (i + 1) && n !== 11);
  const aiFailed = aiT >= 2 * MOCK_AI_SHOTS.length ? [11] : [];
  const aiState = aiT < 0 ? "ready" : aiT >= 2 * MOCK_AI_SHOTS.length ? "done" : "running";
  const stage = t < 2 ? "directing" : done < total ? "previews" : after < 0 ? "review" : after < 6 ? "rendering" : "done";
  const shots = Array.from({ length: total }, (_, i) => {
    const n = i + 1;
    const base = { n, line: Math.ceil(n / 2), text: `Line ${Math.ceil(n / 2)} of the story.` };
    if (n > done) return { ...base, state: "pending", v: 0, thumbUrl: null };
    const changedAt = st.changed[n];
    const reshot = changedAt && now - changedAt > 2000;
    // people only in every 3rd shot, so "Wrong character" only there (the engine's per-shot list)
    const quick = n % 3 === 0 ? MOCK_QUICK : MOCK_QUICK.filter((q) => q.id !== "wrong_character");
    // a re-shoot that still misses the customer's words: the new still stays, the shot stays flagged
    if (reshot && st.missed[n]) return { ...base, state: "repaired", v: 2, thumbUrl: stills[(n + 1) % 3], quick, flag: { why: "The new shot is still too dark.", suggest: "turn the porch light on" } };
    if (reshot || aiFixed.includes(n)) return { ...base, state: "repaired", v: 2, thumbUrl: stills[(n + 1) % 3], quick, change: MOCK_FLAGS[n] ? `${MOCK_FLAGS[n].why} We shot it again.` : "Shot again the way you asked." };
    return { ...base, state: "pass", v: 1, thumbUrl: stills[n % 3], quick, flag: MOCK_FLAGS[n] ?? null };
  });
  const detail = stage === "rendering" ? `${Math.min(8, Math.floor(after * 1.5) + 1)} of 8 parts` : stage === "directing" ? "every shot" : `${done} of ${total} shots`;
  const words = { directing: "Planning every shot", previews: "Test-shooting every shot", review: "Waiting for you", rendering: "Making the final video", done: "Done" }[stage];
  const isDone = stage === "done";
  const pct = isDone ? 100 : stage === "rendering" ? 70 + Math.round(after * 4) : Math.min(60, Math.round(t * 3.8));
  const review = stage === "review" ? {
    open: true, wait: true, flagged: shots.filter((s) => s.flag).length, fixes: { used: st.used, max: MOCK_FIX_MAX },
    help: "Look at the marked shots. Tap any shot to change it, then press Make my video.",
    quick: MOCK_QUICK,
    // the machine stopped while waiting: a change first starts it (1 s here, ~30-60 s for real), then shoots
    busy: busyOf(st, now),
    aiFix: { credits: MOCK_AI_CREDITS, shots: MOCK_AI_SHOTS, state: aiState, fixing: aiState === "running" ? [MOCK_AI_SHOTS[Math.min(2, Math.floor(aiT / 2))]] : [], fixed: aiFixed, failed: aiFailed, refunded: aiFailed.length * 5 },
    notes: Object.keys(st.changed).map((n) => {
      const a = now - st.changed[n];
      return { n: Number(n), note: "your change", state: a > 2000 ? "done" : a > 1000 ? "queued" : "starting",
        ...(a > 2000 ? { check: st.missed[n] ? { ok: false, why: "it's still too dark to see the monster." } : { ok: true, why: null } } : {}) };
    }),
  } : undefined;
  return {
    status: isDone ? "done" : stage === "rendering" ? "render" : "plan", pct, stage,
    progress: { stage, pct, detail },
    finalUrl: isDone ? "/in-this-town/stories/milo.mp4" : null,
    live: { v: 1, runId: "mock", engine: "threejs", step: { stage, words, detail }, count: { done, total, pass: done, fail: 0 }, shots, review, video: { ready: isDone }, updatedAt: new Date(now).toISOString() },
  };
}

function busyOf(st, now) {
  const recent = Object.keys(st.changed).filter((n) => now - st.changed[n] < 2000).map(Number);
  if (!recent.length) return null;
  return Object.keys(st.changed).some((n) => now - st.changed[n] < 1000) ? { what: "starting", shots: [] } : { what: "shooting", shots: recent };
}

/** DEV ONLY: the director review's actions against the mock run (the same answers the contract describes) */
export async function mockTownReview(action, b = {}, now = Date.now(), st = MOCK_REVIEW) {
  await wait(st === MOCK_REVIEW ? 600 : 0);
  if (action === "reviewContinue") { st.continuedAt = now; return { ok: true }; }
  if (action === "reviewAiFix") { st.aiAt = now; return { ok: true, credits: MOCK_AI_CREDITS }; }
  if (action === "reviewScene") {
    if (st.scenes >= 10) throw Object.assign(new Error("That's 10 described scenes for this video. Fix the shot with a short note instead."), { code: "RATE_LIMITED" });
    if (/\bfly|flying\b/i.test(b.scene ?? "")) return { ok: true, sceneId: `s${++st.scenes}`, shows: "Mia on the roof edge, looking down at the street, seen from below.", cant: "Characters can't fly yet.", offer: "show her jumping off the porch instead" };
    return { ok: true, sceneId: `s${++st.scenes}`, shows: `${String(b.scene ?? "").replace(/\s+/g, " ").trim().slice(0, 90)}, seen from the front at eye level.` };
  }
  if (action === "reviewChange") {
    if (st.used >= MOCK_FIX_MAX) throw Object.assign(new Error("No fixes left for this video. Press Make my video, or let AI fix the flagged shots."), { code: "FIXES_USED" });
    const note = String(b.note ?? "");
    if (/music|voice|narrat/i.test(note)) return { ok: false, reply: "I can't change that in the review.", cant: "The voice and the music stay as they are once the video is planned.", offer: "make the shot calmer so the voice stands out" };
    const n = Number(b.shot) || 4;
    st.used += 1; st.changed[n] = now;
    st.missed[n] = /dark/i.test(note); // "less dark" comes back not quite: the check's why, the shot stays flagged
    if (/fly|flying/i.test(note)) return { ok: true, reply: `Shot ${n}: shooting it again.`, cant: "Characters can't fly yet.", offer: "show her jumping off the porch instead", applied: [{ n, note }] };
    const what = b.sceneId ? "from the scene you described" : b.quick ? `(${b.quick.replace(/_/g, " ")})` : "the way you asked";
    return { ok: true, reply: `Shot ${n}: shooting it again ${what}. It's ready before the final video.`, applied: [{ n, note }] };
  }
  throw new Error("unknown action");
}

// node --test tests/maestro.test.mjs   (free: Maestro's brain end to end with a fake Claude and a fake Director)
import test from "node:test";
import assert from "node:assert/strict";
import { MAESTRO, generatePrice, howMade, limitFor, makeMaestro, modelFor, systemPrompt, toolDefs } from "../supabase/functions/_shared/maestro/brain.js";
import { STYLES, styleById } from "../supabase/functions/_shared/director/styles.js";
import { TOWN_PRICES } from "../supabase/functions/_shared/director/styles.js";

const U = "11111111-1111-4111-8111-111111111111", V = "22222222-2222-4222-8222-222222222222";
const DRAFT = "abcdef00-0000-4000-8000-000000000001";

function fakes({ plan = "free", paid = false, script = [], extra = {} } = {}) {
  const t = { chats: [], messages: [], usage: [], calls: [], director: [] };
  let n = 0;
  const store = {
    t,
    async getChat(u, id) { return t.chats.find((c) => c.id === id && c.user_id === u && !c.deleted_at) ?? null; },
    async createChat(r) { const c = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, created_at: "x", updated_at: "x", ...r }; t.chats.push(c); return c; },
    async updateChat(id, p) { Object.assign(t.chats.find((c) => c.id === id), p); },
    async listChats(u) { return t.chats.filter((c) => c.user_id === u && !c.deleted_at); },
    async listMessages(chatId) { return t.messages.filter((m) => m.chat_id === chatId); },
    async insertMessage(r) { const m = { id: t.messages.length + 1, created_at: "x", cards: [], ...r }; t.messages.push(m); return m; },
    async countUsage(u) { return t.usage.filter((x) => x.user_id === u && x.ok).length; },
    async logUsage(r) { t.usage.push({ ...r, id: t.usage.length + 1 }); return t.usage.length; },
    async markUsage(id, p) { Object.assign(t.usage[id - 1], p); },
  };
  const draft = { id: DRAFT, style_id: "in-this-town", title: "Laugh and grow", hook: "In this town, every time you laugh you grow.", length_sec: 60, format: "9:16", extras: { variant: "funny" },
    scenes: [{ narration: "In this town, every time you laugh you grow.", visual: "A kid laughing", seconds: 15 }, { narration: "I laughed at a joke. Now I'm taller than the school.", visual: "Giant kid", seconds: 15 }] };
  const director = {
    async handle(userId, b) {
      t.director.push({ userId, ...b });
      if (b.action === "plan") return { draft: { ...draft, style_id: b.styleId, length_sec: b.lengthSec, extras: { ...draft.extras, ...b.extras } } };
      if (b.action === "revise") return { draft: { ...draft, hook: "BIGGER hook" }, reply: "Hook changed." };
      if (b.action === "get") return { draft };
      throw new Error("?");
    },
  };
  // the fake Claude plays back a script: each step is a response (or a function of the request)
  const claude = async (req) => { t.calls.push(req); const step = script.shift(); if (!step) return { stop_reason: "end_turn", content: [{ type: "text", text: "Hi!" }], usage: { input_tokens: 10, output_tokens: 5 } }; return typeof step === "function" ? step(req) : step; };
  const m = makeMaestro({ store, claude, director, user: async () => ({ plan, paid, owner: false, ...extra }) });
  return { m, t };
}

function fakesStore() {
  const t = { chats: [], messages: [], usage: [] };
  let n = 0;
  return {
    async getChat(u, id) { return t.chats.find((c) => c.id === id) ?? null; },
    async createChat(r) { const c = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, ...r }; t.chats.push(c); return c; },
    async updateChat() {}, async listChats() { return []; }, async listMessages() { return t.messages; },
    async insertMessage(r) { const m = { id: t.messages.length + 1, cards: [], ...r }; t.messages.push(m); return m; },
    async countUsage() { return 0; }, async logUsage() { return 1; }, async markUsage() {},
  };
}

test("plans: 15 / 100 / 300 / 600 messages a day (owner 2026-11-30: free 15); Haiku on Free, Sonnet on paid", () => {
  assert.deepEqual(["free", "starter", "pro", "generative"].map((p) => limitFor(p)), [15, 100, 300, 600]);
  assert.equal(limitFor("affiliate"), 100);
  assert.equal(limitFor("weird"), 15);
  assert.equal(limitFor("free", true), 600, "the owner");
  assert.equal(modelFor(false), "claude-haiku-5-5");
  assert.equal(modelFor(true), "claude-sonnet-5-5");
});

test("what Maestro knows: every template with its lengths, versions, price and how it's made; the money rule", () => {
  const p = systemPrompt();
  for (const s of STYLES) assert.equal(p.includes(`- ${s.id} · ${s.name}`), s.id !== "thirty-days", s.id);
  // (owner 2026-12-13) 30 Days is unreleased: not listed, not plannable
  assert.ok(!JSON.stringify(toolDefs()).includes("thirty-days"));
  assert.match(p, /in-this-town · In This Town .*Versions: Funny \(funny\), Spooky \(spooky\), Wholesome \(wholesome\)/);
  assert.match(p, /exactly 60 s 219 credits, 90 s 313 credits, 120 s 407 credits/);
  assert.match(p, /THE USER presses it; you never start, charge or promise anything yourself/);
  assert.match(p, /Ask that template's questions in ONE short message/);
  assert.equal(howMade(styleById("in-this-town")), "town");
  assert.equal(howMade(styleById("cutaway-explainer")), "cutaway");
  assert.equal(howMade(styleById("ai-fruit-story")), "page");
  assert.deepEqual(generatePrice(styleById("in-this-town"), 60), { credits: TOWN_PRICES[60], exact: true });
  assert.deepEqual(generatePrice(styleById("in-this-town"), 120), { credits: TOWN_PRICES[120], exact: true });
  assert.deepEqual(toolDefs().map((t) => t.name), ["make_plan", "change_plan", "offer_generate", "offer_quick", "offer_plan", "offer_scary", "offer_prize", "offer_credits"]);
});

test("Scary Stories asks for a story and an episode count before spending a Director plan", async () => {
  const tool = (id, inputs) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name: "make_plan", input: {
    style_id: "the-witness", idea: "You see someone in the courtyard.", length_sec: 75, inputs,
  } }] });
  const { m, t } = fakes({ script: [tool("count", {}), undefined, tool("plan", { scenario: "window-witness", episodes: 3, episode: 1 }), undefined] });
  const asked = await m.handle(U, { action: "send", text: "Plan The Witness", templateId: "the-witness" });
  assert.equal(t.director.length, 0);
  assert.match(JSON.stringify(t.calls[1].messages), /Ask which story from the list/);
  const planned = await m.handle(U, { action: "send", chatId: asked.chat.id, text: "Three episodes" });
  assert.deepEqual(t.director[0].extras.inputs, { scenario: "window-witness", episodes: 3, episode: 1 });
  const plan = planned.messages[1].cards.find((card) => card.type === "plan");
  assert.deepEqual([plan.episode, plan.episodes], [1, 3]);
});

test("a chat: the template tag, a plan via the Director, a Generate card; the turn is replayed unchanged next time", async () => {
  const { m, t } = fakes({ plan: "pro", paid: true, script: [
    { stop_reason: "tool_use", content: [{ type: "text", text: "On it." }, { type: "tool_use", id: "tu1", name: "make_plan", input: { style_id: "in-this-town", variant_id: "funny", idea: "every time you laugh you grow", length_sec: 60 } }], usage: { input_tokens: 100, output_tokens: 20 } },
    { stop_reason: "end_turn", content: [{ type: "text", text: "Here's your plan: 2 scenes. Want changes?" }], usage: { input_tokens: 120, output_tokens: 15 } },
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "tu2", name: "offer_generate", input: { draft_id: DRAFT } }], usage: { input_tokens: 150, output_tokens: 10 } },
    { stop_reason: "end_turn", content: [{ type: "text", text: "Press Generate now when you're ready." }], usage: { input_tokens: 160, output_tokens: 10 } },
  ] });
  const r1 = await m.handle(U, { action: "send", text: "every time you laugh you grow in size, crazy twist", templateId: "in-this-town" });
  assert.equal(t.calls[0].model, "claude-sonnet-5-5");
  assert.match(t.calls[0].messages.at(-1).content, /^\[Template: In This Town \(in-this-town\)\]\nevery time you laugh you grow in size, crazy twist\n\[facts [a-z0-9]+\]$/);
  assert.deepEqual(t.calls[0].thinking, { type: "adaptive", block_binding: { prefix_mismatch_behavior: "drop_block" } }, "an old chat survives a prompt change");
  assert.deepEqual(t.director[0], { userId: U, action: "plan", styleId: "in-this-town", variantId: "funny", idea: "every time you laugh you grow", lengthSec: 60, format: undefined, extras: { where: "zyvo" } });
  const reply = r1.messages[1];
  assert.equal(reply.text, "Here's your plan: 2 scenes. Want changes?");
  assert.equal(reply.cards[0].type, "plan");
  assert.equal(reply.cards[0].scenes.length, 2);
  assert.equal(r1.left, 299);

  const r2 = await m.handle(U, { action: "send", chatId: r1.chat.id, text: "looks good, make it" });
  // the first turn's exact messages (tool_use + tool_result) come back unchanged, in order
  const sent = t.calls[2].messages;
  assert.equal(sent[0].role, "user");
  assert.equal(sent[1].content[1].type, "tool_use");
  assert.equal(sent[2].content[0].type, "tool_result");
  assert.equal(sent[3].content[0].text, "Here's your plan: 2 scenes. Want changes?");
  const card = r2.messages[1].cards[0];
  assert.deepEqual([card.type, card.how, card.credits, card.exact], ["generate", "town", TOWN_PRICES[60], true]);
  assert.equal(t.usage.filter((x) => x.ok).length, 2);
  assert.ok(t.usage[0].cost_usd > 0);
});

test("the daily limit; a failed answer isn't counted; another user's chat is invisible", async () => {
  const { m, t } = fakes();
  for (let i = 0; i < 15; i++) t.usage.push({ user_id: U, ok: true });
  await assert.rejects(m.handle(U, { action: "send", text: "hi" }), (e) => e.code === "DAILY_LIMIT" && e.status === 429);
  const g = fakes({ script: [async () => { throw new Error("down"); }] });
  await assert.rejects(g.m.handle(U, { action: "send", text: "hi" }), (e) => e.code === "BUSY");
  assert.equal(g.t.usage.filter((x) => x.ok).length, 0);
  assert.equal(g.t.calls[0].model, "claude-haiku-5-5");
  const h = fakes();
  const r = await h.m.handle(U, { action: "send", text: "hello" });
  await assert.rejects(h.m.handle(V, { action: "chat", chatId: r.chat.id }), (e) => e.code === "NOT_FOUND");
  assert.equal((await h.m.handle(U, { action: "chats" })).chats.length, 1);
});

test("a tool error goes back to Claude as an error result (it can ask or fix); quick cards are cleaned", async () => {
  const { m, t } = fakes({ script: [
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "a", name: "change_plan", input: { draft_id: "nope", ask: "x" } }, { type: "tool_use", id: "b", name: "offer_quick", input: { mode: "video", prompt: "waves at sunset", size: "1:1", seconds: 99 } }], usage: {} },
    { stop_reason: "end_turn", content: [{ type: "text", text: "Here's a quick clip." }], usage: {} },
  ] });
  const r = await m.handle(U, { action: "send", text: "make waves" });
  const results = t.calls[1].messages.at(-1).content;
  assert.equal(results[0].is_error, true);
  assert.match(results[0].content, /draft_id/);
  assert.deepEqual(r.messages[1].cards, [{ type: "quick", mode: "video", prompt: "waves at sunset", size: "9:16", seconds: 5 }]);
});

test("refusals and long chats", async () => {
  const { m } = fakes({ script: [{ stop_reason: "refusal", content: [], usage: {} }] });
  const r = await m.handle(U, { action: "send", text: "something bad" });
  assert.match(r.messages[1].text, /can't help with that one/);
  // a long chat is compacted (summarized by the cheap model), then goes on: never closed
  const f = fakes();
  const c = await f.m.handle(U, { action: "send", text: "hi" });
  for (let i = 0; i < MAESTRO.compactAt; i++) f.t.messages.push({ chat_id: c.chat.id, role: i % 2 ? "assistant" : "user", text: `turn ${i}`, cards: [], raw: [{ role: i % 2 ? "assistant" : "user", content: `turn ${i}` }] });
  const r2 = await f.m.handle(U, { action: "send", chatId: c.chat.id, text: "more" });
  const summaryCall = f.t.calls.find((q) => q.model === MAESTRO.compactModel && /You summarize a chat/.test(q.system?.[0]?.text ?? ""));
  assert.ok(summaryCall, "the summary was asked for");
  assert.equal(summaryCall.tools, undefined, "no tools in the summary call");
  assert.equal(r2.messages[0].cards[0].type, "compacted");
  const turn = f.t.calls.at(-1).messages;
  assert.match(String(turn[0].content), /^\[The earlier part of this chat, summarized\]/, "the next turn starts from the summary");
  assert.ok(turn.length <= 4, "and replays nothing older");
});

test("old chats after a deploy: facts changed -> a note; a message that got no answer is never replayed; a failure removes it", async () => {
  const { replayRows, factsVersion, FACTS_CHANGED_NOTE } = await import("../supabase/functions/_shared/maestro/brain.js");
  const rows = [{ role: "user", raw: [] }, { role: "assistant", raw: [] }, { role: "user", raw: [], text: "lost 1" }, { role: "user", raw: [], text: "lost 2" }];
  assert.deepEqual(replayRows(rows).map((m) => m.role), ["user", "assistant"], "the two unanswered messages are left out");
  assert.notEqual(factsVersion("a"), factsVersion("b"));
  const f = fakes();
  const c = await f.m.handle(U, { action: "send", text: "hi" });
  // the first turn's facts tag, then the facts change: the next turn carries the note
  f.t.messages[0].raw = [{ role: "user", content: "hi\n[facts old123]" }];
  await f.m.handle(U, { action: "send", chatId: c.chat.id, text: "how much is In This Town?" });
  assert.ok(String(f.t.calls.at(-1).messages.at(-1).content).startsWith(FACTS_CHANGED_NOTE));
  // (2026-12-18) a failed turn: its message STAYS, marked failed, and comes back with the error (the page shows it with
  // Try again); Try again (retryOf) replaces it, and the failed row is never sent to Claude
  const deleted = [];
  const store = { ...fakesStore(), async deleteMessage(id) { deleted.push(id); const i = kept.findIndex((m) => m.id === id); if (i >= 0) kept.splice(i, 1); },
    async updateMessage(id, patch) { const m = kept.find((x) => x.id === id); Object.assign(m, patch); return m; } };
  const kept = await store.listMessages();
  let down = true; const sent = [];
  const failing = (await import("../supabase/functions/_shared/maestro/brain.js")).makeMaestro({
    store, director: {}, user: async () => ({ plan: "pro", paid: true, owner: false }),
    claude: async (req) => { sent.push(req.messages); if (down) throw new Error("400 Your credit balance is too low"); return { stop_reason: "end_turn", content: [{ type: "text", text: "Hi!" }], usage: {} }; },
  });
  let busy = null;
  await assert.rejects(failing.handle(U, { action: "send", text: "hello", script: "my own lines" }), (e) => { busy = e; return e.code === "BUSY"; });
  assert.equal(deleted.length, 0, "the unanswered message is kept");
  assert.equal(busy.message, "We're having a short outage, try again soon.");
  assert.equal(busy.extra.kept.text, "hello");
  assert.ok(busy.extra.kept.cards.some((c) => c.type === "failed"), "marked failed");
  assert.ok(busy.extra.chat.id, "the new chat comes back too");
  assert.ok(busy.extra.reason.includes("credit"), "the reason stays server-side for the alert");
  down = false;
  const ok = await failing.handle(U, { action: "send", chatId: busy.extra.chat.id, text: "hello", retryOf: busy.extra.kept.id });
  assert.deepEqual(deleted, [busy.extra.kept.id], "Try again replaces the failed message");
  assert.equal(kept.filter((m) => m.role === "user").length, 1, "the words show once");
  assert.ok(ok.messages[0].cards.some((c) => c.type === "attached" && c.script === "my own lines"), "its script is carried over");
  assert.equal(sent.at(-1).filter((m) => m.role === "user").length, 1, "Claude gets the message once");
});

test("Maestro down: the ops alert fires when the server doesn't answer or several browsers couldn't reach it", async () => {
  const { maestroAlert, MAESTRO_REPORTS_FOR_ALERT } = await import("../supabase/functions/_shared/opsHealth.js");
  assert.equal(maestroAlert({ ping: { ok: false, status: 401 }, reports: 0 }), null, "a 401 without login = it answers");
  assert.equal(maestroAlert({ ping: { ok: false, status: 401 }, reports: MAESTRO_REPORTS_FOR_ALERT - 1 }), null, "one phone in a tunnel is not an outage");
  assert.ok(maestroAlert({ ping: { ok: false, status: 503 }, reports: 0 }).subject.startsWith("Maestro"));
  assert.ok(maestroAlert({ ping: { ok: false, status: 0, error: "Signal timed out." }, reports: 0 }).text.includes("timed out"));
  assert.ok(maestroAlert({ ping: { ok: false, status: 401 }, reports: MAESTRO_REPORTS_FOR_ALERT }));
  const fs = await import("node:fs");
  const client = fs.readFileSync(new URL("../src/lib/maestro.js", import.meta.url), "utf8");
  assert.match(client, /We're having a short outage, try again soon\./);   // (owner 2026-11-30)
  assert.doesNotMatch(client, /Check your connection/, "never blames the user's connection");
  assert.match(client, /event: "maestro_unreachable"/);
  const ops = fs.readFileSync(new URL("../supabase/functions/ops-health/index.ts", import.meta.url), "utf8");
  assert.match(ops, /maestroAlert\(\{ ping: mPing, reports: mReports \?\? 0 \}\)/);
});

test("Scary Stories: offer_scary shows the make card (the twist checked), the free first episode is in the account line, closed accounts get no card", async () => {
  const step = (input) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "s1", name: "offer_scary", input }], usage: { input_tokens: 10, output_tokens: 5 } });
  const done = { stop_reason: "end_turn", content: [{ type: "text", text: "Your first episode is free." }], usage: { input_tokens: 10, output_tokens: 5 } };
  const { m, t } = fakes({ script: [step({ scenario: "back-seat", twist: "not-real", episodes: 9 }), done], extra: { scary: true, scaryFree: true } });
  const r = await m.handle(U, { action: "send", text: "a scary one please" });
  assert.match(t.calls[0].system.map((x) => x.text).join(" "), /first Scary Stories episode is free/);
  assert.deepEqual(r.messages[1].cards[0], { type: "scary", scenario: "back-seat", twist: "surprise", episodes: 3 });
  const result = JSON.parse(t.calls[1].messages.at(-1).content[0].content);
  assert.equal(result.free_first_episode, true);
  assert.equal(result.price_per_episode, 0);

  const closed = fakes({ script: [step({ scenario: "back-seat" }), done], extra: { scary: false } });
  const r2 = await closed.m.handle(U, { action: "send", text: "a scary one please" });
  assert.equal(r2.messages[1].cards.filter((c) => c.type === "scary").length, 0);
  assert.doesNotMatch(closed.t.calls[0].system.map((x) => x.text).join(" "), /first Scary Stories episode is free/);
});

test("Nightmare Wheel (owner-only): the brief and the tag only for an account the server allows; never in the shared prompt", async () => {
  assert.doesNotMatch(systemPrompt(), /NIGHTMARE WHEEL|nightmare-wheel/);
  const owner = fakes({ extra: { owner: true, nightmareWheel: true } });
  const r = await owner.m.handle(U, { action: "send", text: "spin both", templateId: "nightmare-wheel" });
  const sys = owner.t.calls[0].system.map((x) => x.text).join(" ");
  assert.match(sys, /NIGHTMARE WHEEL \(owner-only template/);
  assert.match(owner.t.calls[0].messages.at(-1).content, /\[Template: Nightmare Wheel \(nightmare-wheel\)\]/);
  assert.ok(r.messages[1]);
  const other = fakes({ extra: { owner: false, nightmareWheel: false } });
  await other.m.handle(U, { action: "send", text: "spin both", templateId: "nightmare-wheel" });
  assert.doesNotMatch(other.t.calls[0].system.map((x) => x.text).join(" "), /NIGHTMARE WHEEL/);
  assert.doesNotMatch(other.t.calls[0].messages.at(-1).content, /Nightmare Wheel/);
});

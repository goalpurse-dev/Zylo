// The owner's check (2026-11-26): ten typical questions to the REAL Maestro brain (real Claude, live Stripe prices from
// the plan-prices function), with a fake chat store and Director (nothing is written anywhere). Every number in each
// answer and card is checked against the numbers Zyvo's own data allows. PAID: costs real Claude tokens (ask first).
//   node scripts/maestro/askTen.mjs [--model haiku|sonnet|both] [--out file.json]
import fs from "node:fs";
import { MAESTRO, makeMaestro, systemPrompt } from "../../supabase/functions/_shared/maestro/brain.js";
import { zyvoKnowledge, accountLine } from "../../supabase/functions/_shared/maestro/knowledge.js";

const env = Object.fromEntries(fs.readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const which = arg("--model", "both");
const out = arg("--out", null);

// the ten questions; a second line is the user's answer to Maestro's follow-up question
export const QUESTIONS = [
  { q: "What's the best plan for me?", follow: "Roblox In This Town stories, about 3 a week on one TikTok channel." },
  { q: "How many videos can I make on Starter?" },
  { q: "Can I cancel anytime?" },
  { q: "What's In This Town?" },
  { q: "Do failed videos cost credits?" },
  { q: "Is there a discount or coupon right now?" },
  { q: "I want to post every day on 2 channels, cartoon fruit drama. Which plan?" },
  { q: "Make me an In This Town video now. How much is it and do I have enough?" },
  { q: "Can I get free credits?" },
  { q: "What's the difference between Pro and Generative, and can I get a refund?" },
];

async function livePrices() {
  const url = `${env.VITE_SUPABASE_URL}/functions/v1/plan-prices`;
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` }, body: "{}" });
  const body = await res.json();
  if (!body?.plans) throw new Error(`plan-prices: ${JSON.stringify(body).slice(0, 200)}`);
  return body;
}

let spent = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0 };
const USD = { "claude-haiku-5-5": { input: 0.1, output: 0.5 }, "claude-sonnet-5-5": { input: 2, output: 10 } };
async function claude(req) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(req),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`claude ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  const u = body.usage ?? {}, p = USD[req.model];
  spent.input += u.input_tokens ?? 0; spent.output += u.output_tokens ?? 0; spent.cacheRead += u.cache_read_input_tokens ?? 0; spent.cacheWrite += u.cache_creation_input_tokens ?? 0;
  spent.usd += ((u.input_tokens ?? 0) * p.input + (u.cache_creation_input_tokens ?? 0) * p.input * 1.25 + (u.cache_read_input_tokens ?? 0) * p.input * 0.1 + (u.output_tokens ?? 0) * p.output) / 1e6;
  return body;
}

function fakeStore() {
  const msgs = new Map();
  return {
    countUsage: async () => 0, logUsage: async () => 1, markUsage: async () => {}, updateChat: async () => {},
    createChat: async (r) => { const c = { id: crypto.randomUUID(), ...r }; msgs.set(c.id, []); return c; },
    getChat: async (_u, id) => (msgs.has(id) ? { id } : null),
    listMessages: async (id) => msgs.get(id) ?? [],
    insertMessage: async (r) => { const row = { id: (msgs.get(r.chat_id)?.length ?? 0) + 1, created_at: new Date().toISOString(), ...r }; msgs.get(r.chat_id)?.push(row); return row; },
  };
}
const director = { handle: async () => { throw new Error("planning is not part of this check"); } };

// every number the answer is allowed to use: the ones in Zyvo's facts, the account line and the user's own words
function allowedNumbers(...texts) {
  const set = new Set();
  for (const t of texts) for (const m of String(t).matchAll(/\d[\d,]*(?:\.\d+)?/g)) set.add(Number(m[0].replace(/,/g, "")));
  return set;
}
function numbersIn(text) { return [...String(text).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, ""))); }

async function runModel(model, prices) {
  const paid = model === "sonnet";
  const persona = paid ? { plan: "pro", paid: true, owner: false, credits: 120, hasSub: true } : { plan: "free", paid: false, owner: false, credits: 120, hasSub: false };
  const facts = systemPrompt() + "\n" + zyvoKnowledge({ prices, maestroLimits: MAESTRO.limits }) + "\n" + accountLine(persona);
  const results = [];
  for (const item of QUESTIONS) {
    const m = makeMaestro({ store: fakeStore(), claude, director, user: async () => persona, prices: async () => prices });
    const turns = [];
    let r = await m.handle("tester", { action: "send", text: item.q });
    turns.push({ you: item.q, maestro: r.messages[1].text, cards: r.messages[1].cards });
    if (item.follow) {
      r = await m.handle("tester", { action: "send", chatId: r.chat.id, text: item.follow });
      turns.push({ you: item.follow, maestro: r.messages[1].text, cards: r.messages[1].cards });
    }
    const allowed = allowedNumbers(facts, item.q, item.follow ?? "");
    // a number is fine if Zyvo's facts have it, or it is a card's own number (cards are built from the data in code)
    const cardNums = turns.flatMap((t) => numbersIn(JSON.stringify(t.cards)));
    for (const n of cardNums) allowed.add(n);
    const unknown = [...new Set(turns.flatMap((t) => numbersIn(t.maestro)).filter((n) => !allowed.has(n)))];
    results.push({ model, question: item.q, turns, numbersNotInData: unknown });
    process.stdout.write(`${model} · ${item.q.slice(0, 40)} · unknown numbers: ${unknown.length ? unknown.join(", ") : "none"}\n`);
  }
  return results;
}

const prices = await livePrices();
console.log("live prices:", JSON.stringify({ currency: prices.currency, plans: prices.plans, topups: prices.topups }));
const models = which === "both" ? ["haiku", "sonnet"] : [which];
const all = [];
for (const model of models) {
  MAESTRO; // the brain picks the model from the persona (Free: Haiku, paid: Sonnet)
  all.push(...(await runModel(model, prices)));
}
console.log(`spent: $${spent.usd.toFixed(4)} (input ${spent.input}, cache write ${spent.cacheWrite}, cache read ${spent.cacheRead}, output ${spent.output})`);
if (out) fs.writeFileSync(out, JSON.stringify({ prices, results: all, spent }, null, 1));

// Clipping v2 phase 4 check (owner 2026-12-07): ONE question to the REAL Maestro brain as the owner (Clipping on), with
// a fake chat store (nothing is written anywhere). Checks the answer carries a CLIP_FIND line the page turns into the
// finder card. PAID: one Claude turn (Sonnet, about $0.05-0.10). Ask first.
//   node scripts/maestro/askClipFind.mjs ["your question"]
import fs from "node:fs";
import { THINKING_BETA, makeMaestro } from "../../supabase/functions/_shared/maestro/brain.js";
// the page's parser (src/lib/clippingJob.js) imports through Vite paths; the same line rule here
const FIND_LINE = /^\s*CLIP_FIND\s+(\{.*\})\s*$/m;
const clipFindParams = (t) => { const m = String(t ?? "").match(FIND_LINE); if (!m) return null; try { return JSON.parse(m[1]); } catch { return null; } };
const withoutFindLine = (t) => String(t ?? "").replace(FIND_LINE, "").trim();

const env = Object.fromEntries(fs.readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const question = process.argv[2] ?? "find the 5 funniest moments in my stream";
const STOP_USD = 0.3;

const USD = { "claude-haiku-5-5": { input: 0.1, output: 0.5 }, "claude-sonnet-5-5": { input: 2, output: 10 } };
let usd = 0;
async function claude(req) {
  if (usd > STOP_USD) throw new Error(`stopped: spent $${usd.toFixed(3)}`);
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    // like maestro-api: the thinking field's drop_block needs its beta header
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", ...(req.thinking?.block_binding ? { "anthropic-beta": THINKING_BETA } : {}) },
    body: JSON.stringify(req),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`claude ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  const u = body.usage ?? {}, p = USD[req.model] ?? USD["claude-sonnet-5-5"];
  usd += ((u.input_tokens ?? 0) * p.input + (u.cache_creation_input_tokens ?? 0) * p.input * 1.25 + (u.cache_read_input_tokens ?? 0) * p.input * 0.1 + (u.output_tokens ?? 0) * p.output) / 1e6;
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
const owner = { plan: "generative", paid: true, owner: true, credits: 500, hasSub: true, clipping: true };

const m = makeMaestro({ store: fakeStore(), claude, director, user: async () => owner, prices: async () => null });
const r = await m.handle("owner-test", { action: "send", text: question });
const answer = r.messages.at(-1).text;
const card = clipFindParams(answer);
console.log("YOU:", question);
console.log("MAESTRO (shown):", withoutFindLine(answer));
console.log("CARD:", JSON.stringify(card));
console.log(`spent: $${usd.toFixed(4)}`);
process.exitCode = card ? 0 : 1;

// CLIPPING LIVE SMOKE TEST (owner 2026-12-09, launch part 1): ONE real 30 s Reddit Story on the owner's account through
// the live backend and the Fly worker, the same steps clipping-api's "render" takes (renderParams, the price from
// tool_prices, clip_never_paid, clip_start = the real credit charge, then /wake). REAL CREDITS (3) + Fly time (~$0.02).
//   node scripts/clipping/smokeLive.mjs <owner email>
// Prints only: job id, status steps, credits before/after, the job's cost row, the video's size/length. Never secrets.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { renderParams } from "../../supabase/functions/_shared/clipping/requests.js";
import { probe } from "./render.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const env = Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split(/\r?\n/).map((l) => l.match(/^([A-Z_0-9]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
const db = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const email = String(process.argv[2] ?? "").toLowerCase();
if (!email) throw new Error("usage: node scripts/clipping/smokeLive.mjs <email>");

let user = null;
for (let page = 1; page < 50 && !user; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  user = data.users.find((u) => String(u.email).toLowerCase() === email) ?? null;
  if (data.users.length < 1000) break;
}
if (!user) throw new Error("account not found");
const balance = async () => Number((await db.from("profiles").select("credit_balance").eq("id", user.id).maybeSingle()).data?.credit_balance ?? 0);

const story = `TIFU by teaching my grandma to use voice messages
Last week I showed my grandma how to send voice messages. She loved it. Now I get one every morning at six. Yesterday she sent me a four minute message of her cat purring, followed by a whisper that said, he says good morning too. Honestly, best alarm clock I have ever had.`;
const body = { template: "clipping-reddit", options: { length: 30, redditMode: "story", cardStyle: "modern", gameplay: "first-person-parkour", captionStyle: "pop", cleanLanguage: true }, story: { text: story } };
const params = renderParams(body, null);
const { data: prices } = await db.from("tool_prices").select("tool_key, flat_credits").eq("tool_key", "clipping:30").maybeSingle();
const credits = Number(prices?.flat_credits);
const { data: neverPaid } = await db.rpc("clip_never_paid", { p_user: user.id });
const before = await balance();
console.log(`price ${credits} credits · never paid: ${neverPaid === true} · balance before ${before}`);
const { data: job, error } = await db.rpc("clip_start", { p_user: user.id, p_kind: "render", p_params: params, p_credits: credits, p_watermark: neverPaid === true });
if (error) throw new Error(error.message);
console.log(`job ${job.id} queued · charged ${job.credits_charged} · balance now ${await balance()}`);
const t0 = Date.now();
const wake = await fetch("https://zyvo-clipping.fly.dev/wake", { method: "POST", headers: { authorization: `Bearer ${env.CLIP_WORKER_TOKEN}` } }).then((r) => r.status).catch((e) => e.message);
console.log(`wake: ${wake}`);
let j = job, last = "";
while (Date.now() - t0 < 20 * 60_000) {
  await new Promise((r) => setTimeout(r, 5000));
  j = (await db.from("clip_jobs").select("*").eq("id", job.id).single()).data;
  const line = `${j.status} ${j.step ?? ""} ${j.progress ?? 0}%`;
  if (line !== last) { console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${line}`); last = line; }
  if (["done", "failed"].includes(j.status)) break;
}
console.log(`final: ${j.status}${j.error ? ` · error: ${String(j.error).slice(0, 200)}` : ""}`);
console.log(`credits: charged ${j.credits_charged}, refunded ${j.credits_refunded ?? 0}, balance after ${await balance()} (before ${before})`);
console.log(`cost row: ${JSON.stringify(j.cost)}`);
const path = j.video_path;
if (j.status === "done" && path) {
  const { data: s } = await db.storage.from("clipping").createSignedUrl(path, 600);
  const out = join(root, "artifacts/clipping/r7/smoke");
  mkdirSync(out, { recursive: true });
  const buf = Buffer.from(await (await fetch(s.signedUrl)).arrayBuffer());
  writeFileSync(join(out, "smoke.mp4"), buf);
  const p = await probe(join(out, "smoke.mp4"));
  console.log(`video: ${(buf.length / 1e6).toFixed(1)} MB, ${p.width}x${p.height}, ${p.duration.toFixed(1)} s, audio ${p.hasAudio} -> artifacts/clipping/r7/smoke/smoke.mp4`);
  console.log(`editor clip: ${j.result?.clips?.length ? "yes" : "no"}`);
} else console.log(`result keys: ${Object.keys(j.result ?? {}).join(", ")}`);

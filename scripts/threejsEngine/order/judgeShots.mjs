// THE STORY JUDGE for orders: the same judge as checks/judge.mjs (its system prompt and schema are read from that file),
// callable on chosen shots only (the retries re-judge only the shots that changed). PAID (Claude Opus 5.5).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = fs.readFileSync(path.join(HERE, "..", "checks", "judge.mjs"), "utf8");
const SYSTEM = SRC.match(/const SYSTEM = `([\s\S]*?)`;/)[1];
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["event_visible", "event_reason", "character_on_screen", "alive", "alive_reason"],
  properties: { event_visible: { type: "boolean" }, event_reason: { type: "string" }, character_on_screen: { type: "boolean" }, alive: { type: "boolean" }, alive_reason: { type: "string" } },
};
export const JUDGE_MODEL = "claude-opus-5-5";
const PRICE = { in: 4 / 1e6, out: 20 / 1e6 };
export const JUDGE_WORST_PER_SHOT = 0.02;

/** judge the shots `which` (0-based) of the video in dir (job.json + video.mp4); returns {rows, usd, usage} */
export async function judgeShots({ dir, job, which, apiKey, capLeft = Infinity }) {
  const client = new Anthropic({ apiKey });
  const out = path.join(dir, "judge");
  fs.mkdirSync(out, { recursive: true });
  const rows = [];
  let usd = 0, tin = 0, tout = 0;
  for (const k of which) {
    if (usd + JUDGE_WORST_PER_SHOT > capLeft) { rows.push({ shot: k + 1, pass: null, error: "judge cap reached: not judged" }); continue; }
    const s = job.shots[k];
    const imgs = [0.12, 0.5, 0.9].map((f, j) => {
      const t = s.t0 + (s.t1 - s.t0) * f, f2 = path.join(out, `s${k + 1}_${j + 1}.jpg`);
      execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(3), "-i", path.join(dir, "video.mp4"), "-frames:v", "1", "-vf", "scale=360:640", "-q:v", "4", f2]);
      return { type: "image", source: { type: "base64", media_type: "image/jpeg", data: fs.readFileSync(f2).toString("base64") } };
    });
    const text = `Shot ${k + 1} of ${job.shots.length} (${(s.t1 - s.t0).toFixed(2)} s, ${s.size}${s.angle ? `, ${s.angle} angle` : ""}, lighting: ${s.light}).\nNarration: "${s.words}"\nStoryboard: "${s.visual}"\nFrames: start, middle, end.`;
    let v = null, err = null, u = null;
    try {
      const r = await client.beta.messages.create({ model: JUDGE_MODEL, max_tokens: 4000, system: SYSTEM, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } }, messages: [{ role: "user", content: [...imgs, { type: "text", text }] }] });
      if (r.stop_reason === "refusal") throw new Error("refusal");
      v = JSON.parse(r.content.find((b) => b.type === "text").text); u = r.usage;
      usd += u.input_tokens * PRICE.in + u.output_tokens * PRICE.out; tin += u.input_tokens; tout += u.output_tokens;
    } catch (e) { err = String(e.message ?? e).slice(0, 300); }
    const pass = !err && v.event_visible && (!v.character_on_screen || v.alive);
    rows.push({ shot: k + 1, words: s.words, visual: s.visual, pass, ...(v ?? {}), error: err });
    console.log(`${pass ? "PASS" : "FAIL"} s${k + 1} | ${v?.event_reason ?? err}${v?.character_on_screen && !v.alive ? ` | ${v.alive_reason}` : ""}`);
  }
  return { rows, usd: +usd.toFixed(4), usage: { in: tin, out: tout } };
}

// ---------------------------------------------------------------- THE CHEAP JUDGE (owner 2026-11-26): Haiku 5.5 on ONE still
// (the shot's middle frame); only a shot it is unsure about goes to the full Opus judge above (3 frames)
export const CHEAP_MODEL = "claude-haiku-5-5";
const CHEAP_PRICE = { in: 0.1 / 1e6, out: 0.5 / 1e6 };
const CHEAP_SCHEMA = { type: "object", additionalProperties: false, required: ["event_visible", "event_reason", "character_on_screen", "alive", "alive_reason", "sure"],
  properties: { ...SCHEMA.properties, sure: { type: "boolean", description: "false when one still cannot tell (a change of state over time, a tiny or dark subject)" } } };
const CHEAP_SYSTEM = `${SYSTEM}\nYou get ONE frame from the middle of the shot (not three). Judge what it shows. Set sure = false when one frame cannot settle it (a change that needs before/after, a subject too small or too dark to tell); the shot then goes to a stronger judge.`;
export async function judgeCheap({ dir, job, which, apiKey, capLeft = Infinity }) {
  const client = new Anthropic({ apiKey });
  const out = path.join(dir, "judge");
  fs.mkdirSync(out, { recursive: true });
  const rows = [], unsure = [];
  let usd = 0, tin = 0, tout = 0;
  for (const k of which) {
    const s = job.shots[k], f2 = path.join(out, `s${k + 1}_mid.jpg`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", ((s.t0 + s.t1) / 2).toFixed(3), "-i", path.join(dir, "video.mp4"), "-frames:v", "1", "-vf", "scale=360:640", "-q:v", "4", f2]);
    const text = `Shot ${k + 1} of ${job.shots.length} (${(s.t1 - s.t0).toFixed(2)} s, ${s.size}, lighting: ${s.light}).\nNarration: "${s.words}"\nStoryboard: "${s.visual}"\nOne frame: the middle of the shot.`;
    let v = null, err = null;
    try {
      const r = await client.messages.create({ model: CHEAP_MODEL, max_tokens: 1500, system: CHEAP_SYSTEM, output_config: { format: { type: "json_schema", schema: CHEAP_SCHEMA } },
        messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: fs.readFileSync(f2).toString("base64") } }, { type: "text", text }] }] });
      v = JSON.parse(r.content.find((b) => b.type === "text").text);
      usd += r.usage.input_tokens * CHEAP_PRICE.in + r.usage.output_tokens * CHEAP_PRICE.out; tin += r.usage.input_tokens; tout += r.usage.output_tokens;
    } catch (e) { err = String(e.message ?? e).slice(0, 300); }
    if (err || !v.sure) { unsure.push(k); continue; }
    const pass = v.event_visible && (!v.character_on_screen || v.alive);
    rows.push({ shot: k + 1, words: s.words, visual: s.visual, pass, judge: CHEAP_MODEL, ...v });
    console.log(`${pass ? "PASS" : "FAIL"} s${k + 1} (haiku) | ${v.event_reason}${v.character_on_screen && !v.alive ? ` | ${v.alive_reason}` : ""}`);
  }
  const cheap = { usd: +usd.toFixed(4), usage: { in: tin, out: tout }, shots: which.length, unsure: unsure.length };
  let opus = { rows: [], usd: 0, usage: { in: 0, out: 0 } };
  if (unsure.length) opus = await judgeShots({ dir, job, which: unsure, apiKey, capLeft: capLeft - usd });
  for (const r of opus.rows) rows.push({ ...r, judge: JUDGE_MODEL });
  rows.sort((a, b) => a.shot - b.shot);
  return { rows, cheap, opus: { usd: opus.usd, usage: opus.usage, shots: unsure.length }, usd: +(usd + opus.usd).toFixed(4) };
}

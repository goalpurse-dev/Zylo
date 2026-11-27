// CHECK 8: THE STORY JUDGE (owner 2026-11-25). A fresh judge per shot (one Claude call, no history, it never saw the
// build) gets the shot's narration, the storyboard "visual" and 3 frames (start / middle / end) of the finished video,
// and fails the shot when the described event does not visibly happen, or when a character on screen does not look
// alive (frozen, no change across the frames). PAID: ~$0.01-0.02 a shot (Claude Opus 5.5, 3 small images).
//   node scripts/threejsEngine/checks/judge.mjs <clip dir> [--yes]      (without --yes: prints the price estimate only)
// Writes <clip dir>/judge.json and <clip dir>/judge/s<N>_<k>.jpg.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import Anthropic from "@anthropic-ai/sdk";

const DIR = path.resolve(process.argv[2]);
const YES = process.argv.includes("--yes");
const job = JSON.parse(fs.readFileSync(path.join(DIR, "job.json"), "utf8"));
const MODEL = "claude-opus-5-5", PRICE = { in: 4 / 1e6, out: 20 / 1e6 };
const keyLine = fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8").split(/\r?\n/).find((l) => l.startsWith("ANTHROPIC_API_KEY="));
const SYSTEM = `You are a strict film-continuity judge for short vertical story videos made of blocky 3D characters.
You get ONE shot: its narration (what the voice says during it), the storyboard line (what the picture must show) and
three frames from the start, middle and end of the shot, in order. Judge only what is visible in the frames; do not
assume anything happens between frames unless the frames show the change.
1. event: does the picture visibly show what the storyboard line and the narration describe (the action, the object,
   the change of state such as a light going out, the place, who is there)? A change of state must be visible as a
   difference between the frames or as a clearly finished state. Answer false if the main described event is missing.
2. alive: if a character is on screen, does it look alive rather than a frozen statue (a pose, head or expression that
   differs across the frames, or a clear gesture or expression that fits the words)? If no character is on screen,
   applies = false.
Be brief and concrete in the reasons (one sentence each).`;
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["event_visible", "event_reason", "character_on_screen", "alive", "alive_reason"],
  properties: {
    event_visible: { type: "boolean" }, event_reason: { type: "string" },
    character_on_screen: { type: "boolean" }, alive: { type: "boolean" }, alive_reason: { type: "string" },
  },
};

const out = path.join(DIR, "judge");
fs.mkdirSync(out, { recursive: true });
const est = job.shots.length * (3 * 320 + 700) * PRICE.in + job.shots.length * 400 * PRICE.out;
console.log(`${job.shots.length} shots, ${MODEL}; estimate ~$${est.toFixed(3)}`);
if (!YES) { console.log("dry run: add --yes to run the judge (paid)"); process.exit(0); }
const client = new Anthropic({ apiKey: keyLine.slice("ANTHROPIC_API_KEY=".length).trim().replace(/^["']|["']$/g, "") });
const rows = [];
let spent = 0;
for (const [k, s] of job.shots.entries()) {
  const imgs = [0.12, 0.5, 0.9].map((f, j) => {
    const t = s.t0 + (s.t1 - s.t0) * f, f2 = path.join(out, `s${k + 1}_${j + 1}.jpg`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(3), "-i", path.join(DIR, "video.mp4"), "-frames:v", "1", "-vf", "scale=360:640", "-q:v", "4", f2]);
    return { type: "image", source: { type: "base64", media_type: "image/jpeg", data: fs.readFileSync(f2).toString("base64") } };
  });
  const text = `Shot ${k + 1} of ${job.shots.length} (${(s.t1 - s.t0).toFixed(2)} s, ${s.size}${s.angle ? `, ${s.angle} angle` : ""}, lighting: ${s.light}).\nNarration: "${s.words}"\nStoryboard: "${s.visual}"\nFrames: start, middle, end.`;
  let r, verdict, err = null;
  try {
    r = await client.beta.messages.create({
      model: MODEL, max_tokens: 4000, system: SYSTEM,
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: [...imgs, { type: "text", text }] }],
    });
    if (r.stop_reason === "refusal") throw new Error(`refusal: ${r.stop_details?.category ?? "?"}`);
    const tb = r.content.find((b) => b.type === "text");
    verdict = JSON.parse(tb.text);
    spent += r.usage.input_tokens * PRICE.in + r.usage.output_tokens * PRICE.out;
  } catch (e) {
    if (e instanceof Anthropic.APIError) err = `API ${e.status}: ${e.message}`.slice(0, 300); else err = String(e.message ?? e).slice(0, 300);
  }
  const pass = !err && verdict.event_visible && (!verdict.character_on_screen || verdict.alive);
  rows.push({ shot: k + 1, words: s.words, visual: s.visual, pass, ...(verdict ?? {}), error: err, usage: r?.usage ? { in: r.usage.input_tokens, out: r.usage.output_tokens } : null });
  console.log(`${pass ? "PASS" : "FAIL"} s${k + 1} event:${verdict?.event_visible} alive:${verdict?.character_on_screen ? verdict.alive : "-"} | ${verdict?.event_reason ?? err}${verdict?.character_on_screen ? ` | ${verdict.alive_reason}` : ""}`);
}
const res = { pass: rows.every((x) => x.pass), model: MODEL, spentUsd: +spent.toFixed(4), passed: `${rows.filter((x) => x.pass).length}/${rows.length}`, rows };
fs.writeFileSync(path.join(DIR, "judge.json"), JSON.stringify(res, null, 1));
console.log(`judge: ${res.passed} shots pass, spent $${res.spentUsd}`);

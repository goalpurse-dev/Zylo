// RECREATE BENCHMARK: the judge. A fresh Claude call per shot (no history, it never saw the build) gets the shot's
// sheet (the reference's first / middle / last frame above ours at the same frames), the narration and the
// reference's description, and scores framing, camera move, set, characters, lighting and timing out of 10, with a
// numbered fix list (frame numbers). PAID: ~$0.015 a shot. A hard cap on the TOTAL spend across rounds (spend.json).
//   node scripts/threejsEngine/recreate/judge.mjs <part dir> <round> [--cap 1.00] [--yes]
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";

const argv = process.argv.slice(2), has = (k) => argv.includes(`--${k}`), arg = (k, d = null) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const [partDir, round] = argv.filter((a, i) => !a.startsWith("--") && !(i && argv[i - 1] === "--cap"));
const P = path.resolve(partDir), R = path.join(P, round), CAP = Number(arg("cap", 1.0));
const job = JSON.parse(fs.readFileSync(path.join(P, "job.json"), "utf8"));
const REC = path.resolve(P, "..");
const spendFile = path.join(REC, "judge_spend.json");
const spend = fs.existsSync(spendFile) ? JSON.parse(fs.readFileSync(spendFile, "utf8")) : { totalUsd: 0, runs: [] };
const MODEL = "claude-opus-5-5", PRICE = { in: 4 / 1e6, out: 20 / 1e6 }, PER_SHOT_WORST = 0.026;   // measured: at most $0.019 a shot over 3 rounds
const SYSTEM = `You judge a private recreation test. Each image has two rows: the top row is the REFERENCE shot (first, middle and last frame), the bottom row is OUR recreation of the same shot at the same frames. Score how closely OURS matches the REFERENCE, each 0-10 (10 = indistinguishable in that aspect):
- framing: what is in frame, where, how big (subject size and position, horizon, angle)
- camera_move: the camera's motion across the three frames (direction, speed, roll), as far as three frames show it
- set: the place and its pieces (buildings, plaza, street, props, on-screen text)
- characters: who is there, how they look, what they do, their size
- lighting: time of day, sun, sky, colour, haze, contrast
- timing: whether each moment (the start, middle and end frame) shows the same beat as the reference at that frame
Then give 1-5 numbered fixes, most important first, concrete (what to move, add, change; mention the frame number). Be strict and brief.`;
const SCHEMA = { type: "object", additionalProperties: false, required: ["framing", "camera_move", "set", "characters", "lighting", "timing", "fixes"],
  properties: { framing: { type: "integer" }, camera_move: { type: "integer" }, set: { type: "integer" }, characters: { type: "integer" }, lighting: { type: "integer" }, timing: { type: "integer" }, fixes: { type: "array", items: { type: "string" } } } };
const shots = job.shots.map((s) => s.ref);
const est = shots.length * PER_SHOT_WORST;
console.log(`${shots.length} shots, worst case $${est.toFixed(2)}; spent so far $${spend.totalUsd.toFixed(4)} of the $${CAP} cap`);
if (spend.totalUsd + est > CAP) { console.log("REFUSED: this round could pass the cap"); process.exit(1); }
if (!has("yes")) { console.log("dry run: add --yes"); process.exit(0); }
const key = fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8").split(/\r?\n/).find((l) => l.startsWith("ANTHROPIC_API_KEY=")).slice(18).trim().replace(/^["']|["']$/g, "");
const client = new Anthropic({ apiKey: key });
const REF = JSON.parse(fs.readFileSync(path.join(REC, "shotlist_ref.json"), "utf8"));
const rows = [];
let spent = 0;
for (const n of shots) {
  const sheet = path.join(R, "sheets", `s${String(n).padStart(2, "0")}.jpg`), sc = REF.scenes[n - 1];
  let v = null, err = null, u = null;
  try {
    const r = await client.beta.messages.create({
      model: MODEL, max_tokens: 3000, system: SYSTEM, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: fs.readFileSync(sheet).toString("base64") } },
        { type: "text", text: `Shot ${n} (frames ${sc.f0}-${sc.f1 - 1}, ${sc.seconds} s). Narration: "${sc.narration}". Reference shows: ${sc.visual}. Measured camera: ${sc.camera}.` }] }],
    });
    if (r.stop_reason === "refusal") throw new Error("refusal");
    v = JSON.parse(r.content.find((b) => b.type === "text").text); u = r.usage;
    spent += u.input_tokens * PRICE.in + u.output_tokens * PRICE.out;
  } catch (e) { err = String(e.message ?? e).slice(0, 200); }
  const avg = v ? +((v.framing + v.camera_move + v.set + v.characters + v.lighting + v.timing) / 6).toFixed(1) : null;
  rows.push({ shot: n, avg, ...(v ?? {}), error: err });
  console.log(`s${n}: ${avg ?? "ERR"} (frame ${v?.framing} cam ${v?.camera_move} set ${v?.set} char ${v?.characters} light ${v?.lighting} time ${v?.timing}) | ${(v?.fixes ?? [err]).slice(0, 2).join(" / ").slice(0, 200)}`);
}
const mean = +(rows.filter((r) => r.avg != null).reduce((a, r) => a + r.avg, 0) / Math.max(1, rows.filter((r) => r.avg != null).length)).toFixed(2);
spend.totalUsd = +(spend.totalUsd + spent).toFixed(4); spend.runs.push({ round, spent: +spent.toFixed(4), mean, at: new Date().toISOString() });
fs.writeFileSync(spendFile, JSON.stringify(spend, null, 1));
fs.writeFileSync(path.join(R, "judge.json"), JSON.stringify({ round, mean, spentUsd: +spent.toFixed(4), rows }, null, 1));
console.log(`round ${round}: mean ${mean}/10, spent $${spent.toFixed(4)} (total $${spend.totalUsd})`);

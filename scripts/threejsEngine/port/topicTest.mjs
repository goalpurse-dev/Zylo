// THE REAL TEST (owner 2026-11-27): 20 In This Town topics, hands-off, with no changes between runs. Each topic: the
// writer (storyV2 from the outline) -> the plan -> the stills through the framing gate + the AI look -> the verdict
// (shippable / refused / shipped but weak, with the reason in one line). One contact sheet per topic in
// reference/blocky-worlds/threejs/orders/t20_<pass>/sheets, the table in table.md + table.json. Paid: the writer + the
// planner + up to 10 Haiku looks per topic; it stops when the pass spends more than --cap dollars.
//   node scripts/threejsEngine/port/topicTest.mjs --topics <topics.json> --pass a [--cap 3.9] [--reuse-scripts <pass>]
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const TOPICS = JSON.parse(fs.readFileSync(arg("topics"), "utf8")), PASS = arg("pass", "a"), CAP = Number(arg("cap", 3.9)), REUSE = arg("reuse-scripts", null);
const OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", `t20_${PASS}`);
fs.mkdirSync(path.join(OUT, "sheets"), { recursive: true });
const env = { ...process.env, ...Object.fromEntries(fs.readFileSync(process.env.ZYVO_ENV_FILE ?? path.resolve(ROOT, "..", "Zylo", ".env.local"), "utf8").split(/\r?\n/).map((l) => l.match(/^\s*(ANTHROPIC_API_KEY)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")])) };
delete env.THREEJS_POD;
const run = (args, logF) => new Promise((res) => { const p = spawn(process.execPath, args, { cwd: ROOT, env }); const w = fs.createWriteStream(logF, { flags: "a" }); p.stdout.pipe(w); p.stderr.pipe(w); p.on("close", (c) => { w.end(); res(c); }); });
const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const rows = [], tableF = path.join(OUT, "table.json");
let spent = 0;
for (const T of TOPICS) {
  if (spent > CAP) { rows.push({ slug: T.slug, title: T.title, verdict: "not run", why: `the pass cap ($${CAP}) was reached` }); continue; }
  const D = path.join(OUT, T.slug); fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(path.join(D, "voice"), { recursive: true });
  if (REUSE) { const src = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", `t20_${REUSE}`, T.slug, "script.json"); if (fs.existsSync(src)) fs.copyFileSync(src, path.join(D, "script.json")); }
  fs.writeFileSync(path.join(D, "outline.txt"), T.outline);
  const t0 = Date.now(), log = path.join(D, "test.log");
  const a = await run([path.join(ROOT, "scripts/threejsEngine/port/storyV2.mjs"), "--name", T.slug, "--out", D, "--outline-file", path.join(D, "outline.txt"), "--cap", "0.4", "--yes"], log);
  const calls = J(path.join(D, "calls.json"), []), planUsd = calls.reduce((s, c) => s + (Number(c.usd) || 0), 0);
  let verdict, why, R = null, aiUsd = 0;
  if (a === 0 && fs.existsSync(path.join(D, "script.json"))) {
    // the voice's timing for the planner's lines (a real order has the narrator's words; ~3.95 words a second)
    const S = J(path.join(D, "script.json")), W = []; let t = 0.3; for (const l of S.lines) for (const w of String(l.text).split(/\s+/).filter(Boolean)) { W.push({ word: w, start: t, end: t + 0.2 }); t += 1 / 3.95; }
    fs.writeFileSync(path.join(D, "voice", "words.json"), JSON.stringify(W));
    await run([path.join(ROOT, "scripts/threejsEngine/port/renderV2.mjs"), "--dir", D, "--ai", "5", "--yes"], log);
    R = J(path.join(D, "render_result.json")); aiUsd = Number(R?.aiUsd) || 0;
  }
  spent += planUsd + aiUsd;
  const reps = R?.repairs ?? [], fb = reps.filter((x) => x.step === "safe shot"), faces = fb.filter((x) => /face/.test(x.now)).length;
  const first = J(path.join(D, "stills_first.json"), []), firstFails = first.filter((x) => !x.ok).map((x) => (x.fails ?? [])[0] ?? "?");
  if (!R) { verdict = "refused"; why = `the plan failed: ${(fs.readFileSync(log, "utf8").match(/(FINAL REFUSED[^\n]*|Error[^\n]*)/) ?? ["no plan"])[0].slice(0, 140)}`; }
  else if (R.refused) { verdict = "refused"; why = R.refusedWhy ?? "refused"; }
  else if (fb.length >= 3 || faces >= 2 || (R.freeChecksLeft ?? 0) > 3 || first.filter((x) => x.ok).length < 0.75 * (R.rows ?? 1)) { verdict = "shipped but weak"; why = `${fb.length} fallback(s) (${faces} face), ${first.filter((x) => x.ok).length}/${R.rows} first pass, ${R.freeChecksLeft ?? 0} plan check(s) left`; }
  else { verdict = "shippable"; why = `${first.filter((x) => x.ok).length}/${R.rows} first pass, ${fb.length} fallback(s)`; }
  if (fs.existsSync(path.join(D, "contact_sheet.jpg"))) fs.copyFileSync(path.join(D, "contact_sheet.jpg"), path.join(OUT, "sheets", `${T.slug}_${String(T.title).replace(/[^a-z0-9]+/gi, "_").slice(0, 30)}.jpg`));
  const plan = J(path.join(D, "plan.json"), {}), times = [...new Set((plan.scenes ?? []).map((s) => s.time))];
  rows.push({ slug: T.slug, source: T.source, title: T.title, verdict, why, shots: R?.rows ?? 0, firstPass: first.filter((x) => x.ok).length, fallbacks: fb.length, faces, places: [plan.town, ...(plan.side_sets ?? [])].filter(Boolean), times, usd: +(planUsd + aiUsd).toFixed(3), secs: Math.round((Date.now() - t0) / 1000), firstFails, gaps: R?.gaps ?? [] });
  fs.writeFileSync(tableF, JSON.stringify({ pass: PASS, spent: +spent.toFixed(3), rows }, null, 1));
  console.log(`${T.slug} ${verdict}: ${why} ($${(planUsd + aiUsd).toFixed(3)}, total $${spent.toFixed(2)})`);
}
const md = [`# In This Town, 20 topics, pass ${PASS}`, "", `Spent: $${spent.toFixed(2)}. Shippable ${rows.filter((r) => r.verdict === "shippable").length}, weak ${rows.filter((r) => r.verdict === "shipped but weak").length}, refused ${rows.filter((r) => r.verdict === "refused").length}.`, "",
  "| # | Topic | Source | Verdict | Reason | Shots | First pass | Fallbacks | Places | Time |", "|---|---|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.slug} | ${String(r.title).replace(/\|/g, "/").slice(0, 40)} | ${r.source ?? ""} | ${r.verdict} | ${String(r.why).replace(/\|/g, "/").slice(0, 110)} | ${r.shots ?? ""} | ${r.firstPass ?? ""} | ${r.fallbacks ?? ""} | ${(r.places ?? []).join(", ")} | ${(r.times ?? []).join(", ")} |`)].join("\n");
fs.writeFileSync(path.join(OUT, "table.md"), md);
console.log(`done: $${spent.toFixed(2)}`);

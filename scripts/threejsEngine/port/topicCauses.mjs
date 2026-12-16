// THE 20-TOPIC TEST'S CAUSES (owner 2026-11-28): every first-try shot failure and every fallback of a pass, sorted into
// causes, counted by topics hit and shots explained. Read-only.
//   node scripts/threejsEngine/port/topicCauses.mjs --pass a   -> orders/t20_<pass>/causes.json + causes.md
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const PASS = arg("pass", "a"), OUT = path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", `t20_${PASS}`);
const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
export function causeOf(why) {
  const w = String(why ?? "");
  if (/render error/.test(w)) return "render error";
  if (/cannot be drawn/.test(w)) return "a story thing has no recipe (cannot be drawn)";
  if (/cannot be indoors|stands in the road lane/.test(w)) return "a thing where it cannot be";
  if (/head_cut|legs_only/.test(w)) return "framing: head cut";
  if (/out_of_frame/.test(w)) return "framing: person out of frame";
  if (/small for a|: small \(/.test(w)) return "framing: person too small";
  if (/blocked|chest_hidden/.test(w)) return "blocked: something between the lens and a person";
  if (/frame: empty/.test(w)) return "frame: empty wall / void";
  if (/filled by|fills .* of the picture/.test(w)) return "frame: filled by one thing (too close)";
  if (/^dark|dark:/.test(w)) return "too dark";
  if (/blown/.test(w)) return "blown out";
  if (/object .*: not visible/.test(w)) return "a story thing not visible";
  if (/too small to read/.test(w)) return "a story thing too small to read";
  if (/crowd: only/.test(w)) return "crowd: too few in the picture";
  if (/entity|creature/.test(w)) return "the creature not in the shot / too small";
  if (/AI look/.test(w)) return "AI look: the action does not read";
  if (/plan check/.test(w)) return "a plan check left over";
  if (/camera: inside/.test(w)) return "camera inside a solid";
  return `other: ${w.slice(0, 50)}`;
}
const T = J(path.join(OUT, "table.json"), { rows: [] }), causes = new Map(), where = new Map();
for (const r of T.rows) {
  const D = path.join(OUT, r.slug), rows = J(path.join(D, "rows.json"), []), plan = J(path.join(D, "plan.json"), {}), first = J(path.join(D, "stills_first.json"), []), R = J(path.join(D, "render_result.json"), {});
  const timeOf = (line) => (plan.scenes ?? []).find((s) => (s.lines ?? []).includes(line))?.time ?? "?";
  const seen = new Set();
  const note = (why, i, kind) => {
    const c = causeOf(why), x = causes.get(c) ?? { topics: new Set(), shots: 0, fallbacks: 0, examples: [] };
    if (kind === "shot") x.shots++; else x.fallbacks++;
    x.topics.add(r.slug); if (x.examples.length < 4) x.examples.push(`${r.slug} #${i + 1}: ${String(why).slice(0, 90)}`); causes.set(c, x);
    const w = rows[i] ?? {}, cam = w.stage ? `stage ${w.stage.recipe}/${w.stage.cam}` : `${w.place}/${w.cam}`, k = `${c} | ${cam} | ${timeOf(w.line)}`;
    if (kind === "shot") { const y = where.get(k) ?? { topics: new Set(), n: 0 }; y.n++; y.topics.add(r.slug); where.set(k, y); }
    seen.add(i);
  };
  for (const x of first) if (!x.ok) note((x.fails ?? [])[0], x.n - 1, "shot");
  for (const x of R.repairs ?? []) if (x.step === "safe shot") note(x.was, x.row - 1, "fallback");
  if (!R.rows) note(r.why, 0, "fallback");
}
const list = [...causes.entries()].map(([c, x]) => ({ cause: c, topics: x.topics.size, shots: x.shots, fallbacks: x.fallbacks, examples: x.examples })).sort((a, b) => b.topics - a.topics || b.shots - a.shots);
const spots = [...where.entries()].map(([k, y]) => ({ where: k, topics: y.topics.size, shots: y.n })).filter((x) => x.topics >= 2).sort((a, b) => b.shots - a.shots).slice(0, 40);
fs.writeFileSync(path.join(OUT, "causes.json"), JSON.stringify({ pass: PASS, causes: list, cameras: spots }, null, 1));
const md = [`# Pass ${PASS}: failure causes`, "", "| Cause | Topics hit | Failed first-try shots | Fallbacks it caused |", "|---|---|---|---|", ...list.map((x) => `| ${x.cause} | ${x.topics} | ${x.shots} | ${x.fallbacks} |`), "", "## Where (cause | camera or recipe | time), 2+ topics", "", ...spots.map((x) => `- ${x.where}: ${x.shots} shots in ${x.topics} topics`)].join("\n");
fs.writeFileSync(path.join(OUT, "causes.md"), md);
console.log(md);

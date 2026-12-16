// LEARN FROM ORDERS (owner 2026-11-27): what a refused or weak order was MISSING, read from its own files (no engine
// change): a PART (a thing that could not be drawn or built), an ACTION that did not read, a PLACE CAMERA that failed,
// a THING the lines name that the shots never showed, a MOMENT with no staging. One record per gap; the worker uploads
// them per run (threejs-gaps/<day>/<runId>.json) and tools/gapReport.mjs ranks the week's top 10.
import fs from "node:fs";
import path from "node:path";

const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9 _/-]/g, "").trim();
/** a run folder -> { verdict, gaps: [{ kind, what, why }] } */
export function gapsOf(D) {
  const objects = J(path.join(D, "objects.json"), []), R = J(path.join(D, "render_result.json")), checks = J(path.join(D, "checks.json"), { problems: [] });
  const rows = J(path.join(D, "rows.json"), []), plan = J(path.join(D, "plan.json"), {}), log = fs.existsSync(path.join(D, "run.log")) ? fs.readFileSync(path.join(D, "run.log"), "utf8") : "";
  const sceneOf = (line) => (plan.scenes ?? []).find((s) => (s.lines ?? []).includes(line));
  const out = [], add = (kind, what, why) => { what = norm(what); if (what && !out.some((g) => g.kind === kind && g.what === what)) out.push({ kind, what, why: String(why ?? "").slice(0, 160) }); };
  for (const o of objects) {
    if (o.build_failed) add("part", o.name ?? o.id, "could not be built twice");
    if (o.resolve === "rewrite" && o.kind !== "person") add("part", o.name ?? o.id, "the line was rewritten: it could not be shown");
  }
  const m = log.match(/MAIN_THING_MISSING: the main thing \S+ \(([^)]+)\)/); if (m) add("part", m[1], "the story's main thing could not be shown");
  for (const l of log.split("\n")) { const c = l.match(/the story thing (\S+) cannot be drawn/); if (c) add("part", c[1], "no recipe to draw it"); }
  for (const p of checks.problems ?? []) { const s = String(p).match(/show the story object \S+ \(([^)]+)\)/); if (s) add("thing", s[1], "a line names it, no shot showed it"); }
  for (const a of R?.ai ?? []) if (a.shows === false) add("action", (a.act ?? []).join("/"), String(a.why ?? "").slice(0, 120));
  for (const t of [...(R?.repairs ?? []).map((x) => x.was), ...(R?.keptFailing ?? []), ...(R?.fails ?? [])]) { const c = String(t ?? "").match(/the story thing (\S+) cannot be drawn/); if (c) add("part", c[1], "no Three.js recipe to draw it"); }
  for (const x of R?.repairs ?? []) {
    if (x.step !== "safe shot") continue;
    const r = rows[x.row - 1] ?? {}, cam = r.stage ? `${r.stage.recipe}/${r.stage.cam}` : `${r.place}/${r.cam}`, t = sceneOf(r.line)?.time ?? "";
    const why = String(x.was ?? ""), cat = /blocked|chest_hidden/.test(why) ? "blocked" : /head_cut|legs_only|out_of_frame/.test(why) ? "framing" : /small/.test(why) ? "too small" : /dark/.test(why) ? "too dark" : /AI look/.test(why) ? "action unread" : /not visible/.test(why) ? "thing not visible" : /crowd/.test(why) ? "crowd" : /fills|filled/.test(why) ? "too close" : "other";
    add("camera", `${cam} (${cat}${t ? `, ${t}` : ""})`, why);
  }
  const verdict = !R ? "refused" : R.refused ? "refused" : "ok";
  return { verdict, refusedWhy: R?.refusedWhy ?? null, gaps: out };
}

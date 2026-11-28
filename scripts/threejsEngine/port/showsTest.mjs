// DOES THE STORY SHOW WHAT IT IS ABOUT? (owner 2026-11-28, free, reads a finished topic folder): the lines that name a
// creature / animal / thing / place, and how many of them have it in one of their final shots, a stand-in counting as
// missing (an animal drawn as a monster, a bakery filmed in the plaza, a place mapped to a catalogue place of another
// kind); the main thing's passing shots against a third of the shots.
//   node scripts/threejsEngine/port/showsTest.mjs <dir> [<dir> ...]
import fs from "node:fs";
import path from "node:path";
import { animalOf } from "./animals.mjs";
import { placeTypeOf } from "./placeTypes.mjs";

const J = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
export function shows(D) {
  const script = J(path.join(D, "script.json")), objects = J(path.join(D, "objects.json"), []), plan = J(path.join(D, "plan.json"), { cast: [] }), rows = J(path.join(D, "rows_final.json")) ?? J(path.join(D, "rows.json"), []), R = J(path.join(D, "render_result.json"), {});
  if (!script || !rows?.length) return null;
  const st = J(path.join(D, "stills_final.json")) ?? null;
  const T = objects.filter((o) => !o.build_failed && !["rewrite", "partof"].includes(o.resolve) && ["object", "worn", "creature", "place"].includes(o.kind) && !(o.resolve === "catalogue" && /^(night|morning|day|dusk|golden|storm|fog|snow|rain|wind)$/.test(o.catalogue_id ?? "")));
  const words = (o) => [...new Set([...(o.words ?? []), ...(o.animal ? [o.animal] : [])].map((w) => String(w).toLowerCase().replace(/[^a-z0-9' -]/g, "").trim()).filter((w) => w.length > 2))];
  const names = (t, o) => { const ws = words(o); return ws.length && new RegExp(`\\b(${ws.join("|")})(s|es)?\\b`).test(t); };
  // a stand-in: an animal that is not an animal model / build; a typed place mapped to a place of another kind
  const standIn = (o) => {
    if (o.kind === "creature" && animalOf(o.name)) return "an animal drawn as a creature";
    if (o.kind === "place") { const P = placeTypeOf(o.name); if (P && o.resolve === "catalogue" && !P.accept.includes(o.catalogue_id)) return `a ${P.id} filmed in ${o.catalogue_id}`; }
    return null;
  };
  const cast = (o) => plan.cast.find((c) => c.id === o.id || c.library === o.id || c.library === o.catalogue_id);
  const has = (r, o) => o.kind === "place" ? r.place === o.id || (o.resolve === "catalogue" && r.place === o.catalogue_id) : (r.objects ?? []).some((x) => x.id === o.id) || (o.kind === "creature" && !!cast(o) && r.entity?.id === cast(o).id);
  let named = 0, shown = 0; const missing = [];
  script.lines.forEach((l, i) => {
    const t = ` ${String(l.text).replace(/\b[A-Z][A-Z']+\b/g, " ").toLowerCase()} `, want = T.filter((o) => names(t, o)); if (!want.length) return;
    named++;
    const rs = rows.filter((r) => r.line === i + 1), miss = want.filter((o) => standIn(o) || !rs.some((r) => has(r, o)));
    if (!miss.length) shown++; else missing.push(`line ${i + 1}: ${miss.map((o) => `${o.name}${standIn(o) ? ` (${standIn(o)})` : ""}`).join(", ")}`);
  });
  const main = objects.find((o) => o.main);
  return { named, shown, missing, main: main ? { id: main.id, standIn: standIn(main), shown: R.mainObject?.shown ?? null, wanted: R.mainObject?.wanted ?? Math.ceil(rows.length / 3) } : null, mainOk: !!main && !standIn(main) && (R.mainObject?.shown ?? 0) >= (R.mainObject?.wanted ?? 1), verdict: R.refused ? "refused" : R.storyPass ? "renders" : "?", why: R.refusedWhy ?? null, fallbacks: rows.filter((r) => r._safe).length, pass: R.stillsPass, rows: R.rows };
}
if (process.argv[1]?.endsWith("showsTest.mjs")) for (const d of process.argv.slice(2)) { const s = shows(d); console.log(path.basename(d), s ? `${s.shown}/${s.named} naming lines shown; main ${s.main?.id} ${s.main?.shown}/${s.main?.wanted}${s.main?.standIn ? ` (${s.main.standIn})` : ""} ${s.mainOk ? "OK" : "NOT SHOWN"}; ${s.verdict}${s.why ? ` (${s.why})` : ""}` : "no result"); }

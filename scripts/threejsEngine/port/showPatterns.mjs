// SHOW-PATTERNS (owner 2026-11-28): "when a customer's story says something, the engine already has a tested way to show
// it". From each reference video (the /reference skill) we keep, per KIND OF LINE, what was in the frame (who, which
// thing, what place, doing what), where the camera was and how it moved, and how long the shot lasted. The planner gets
// the most common patterns for each of the script's lines (with OUR characters, parts and places). Never a creator's
// character, design, text or plot: only the generic layout.
//   learned/show_patterns.json = { kinds: { <kind>: { patterns: [ { sig, size, move, camera, who, thing, place, doing, seconds, n, videos } ] } } }
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const PATTERNS_F = path.join(ROOT, "reference", "blocky-worlds", "threejs", "learned", "show_patterns.json");
// the kinds of line (the owner's list first), with the words that mark them (first match wins, in this order)
export const LINE_KINDS = [
  ["creature_appears", "a creature appears", /\b(monster|creature|something (was|is|stood|came|moved)|eyes (in|from|opened)|a (tall|huge|dark) (shape|figure)|shadow (moved|grew)|it (was|came) (out|back)|ghost|giant)\b/],
  ["someone_hides", "someone hides", /\b(hide|hid|hides|hiding|ducked|crouched|under the (bed|table|covers)|behind the (door|curtain|tree|car|couch))\b/],
  ["grows_changes", "something grows or changes", /\b(grew|grows|growing|turned into|turns into|changed|changes|became|becomes|shrank|melted|started to glow|began to glow|got bigger|got smaller|transformed)\b/],
  ["thing_arrives", "a thing arrives", /\b(arrive[sd]?|arriving|pulled up|showed up|shows up|rolled in|landed|was delivered|came down the street|comes down the street|appeared (at|on|in) (the|my) (door|street|yard|window))\b/],
  ["rule_broken", "a rule gets broken", /\b(broke the rule|broke it|breaks the rule|forgot to|ignored|ignores|disobey\w*|didn'?t (listen|stop|follow)|refused|i did it anyway|anyway|against the rule)\b/],
  ["everyone_reacts", "everyone reacts to something", /\b(everyone|everybody|the whole (town|street|class|school)|all the (people|kids|neighbou?rs|adults|animals)|every (animal|kid|neighbou?r|person)|the crowd|people)\b.*\b(stare[sd]?|gasp\w*|scream\w*|cheer\w*|laugh\w*|ran|run|froze|freeze|turned|look\w*|point\w*|clap\w*|wave[sd]?|march\w*|stop\w*)\b/],
  ["does_job", "someone does their job", /\b(works?|working|job|bakes?|baking|sells?|selling|delivers?|delivering|teaches|teaching|fixes|fixing|cooks?|cooking|serves?|serving|cleans?|cleaning|scrubs?|carries|carrying|sweeps?|guards?|patrols?|plants?|feeds?|milks?|drives? the|shift|boss|orders)\b/],
  ["rule_stated", "the town's rule is said", /\b(in this town|every (morning|night|day|year|time)|never|always|nobody (can|is allowed)|you can'?t|you must|only (the|people|ribbons|kids))\b/],
  ["talk", "someone talks", /\b(said|says|asked|asks|told|tells|whispered|shouted|yelled|answered)\b|^"|\?$/],
];
export const KIND_LABEL = Object.fromEntries(LINE_KINDS.map(([k, l]) => [k, l]));
/** the kind of a line (or "other") */
export function lineKind(text) {
  const t = ` ${String(text ?? "").toLowerCase()} `;
  if (/^ in this town\b/.test(t)) return "rule_stated";   // the opening rule line, whatever it is about
  for (const [k, , re] of LINE_KINDS) if (re.test(t)) return k;
  return "other";
}
const J = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
export const loadPatterns = () => J(PATTERNS_F, { kinds: {} });
/** add one video's patterns (the skill's free "patterns" stage); same signature = one pattern seen more often */
export function addPatterns(list, video) {
  const all = loadPatterns();
  for (const p of list) {
    const K = (all.kinds[p.kind] ??= { label: KIND_LABEL[p.kind] ?? p.kind, patterns: [] });
    const sig = [p.size, p.move, p.who.join("+") || "none", p.thing ? "thing" : "-", p.placeKind].join("|");
    let q = K.patterns.find((x) => x.sig === sig);
    if (!q) K.patterns.push((q = { sig, size: p.size, move: p.move, camera: p.camera, who: p.who, thing: p.thing, place: p.placeKind, doing: [], seconds: [], n: 0, videos: [] }));
    q.n++; if (!q.videos.includes(video)) q.videos.push(video);
    if (p.doing && q.doing.length < 4 && !q.doing.includes(p.doing)) q.doing.push(p.doing);
    if (p.seconds > 0) q.seconds = [...q.seconds, +p.seconds.toFixed(2)].slice(-12);
  }
  for (const K of Object.values(all.kinds)) K.patterns.sort((a, b) => b.videos.length - a.videos.length || b.n - a.n);
  all.updated = new Date().toISOString();
  fs.mkdirSync(path.dirname(PATTERNS_F), { recursive: true }); fs.writeFileSync(PATTERNS_F, JSON.stringify(all, null, 1));
  return all;
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const WHO = { hero: "the main kid", other: "another person", two: "two people", crowd: "a crowd (6+)", animal: "the animal(s)", creature: "the creature", none: "nobody" };
/** the planner's text: for each line of the script with a kind that has patterns, the top 2 (seen in the most videos) */
export function patternText(lines) {
  const P = loadPatterns(); if (!Object.keys(P.kinds ?? {}).length) return "";
  const out = [];
  lines.forEach((l, i) => {
    const k = lineKind(l.text ?? l), K = P.kinds[k]; if (k === "other" || !K?.patterns?.length) return;
    const top = K.patterns.slice(0, 2).map((q) => `${q.size}${q.move !== "locked" ? ` (${q.move})` : ""}: ${q.who.map((w) => WHO[w] ?? w).join(" + ") || "nobody"}${q.thing ? " + the thing the line names" : ""}${q.place ? ` in ${q.place.replace(/_/g, " ")}` : ""}; ~${(med(q.seconds) ?? 1.8).toFixed(1)} s (seen in ${q.videos.length} video${q.videos.length > 1 ? "s" : ""})`);
    out.push(`line ${i + 1} (${K.label}): ${top.join(" | ")}`);
  });
  return out.length ? `SHOW-PATTERNS (how story videos usually show each kind of line; pick one of these for the line's row(s) when its place has such a camera, with OUR cast, things and places):\n${out.join("\n")}` : "";
}

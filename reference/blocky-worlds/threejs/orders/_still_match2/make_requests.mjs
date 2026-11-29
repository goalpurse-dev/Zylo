// the still study, round 2: the same 14 reference stills, the requests made with the engine's NEW rules (owner 2026-11-29):
// close-ups (face big, eyes near the middle; 5.2 with a head tag), closer mediums / two-shots, over the shoulder for talk,
// head tags instead of the old badge prop, a pose from the line's verb, the speaker at the podium
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.resolve(HERE, "../../../../../scripts/threejsEngine/port/renderV2.mjs"), "utf8");
const verbPose = new Function(src.slice(src.indexOf("const VERB_POSES"), src.indexOf("const SPEAK_AT")) + "; return verbPose;")();
const faceTo = (a, p) => (Math.atan2(p[0] - a[0], -(p[1] - a[1])) * 180) / Math.PI;
const KID = 3.04, ADULT = 3.45, Hof = (asset) => (/^(me|me_girl|cm\d|nb4|sister|brother|baby)$/.test(asset) ? KID : ADULT);
// a camera on a side of the subject (deg off the street line, the lens on the -y side), the engine's distances
function cam(at, H, size, ang = 20, tagged = false) {
  const b = (ang * Math.PI) / 180, z0 = at[2] ?? 0;
  if (size === "close") { const D = (tagged ? 5.2 : 4.4) * H / 3.04, hk = tagged ? 0.68 : 0.7; return { loc: [at[0] + Math.sin(b) * D, at[1] - Math.cos(b) * D, z0 + hk * H - 0.05], tgt: [at[0], at[1], z0 + hk * H], lens: 40 }; }
  const D = { medium: 7.4, two: 7.6, wide: 15, low: 10.5 }[size] * H / 3.04, z = z0 + (size === "low" ? 0.22 : 0.58) * H;
  return { loc: [at[0] + Math.sin(b) * D, at[1] - Math.cos(b) * D, z], tgt: [at[0], at[1], z0 + (size === "wide" ? 0.45 : 0.6) * H], lens: size === "wide" ? 22 : size === "low" ? 28 : 32 };
}
const T = (text, color = "green", icon = "heart") => ({ text, icon, color });
const REACT = new Set(["flinch", "hands_head", "cover_mouth", "cover_eyes", "shiver", "cover_head"]);
const person = (id, asset, at, line, first, extra = {}) => ({ id, asset, at, pose: verbPose(line, first), ...extra });
const closeUp = (a) => ({ ...a, pose: REACT.has(a.pose) ? a.pose : "stand", ...(a.tag ? { tag: { ...a.tag, size: 0.62 } } : {}) });
const R = [];
const add = (id, line, place, size, actors, c, more = {}) => {
  if (size === "close") actors = actors.map(closeUp);
  for (const a of actors) if (a.rot == null) a.rot = faceTo(a.at, c.loc) + (a.turn ?? 18);
  R.push({ id, ref: `../_still_match/ref/${id}.png`, line, place, size, cam: c, actors, props: [], ...more });
};
let L;
add("ref_01", "In this town, you can see", "suburb", "wide", [], { loc: [-70, -14, 34], tgt: [20, 6, 2], lens: 18 }, { subjects: [] });
L = "My dog, Max, has 100%.";
{ const me = person("me", "me", [-1.0, 8, 0.3], L, true, { face: "happy", tag: T("100%") }), dog = { id: "dog", asset: "animal_dog_stand", at: [1.1, 7.4, 0.3], rot: 0 };
  add("ref_06", L, "suburb", "two", [me, dog], cam([0, 7.7, 0.3], KID, "two", 8)); }
add("ref_11", "and refuses to come back.", "suburb", "wide", [{ id: "dog", asset: "animal_dog_stand", at: [0, 16.6, 0.6], rot: 0 }], { loc: [0.3, 6, 2.4], tgt: [0, 16.5, 1.8], lens: 30 }, { subjects: [] });
L = "it drops to 50.";
add("ref_16", L, "suburb", "close", [person("nb1", "nb1", [0, 8, 0.3], L, true, { face: "smug", tag: T("58%", "orange") })], cam([0, 8, 0.3], ADULT, "close", 10, true));
L = "he has a loyalty percentage of one.";
add("ref_21", L, "townhall_front", "wide", [person("mayor", "mayor", [0, 4.35, 0], L, true, { pose: "talk", tag: T("1%", "red") })], cam([0, 4.35, 0], ADULT, "wide", 0));
L = "a new fitness trainer moved into our neighborhood.";
add("ref_26", L, "suburb", "low", [person("nb2", "nb2", [0, 2.5, 0.1], L, true, { face: "smug" })], cam([0, 2.5, 0.1], ADULT, "low", 15));
L = "is going on?";
add("ref_31", L, "suburb", "close", [person("me", "me", [0, 8, 0.3], L, true, { face: "scared", tag: T("100%") })], cam([0, 8, 0.3], KID, "close", -12, true));
L = "One morning, I pretended to leave for school.";
add("ref_40", L, "suburb", "wide", [person("me", "me", [0, 11.5, 0], L, true, { tag: T("100%") })], cam([0, 11.5, 0], KID, "wide", 0));
L = "I heard something strange coming from the living room.";
add("ref_45", L, "suburb", "close", [person("me", "me", [0, 8, 0.3], L, true, { face: "thinking", tag: T("100%") })], cam([0, 8, 0.3], KID, "close", 18, true));
L = "And what I saw made absolutely no sense.";
add("ref_50", L, "living_room", "close", [person("me", "me", [0, -1.8, 0], L, true, { face: "terrified" })], cam([0, -1.8, 0], KID, "close", 8), { indoor: true });
L = "my parents had promised each other to follow a strict diet.";
{ // over the shoulder: dad faces the lens, mom's shoulder in front (the engine's over-the-shoulder numbers)
  const A = [0, 0.2, 0], B = [0, -2.2, 0], s = 1.4, zH = 0.66 * ADULT;
  const dad = person("dad", "dad", A, L, true, { face: "neutral" }), mom = person("mom", "mom", B, L, false, { face: "happy" });
  dad.rot = faceTo(A, B); mom.rot = faceTo(B, A);
  add("ref_55", L, "living_room", "over_shoulder", [dad, mom], { loc: [B[0] + s, B[1] - 2.4, zH], tgt: [A[0], A[1], 0.7 * ADULT], lens: 32 }, { indoor: true, subjects: ["dad"] }); }
L = "to tell him everything.";
add("ref_60", L, "suburb", "medium", [person("me", "me", [0, 8, 0.3], L, true, { tag: T("100%") })], cam([0, 8, 0.3], KID, "medium", -25));
L = "My dad slowly looked at me.";
add("ref_65", L, "office", "close", [person("dad", "dad", [0, -1.8, 0], L, true, { tag: T("100%") })], cam([0, -1.8, 0], ADULT, "close", 6, true), { indoor: true });
L = "Sorry, Mom.";
add("ref_70", L, "living_room", "close", [person("me", "me", [0, -1.8, 0], L, true, { face: "sad", tag: T("0%", "red") })], cam([0, -1.8, 0], KID, "close", -10, true), { indoor: true });
fs.writeFileSync(path.join(HERE, "requests.json"), JSON.stringify(R, null, 1));
console.log(R.map((r) => `${r.id} ${r.size} ${r.actors.map((a) => `${a.id}:${a.pose ?? "-"}`).join(" ")}`).join("\n"));

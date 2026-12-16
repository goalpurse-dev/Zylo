// RECREATE BENCHMARK, step 1: the reference breakdown (PRIVATE: stays in the recreate folder). Merges the measured
// numbers (measure/shots_measured.json: exact cuts, tracked camera move + speed, word times) with what each shot shows
// (described from its first / middle / last frames) into shotlist_ref.json (our storyboard scene shape: narration /
// visual / camera / seconds, + frames, set, cast, lighting, props, text) and REF_BREAKDOWN.md.
//   node scripts/threejsEngine/recreate/breakdown.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REC = path.resolve(HERE, "..", "..", "..", "reference", "blocky-worlds", "threejs", "recreate");
const M = JSON.parse(fs.readFileSync(path.join(REC, "measure", "shots_measured.json"), "utf8"));
const CAP = JSON.parse(fs.readFileSync(path.join(REC, "measure", "captions.json"), "utf8"));
// per shot: [angle, lens mm (vertical-sensor 24 mm, our Cam), set, cast, lighting, props / on-screen text, what we see]
const D = {
  1: ["top-down aerial -> close -> high", 12, "city plaza from above", "giant (face close-up), crowd", "day, warm haze", "searchlight beams radiating from the plaza", "One continuous flight: straight down into the city canyon (beams radiate from the plaza), dive to the giant's grinning face, sweep past it down to the crowd on the plaza rings"],
  2: ["low, looking up", 12, "plaza", "giant", "day, sun halo, beams", "searchlight beams", "From the plaza floor up at the giant among the beams; skyscrapers converge; tilts back down to the street"],
  3: ["low wide", 13, "plaza", "giant, crowd walking", "day, sun flare", "police car (foreground), searchlight stands, blue billboard", "The giant frozen in the middle of the plaza rings, people walking past, a police car close to the lens"],
  4: ["low", 13, "plaza", "giant, a few people", "day", "police car (foreground left), billboard", "Closer low angle: the giant smiling down at us"],
  5: ["low, behind a man, dutch", 14, "plaza", "searchlight operator (yellow shirt), giant", "day, beams", "a searchlight on a stand", "A man works a searchlight, its beam up at the giant; the camera tracks left, tilted"],
  6: ["low, up at a building", 14, "street by the plaza", "people (silhouettes)", "sunset orange", "a big clock on a tower at 9", "Sunset: the clock tower at nine o'clock above the people"],
  7: ["wide, high-ish, dutch", 13, "plaza", "giant covering its eyes, crowd running", "sunset glare, haze", "beams", "The giant covers its eyes; the crowd scatters"],
  8: ["low, close on the giant, dutch", 14, "plaza", "giant counting (hands over eyes)", "day glare", "-", "Close: hands over its eyes, counting"],
  9: ["ground level", 16, "plaza", "giant far away", "day", "a hatch in the ground, billboard", "Slow push along the empty plaza floor; the giant tiny far behind"],
  10: ["low, among tanks", 12, "plaza", "giant, tanks", "day", "3 green tanks firing, missiles, a building block falling", "The army: tanks fire, a building comes down on it"],
  11: ["low, up", 13, "plaza", "giant standing again", "night, lit windows, beams", "spotlight on the giant", "Night: the giant stands back up in a spotlight, smiling"],
  12: ["high wide", 16, "plaza", "giant far, many people", "day", "plaza rings, clock tower", "From high: eight million people, the plaza full of tiny figures"],
  13: ["street level", 16, "sidewalk", "kids (yellow shirts), people", "day", "a round hatch in the sidewalk, shop shutters, trees", "The sidewalk: a hatch in the paving, kids walking"],
  14: ["flash", 18, "sidewalk", "-", "day", "tree leaves", "A whip through a tree (2 frames of green)"],
  15: ["flash", 18, "sidewalk", "-", "day", "tree trunk", "The whip continues past the trunk"],
};
const LATER = { // shots 16-67: what we see (one line each, from the middle frame)
  16: "street with steel shutters, trees, people", 17: "rooftop: a water tower (fake)", 18: "plaza: the big screen with the score", 19: "the big screen: nights survived / found counter",
  20: "street crowd under the screen", 21: "night: taxis, beams, the giant walking past", 22: "inside: kid at a window, the city lights outside", 23: "plaza day: our kid (green hoodie) in the crowd",
  24: "the kid in the crowd, nobody looks", 25: "a shop front (the store)", 26: "kids in the plaza, the kid alone", 27: "a red-brick building front, a lit window",
  28: "inside: a dark empty room", 29: "night: the giant counting, beams", 30: "the giant walks down the avenue", 31: "the giant looks into every window",
  32: "night street: a hot dog cart, a man and the kid", 33: "the cart close, the man sneezes", 34: "the giant turns its head", 35: "the giant runs on all fours",
  36: "the big screen: 215, a crowd", 37: "the empty cart", 38: "the giant peeks through its fingers at 99", 39: "blackout: the searchlights go out",
  40: "dark plaza, hatches shut", 41: "the kid's little sister (Pip, yellow) outside", 42: "the giant counting, 96, 97", 43: "the kid yells, red light",
  44: "the kid grabs Pip", 45: "running up a stairwell", 46: "inside: the giant's face at the window", 47: "eighth floor: the giant looks in",
  48: "the hand comes through the window", 49: "flash: headlights", 50: "a truck hits the giant", 51: "a man jumps out of the truck",
  52: "the man yells, red flares", 53: "inside: run to the roof", 54: "dad in a black vest, agents behind him", 55: "flares, nets, another truck",
  56: "rooftops: jumping to the next roof", 57: "running until sunrise", 58: "dawn rooftop: dad and agents", 59: "dad talks: fifty years",
  60: "an old file photo: OCT 1974", 61: "dad and the kid: because a kid found it", 62: "the one rule: the kid and the giant", 63: "rooftop: tomorrow we seek",
  64: "close: the kid's face, dad behind", 65: "morning: the giant frozen in the plaza", 66: "the giant's head turned", 67: "toward my window: the brick building",
};
const lensFromFov = (l) => l;
const scenes = M.shots.map((s) => {
  const d = D[s.n];
  const mv = s.move ?? {};
  return {
    id: s.n, f0: s.f0, f1: s.f1, seconds: s.dur, narration: s.words,
    visual: d ? d[6] : LATER[s.n] ?? "",
    camera: d ? `${d[0]}, ${mv.type ?? "?"}${mv.intensity ? ` ${mv.intensity}` : ""}` : `${mv.type ?? "?"}${mv.intensity ? ` ${mv.intensity}` : ""}`,
    set: d?.[2] ?? null, cast: d?.[3] ?? null, lighting: d?.[4] ?? (s.n >= 21 && s.n <= 55 ? "night" : s.n <= 57 && s.n >= 56 ? "dawn" : "day"), props: d?.[5] ?? null,
    lensMm: d ? lensFromFov(d[1]) : null, move: { type: mv.type, speedPctWidthPerS: mv.speed ?? null, net: mv.net ?? null, rollDeg: mv.net?.rollDeg ?? null },
    captions: "1 word, as spoken, white, black outline, ~69% down",
  };
});
fs.writeFileSync(path.join(REC, "shotlist_ref.json"), JSON.stringify({ title: "refcity (PRIVATE benchmark)", fps: 30, frames: M.frames, scenes, words: M.words }, null, 1));
const md = [
  "# refcity: reference breakdown (PRIVATE benchmark)", "",
  "Someone else's video, used only to measure and test our engine. Never post it, never use it in templates, previews or marketing.", "",
  `127.1 s, 720x1280, 30 fps, ${M.shots.length} shots (exact cuts: measure/cuts.json; 3 are 5-6 frame flash cuts through a tree / headlights).`,
  `Transcript: faster-whisper small (local), ${M.words.length} words, ${(M.words.length / (M.words.at(-1).e - M.words[0].s)).toFixed(2)} words/s, first word at ${M.words[0].s} s.`,
  `Captions (pixel-measured): 1 word ${CAP.wordsOnScreenMix["1"]}% of frames, letters ${CAP.heightPx.median} px tall at 1080 wide, outline ${CAP.outlinePx.median} px, centre ${CAP.centreYPct.median.toFixed(1)}% down, on at the word start (+${CAP.appearVsWordStartS.median} s).`, "",
  "## Story arc", "- 0-30 s (shots 1-15): the rule. The giant frozen in the city plaza by day, searchlights, the 9 o'clock count, the army fails, the city hides.",
  "- 30-80 s (16-40): the city's hiding gear and the big screen's score, the narrator kid nobody notices, the night hunt, the hot dog man taken, the blackout.",
  "- 80-127 s (41-67): the little sister outside, the run, the giant at the window, the truck, dad's night division, the rooftop escape, the 1974 file, the twist.", "",
  "## Shots", "| # | frames | s | camera (measured move, %w/s) | set | cast | light | props / text | narration |", "|---|---|---|---|---|---|---|---|---|",
  ...scenes.map((s) => `| ${s.id} | ${s.f0}-${s.f1} | ${s.seconds} | ${s.camera}${s.move.speedPctWidthPerS ? ` (${s.move.speedPctWidthPerS})` : ""} | ${s.set ?? "-"} | ${s.cast ?? "-"} | ${s.lighting} | ${s.props ?? s.visual} | ${s.narration.replace(/\|/g, "/").slice(0, 70)} |`),
].join("\n");
fs.writeFileSync(path.join(REC, "REF_BREAKDOWN.md"), md + "\n");
console.log(`${scenes.length} scenes -> shotlist_ref.json, REF_BREAKDOWN.md`);

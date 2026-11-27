# Applies the port edits to port/storyV2.mjs (a copy of v2src/placeStory.mjs). Run once after copying.
#   python patch_storyV2.py storyV2.mjs
import sys, re
p = sys.argv[1]
s = open(p, encoding="utf8").read()
def rep(a, b, n=1):
    global s
    assert a in s, a[:80]
    s = s.replace(a, b, n)

HEAD = '''// PORT OF THE v2 PLANNER (Three.js engine, 2026-11-26): a copy of v2src/placeStory.mjs with the owner's port changes:
// ONE planner round per step (story objects, location plan, shot rows), repairs in CODE (no re-plan calls), the
// writer replaced by a given script (--lines-file: the Director's lines or the customer's own text), the props of
// port/propsExtra.mjs in the catalogue, a boy / girl narrator, the stage checks of v2src/shots.mjs added (side / back
// at most 15%, at most 2 shock faces, no two close-ups in a row, facing), and no stills here (port/renderV2.mjs does
// them in Three.js). Writes <out>/script.json, objects.json, plan.json, rows.json, checks.json, calls.json.
//   node scripts/threejsEngine/port/storyV2.mjs --out <dir> --lines-file <lines.json> --yes
'''
s = HEAD + s
# imports: the snapshot, no ledger
for m in ["catalogue.mjs", "writerV5.mjs", "places/bigthings.mjs", "placeKit.mjs", "stageCheck.mjs", "sayShow.mjs", "places/props.mjs", "moves.mjs"]:
    s = s.replace(f'from "./{m}"', f'from "../v2src/{m}"')
rep('import { ledger } from "../studio/ledger.mjs";\n', 'import { PROPS_EXTRA } from "./propsExtra.mjs";\n')
rep('const ROOT = path.join(HERE, "..", "..", "..", "reference", "blocky-worlds", "v2", "night-build");\nconst OUT = path.join(ROOT, `story_${NAME}`);',
    'const ROOT = path.resolve(HERE, "..", "..", "..");\nconst OUT = path.resolve(arg("out", path.join(ROOT, "reference", "blocky-worlds", "threejs", "orders", `v3_${NAME}`)));')
rep('const L = ledger(path.join(ROOT, "ledger"), { capUsd: Number(arg("night_cap", 10)), agentCapUsd: Number(arg("cap", 1)) });\nconst meter = { check: (usd, what) => L.check(`llm ${what}`, usd, { agent: true }), add: (usd) => L.add("llm", usd) };',
    '''// every call is logged with its cost (calls.json); a hard cap per story (--cap, default $0.35)
const CAP = Number(arg("cap", 0.35)), CALLS = [];
const spentNow = () => CALLS.reduce((a, c) => a + c.usd, 0);
const meter = { check: (usd, what) => { if (spentNow() + usd > CAP) throw new Error(`story cap $${CAP}: ${what} could pass it`); }, add: () => {} };
const callJson0 = callJson;
async function callJsonLogged(o, what) { const t = Date.now(); const r = await callJson0(o); CALLS.push({ what, model: o.model, usd: Number(r.costUsd ?? 0), usage: r.usage ?? null, seconds: (Date.now() - t) / 1000 }); fs.writeFileSync(path.join(OUT, "calls.json"), JSON.stringify(CALLS, null, 1)); return r; }''')
rep('const say = (m) =>', 'fs.mkdirSync(OUT, { recursive: true });\nconst say = (m) =>')
rep('const KEY = process.env.ANTHROPIC_API_KEY;', 'const KEY = process.env.ANTHROPIC_API_KEY;\nconst ROUNDS = 1;   // ONE planner round per step (owner 2026-11-26): repairs in code')
# the catalogue: + the port props, the boy / girl people
rep('const MENU = catalogueLines(C).join("\\n");',
    '''const EXTRA_LINES = [...Object.entries(PROPS_EXTRA).map(([k, v]) => `STORY PROP ${k}: ${v.what} (goes ${v.attach.join(" / ")}; states ${v.states.join(" / ")})`),
  "PERSON me_girl: the narrator as a GIRL (use instead of me when the narrator is a girl: the script says she / her / a sister / a girl's name for I)",
  "PERSON brother: the little brother (a small boy)"];
const MENU = [...catalogueLines(C), ...EXTRA_LINES].join("\\n");''')
# the writer: replaced by the given lines
rep('let script = load("script.json");\nif (!script) {',
    '''let script = load("script.json");
if (!script && has("lines-file")) {
  const given = JSON.parse(fs.readFileSync(arg("lines-file"), "utf8"));
  script = { title: given.title ?? NAME, rule: given.rule ?? "", ending: "", planted: [], lines: given.lines.map((t) => ({ text: String(t).trim(), speaker: "narrator" })) };
  save("script.json", script);
  say(`script given: ${script.lines.length} lines, ${script.lines.reduce((a, l) => a + l.text.split(/\\s+/).length, 0)} words`);
}
if (!script) {''')
s = s.replace("for (let k = 0; k < 3; k++) {", "for (let k = 0; k < ROUNDS; k++) {")
# every callJson is logged
s = re.sub(r"await callJson\(\{([^\n]*?)meter \}\);", lambda m: "await callJsonLogged({" + m.group(1) + "meter }, \"call\");", s)
# the prop builder: code checks only (the recipe test of v2src/places/props.mjs); built items kept in this story's folder
a = s.index("  // THE PROP BUILDER: each new item gets a test still")
b = s.index('  save("objects.json", objects);\n}', a)
s = s[:a] + '''  // THE PROP BUILDER (port): a built item joins this story if its recipe passes the v2 recipe checks (recipeProblems);
  // its look is then checked on every still by the framing gate (object visible + readable)
  const builds = objects.filter((o) => o.resolve === "build" && o.recipe);
  const BUILT = {};
  for (const o of builds) { const pr = recipeProblems(o.id, o.recipe); if (pr.length) { o.build_failed = true; say(`prop builder: ${o.id} FAILED its recipe check: ${pr.join("; ")}`); } else { BUILT[o.id] = { ...o.recipe, prims: o.recipe.prims.map((q) => ({ solid: false, ...q })) }; say(`prop builder: ${o.id} (${o.recipe.what}) built from ${o.recipe.prims.length} shapes`); } }
  save("built_props.json", BUILT);
''' + s[b:]
# the port props count as STORY PROPS
rep("const SPROPS = allProps();", "const SPROPS = { ...allProps(), ...PROPS_EXTRA };")
rep("person: new Set(C0.people.map((p) => p.id))", 'person: new Set([...C0.people.map((p) => p.id), "me_girl", "brother"])')
# the location plan: the narrator's look
rep('''required: ["town", "side_sets", "cast", "scenes", "texts"], properties: {''', '''required: ["town", "side_sets", "cast", "scenes", "texts", "narrator"], properties: { narrator: { type: "string", enum: ["boy", "girl"] },''')
rep("- the cast: our narrator is \"me\" (always);", "- the cast: our narrator is \"me\" (always; narrator = girl when the script's I is a girl: she / her / a girl's name, else boy);")
# after the rows: the code repairs + the stage checks, then stop (no stills here)
a = s.index("const left0 = rowProblems(rows);")
s = s[:a] + '''// ---------------------------------------------------------------- 3b. REPAIRS IN CODE (port) + THE STAGE CHECKS (v2src/shots.mjs)
const { repairRows, stageProblems } = await import("./repairs.mjs");
const CTX = { script, plan, places, loadPlace, sceneOf, castOf, OBJS, C, MV, townAerials, OPEN_CAM, blocked, NEEDS, camsSeeing, PLACE_OBJ, catIds };
const all = (R) => [...rowProblems(R), ...stageProblems(R, CTX)];
const before = all(rows);
const rep = repairRows(rows, all, CTX);
rows = rep.rows;
save("rows.json", rows);
const left = all(rows);
save("checks.json", { before: before.length, after: left.length, problems: left, repairs: rep.log, simplified: rep.simplified });
say(`free checks: ${before.length} problem(s) after the planner, ${left.length} after the code repairs (${rep.log.length} repairs, ${rep.simplified.length} rows simplified to a safe shot)${left.length ? ":\\n- " + left.slice(0, 20).join("\\n- ") : ""}`);
say(`calls: ${CALLS.map((c) => `${c.what} ${c.model} $${c.usd.toFixed(4)}`).join(", ")}; total $${spentNow().toFixed(4)}`);
process.exit(0);
'''
open(p, "w", encoding="utf8").write(s)
print("ok")

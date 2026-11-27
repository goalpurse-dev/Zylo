// THE OWNER-ONLY SWITCH: customers get exactly what they get today. node scripts/threejsEngine/switch/workerSteps.test.mjs
import assert from "node:assert/strict";
import path from "node:path";
import { stepsForRun, usesThreejs, wordsOf, threejsDir, makeThreejsSteps, progressOf } from "./workerSteps.mjs";

const OWNER = "00000000-0000-0000-0000-00000000aaaa", CUSTOMER = "00000000-0000-0000-0000-00000000bbbb";
const studio = { name: "studio" }, blender = { name: "blender" }, threejs = { name: "threejs" };
// the worker's existing choice (blenderKit pickSteps), as on the live worker: Blender for everyone
const live = { BLOCKY_WORLDS_RENDER_ENGINE: "blender", BLOCKY_WORLDS_BLENDER_ACCESS: "everyone" };
const existing = (run) => (live.BLOCKY_WORLDS_RENDER_ENGINE === "blender" && run?.user_id ? blender : studio);
let n = 0; const t = (name, fn) => { fn(); n++; };

t("off when the owner list is empty", () => { assert.equal(usesThreejs({ user_id: OWNER }, { ...live }), false); assert.equal(stepsForRun({ user_id: OWNER }, { threejs, existing, env: { ...live } }), blender); });
t("the listed owner gets Three.js", () => { assert.equal(stepsForRun({ user_id: OWNER }, { threejs, existing, env: { ...live, BLOCKY_WORLDS_THREEJS_OWNER_IDS: OWNER } }), threejs); });
t("a customer gets EXACTLY the existing choice (the same object)", () => { assert.equal(stepsForRun({ user_id: CUSTOMER }, { threejs, existing, env: { ...live, BLOCKY_WORLDS_THREEJS_OWNER_IDS: OWNER } }), blender); });
t("a run with no user never gets Three.js", () => { assert.equal(stepsForRun({}, { threejs, existing, env: { BLOCKY_WORLDS_THREEJS_OWNER_IDS: OWNER } }), studio); });
t("the Blender switch is not read (RENDER_ENGINE=threejs changes nobody)", () => { assert.equal(usesThreejs({ user_id: CUSTOMER }, { BLOCKY_WORLDS_RENDER_ENGINE: "threejs", BLOCKY_WORLDS_THREEJS_OWNER_IDS: OWNER }), false); });
t("several owner ids, spaces trimmed", () => { assert.equal(usesThreejs({ user_id: OWNER }, { BLOCKY_WORLDS_THREEJS_OWNER_IDS: ` x , ${OWNER} ` }), true); });
t("'blender-owners' = the Blender owner list (customers still out)", () => { const env = { ...live, BLOCKY_WORLDS_BLENDER_OWNER_IDS: OWNER, BLOCKY_WORLDS_THREEJS_OWNER_IDS: "blender-owners" }; assert.equal(stepsForRun({ user_id: OWNER }, { threejs, existing, env }), threejs); assert.equal(stepsForRun({ user_id: CUSTOMER }, { threejs, existing, env }), blender); });
t("'blender-owners' with an empty Blender list = nobody", () => { assert.equal(usesThreejs({ user_id: OWNER }, { BLOCKY_WORLDS_THREEJS_OWNER_IDS: "blender-owners" }), false); });
t("missing Three.js steps: the existing choice", () => { assert.equal(stepsForRun({ user_id: OWNER }, { threejs: null, existing, env: { BLOCKY_WORLDS_THREEJS_OWNER_IDS: OWNER } }), blender); });
t("the voice words as the port reads them", () => { assert.deepEqual(wordsOf([{ word: "In", start: 0, end: 0.1 }, { text: "town.", start: 0.2, end: 0.5 }, { word: "" }]), [{ word: "In", start: 0, end: 0.1 }, { word: "town.", start: 0.2, end: 0.5 }]); });
t("the run folder is inside the app (root-relative URLs work)", () => { const d = threejsDir("/tmp/blocky-studio/abc"); assert.ok(d.includes(path.join("reference", "blocky-worlds", "threejs", "orders", "run_abc"))); });
t("the steps keep the Studio plan / mix / outputs; voice is wrapped (it starts the pod)", () => { const base = { voice: async () => "v", plan: 2, mix: 3, outputs: 4 }; const s = makeThreejsSteps({ base, anthropicKey: "k", cfg: {}, finalOn: "local" }); assert.equal(s.plan, 2); assert.equal(s.mix, 3); assert.equal(s.outputs, 4); assert.equal(typeof s.voice, "function"); assert.equal(typeof s.direct, "function"); assert.equal(typeof s.final, "function"); });
t("progress: the renderer's PROGRESS lines", () => { assert.deepEqual(progressOf('PROGRESS {"stage":"previews","pct":47,"detail":"2 of 4 groups"}'), { stage: "previews", pct: 47, detail: "2 of 4 groups" }); });
t("progress: the planner's own log lines", () => { assert.equal(progressOf("[13:14:36] location plan try 1: suburb").pct, 32); assert.equal(progressOf("[13:14:36] location plan try 1: suburb").stage, "directing"); assert.equal(progressOf("some other line"), null); });
t("the voice step starts the pod before the voice (one pod per run folder)", async () => { let started = 0; const fake = { startPod: async () => { started++; return { id: "p" }; }, terminate: async () => 0 }; const s = makeThreejsSteps({ base: { voice: async () => "v" }, anthropicKey: "k", cfg: {}, podClient: fake }); await s.voice({ dir: "/tmp/r1", L: { check() {} }, log() {} }); await s.voice({ dir: "/tmp/r1", L: { check() {} }, log() {} }); await new Promise((r) => setTimeout(r, 10)); assert.equal(started, 1); });
console.log(`workerSteps: ${n} checks pass`);

// The owner's round of 2026-11-12 after the garbage disposal (60 s ordered, 31 s delivered) and the sprinkler (refused for
// a spray with nothing to do): never short, a spray gap is never a refusal, a real kitchen, the planner cost split.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const P3 = path.join(here, "../scripts/cutaway/proto3d");
const imp = (p) => import(new URL(`file:///${path.join(P3, p).replace(/\\/g, "/")}`).href);

test("spray gap: a shown part with nothing to do gets a movement from its line; a droop replaces a same-beat stop", async () => {
  const { giveVerbs, clarityChecks } = await imp("m2/clarity.js");
  const { verbsOf } = await imp("m2/language.js");
  const L = {
    parts: [{ id: "fan3", kind: "flow", params: { path: [[0, 2, 0], [1, 2.5, -1], [2, 0.1, -2]], look: "spray" } }, { id: "head", kind: "rig", params: { nodes: [{ id: "n", moves: [{ name: "spinHead", type: "spin" }] }] } }],
    beats: [
      { s: "problem3", shows: { p: "fan3", does: "all the sprays droop and die off" }, do: [{ p: "fan3", v: "stop" }] },
      { s: "finish", shows: { p: "fan3", does: "heads spray the lawn" }, do: [] },
      { s: "fix1", shows: { p: "head", does: "the head spins" }, do: [] },
    ],
  };
  const notes = giveVerbs(L, [], verbsOf);
  assert.equal(notes.length, 3);
  assert.deepEqual(L.beats[0].do, [{ p: "fan3", v: "droop" }]);
  assert.deepEqual(L.beats[1].do, [{ p: "fan3", v: "start" }]);
  assert.deepEqual(L.beats[2].do, [{ p: "head", v: "spinHead" }]);
  // an approved (premade) layout is never touched
  const A = { approved: true, parts: L.parts, beats: [{ s: "fix1", shows: { p: "head", does: "spins" }, do: [] }] };
  assert.deepEqual(giveVerbs(A, [], verbsOf), []);
  // a custom plan whose shown part still does nothing is warned, never refused; a premade one is still a problem
  const C = { world: { cut: { x0: -1, x1: 1, z0: -1, depth: 1 } }, parts: [{ id: "x", kind: "prop", params: { type: "bench", pos: [0, 0, 0] } }], beats: [{ s: "fix1", shows: { p: "x", does: "sits" }, do: [] }] };
  const c = clarityChecks(C, [{ role: "fix1", text: "So you add a bench." }]);
  assert.ok(!c.problems.some((p) => /does nothing/.test(p)) && c.warnings.some((p) => /does nothing/.test(p)));
  assert.ok(clarityChecks({ ...C, approved: true }, [{ role: "fix1", text: "So you add a bench." }]).problems.some((p) => /does nothing/.test(p)));
});

test("droop: a spray has the verb and the channel; the kit reads it", async () => {
  const { VERBS } = await imp("m2/verbs.js");
  const { verbsOf } = await imp("m2/language.js");
  assert.ok(VERBS.flow.droop);
  assert.ok(verbsOf({ kind: "flow" }).includes("droop"));
  const src = fs.readFileSync(path.join(P3, "m2/clarityParts.js"), "utf8");
  assert.match(src, /flow: \["on", "off", "droop"\]/);
  assert.equal((src.match(/api\.ch\("droop", tt\)/g) ?? []).length, 3); // the old flow, the new spray, the new stream
});

test("length: 60 s plans need 8 loops (a repair, then a refusal before the voice), 200 words, and land 55-68 s", async () => {
  const { MIN_LOOPS, LENGTH_RANGE, LENGTH } = await imp("m2/planner.mjs");
  assert.equal(MIN_LOOPS[60], 8);
  assert.deepEqual(LENGTH_RANGE[60], [55, 68]);
  assert.equal(LENGTH[60].words[0], 200);
  const planner = fs.readFileSync(path.join(P3, "m2/planner.mjs"), "utf8");
  assert.match(planner, /step\("beats repair \(length\)"/);
  assert.match(planner, /too short: \$\{B\.loops\} But\/So loops after the length repair/);
  const run = fs.readFileSync(path.join(P3, "m2/run.mjs"), "utf8");
  // the salvage keeps failing extras rather than cut under the floor; the gate stops a new plan outside the range before the render
  assert.match(run, /keptForLength/);
  assert.match(run, /reason: "length"/);
  assert.ok(run.indexOf('reason: "length"') < run.indexOf("const made = await makeVideo"));
  const { worstOf } = await imp("m2/budget.mjs");
  assert.equal(worstOf("beats repair (length)"), 0.4);
});

test("cost split: plan / facts / repairs / voice / checks from the spend log, the post text apart", async () => {
  const { splitSpend, sumSteps } = await imp("m3/videoJob.mjs");
  const s = splitSpend([
    { label: "beats plan", costUsd: 0.31 }, { label: "beats repair", costUsd: 0.17 }, { label: "beats repair (length)", costUsd: 0.12 },
    { label: "facts", costUsd: 0.06 }, { label: "facts (again)", costUsd: 0.02 }, { label: "words repair", costUsd: 0.03 },
    { label: "voice", costUsd: 0.2 }, { label: "vision check", costUsd: 0.08 }, { label: "preview repair", costUsd: 0.05 }, { label: "post text", costUsd: 0.0001 },
  ]);
  assert.deepEqual(s, { planUsd: 0.31, factsUsd: 0.08, repairsUsd: 0.37, voiceUsd: 0.2, checksUsd: 0.08 });
  assert.equal(+sumSteps(s).toFixed(2), 1.04);
});

test("a real kitchen: a rig's table becomes the kitchen's counter with a sink, the wall moves up behind the appliance; a hood is no table", async () => {
  const { layoutRules } = await imp("m2/layoutRules.js");
  const table = { id: "frame", at: [0, 0, 0], shapes: [
    { shape: "box", size: [0.15, 1.9, 0.15], at: [-1.3, 0.95, 0] }, { shape: "box", size: [0.15, 1.9, 0.15], at: [1.3, 0.95, 0] },
    { shape: "box", size: [3.2, 0.14, 1.4], at: [0, 1.97, 0], look: "wood" }, { shape: "cylinder", r: 0.4, h: 0.05, at: [0, 2.09, 0] } ] };
  const unit = { id: "unit", at: [0, 1.0, 0], shapes: [{ shape: "cylinder", r: 0.4, h: 0.8, at: [0, 0, 0] }] };
  const L = { world: { cut: { x0: 9, x1: 11, z0: -2, depth: 0.6 }, house: false, backdrop: { type: "kitchen", back: -7, gap: [-2.4, 2.4] }, shallow: true },
    parts: [{ id: "disposal", kind: "rig", main: true, params: { name: "garbage disposal", pos: [0, 0.12, -1.8], nodes: [table, unit] } }, { id: "sign", kind: "sign", params: { at: [5.5, 0.12, 0.5] } }], beats: [], audio: {} };
  const r = layoutRules(L);
  const B = r.layout.world.backdrop;
  assert.ok(B.back > -3 && B.back < -1.8, `back ${B.back}`);
  assert.ok(B.counter && Math.abs(B.counter.y - 2.16) < 0.02 && B.counter.sinkX === 0);
  const nodes = r.layout.parts.find((p) => p.id === "disposal").params.nodes;
  assert.equal(nodes.find((n) => n.id === "frame").shapes.length, 0);
  assert.equal(L.parts[0].params.nodes[0].shapes.length, 4, "the input layout is not changed");
  // a stove's hood (a wide slab up high, no legs) stays
  const hood = { id: "hood", at: [0, 3.2, 0], shapes: [{ shape: "box", size: [2.0, 0.2, 1.0], at: [0, 0, 0] }] };
  const S = { ...L, parts: [{ id: "stove", kind: "rig", main: true, params: { name: "stove", pos: [0, 0.12, -1.8], nodes: [hood, unit] } }] };
  const r2 = layoutRules(S);
  assert.equal(r2.layout.parts[0].params.nodes[0].shapes.length, 1);
  assert.equal(r2.layout.world.backdrop.counter, undefined);
  // an approved (premade) kitchen is never moved
  assert.equal(layoutRules({ ...L, approved: true }).layout.world.backdrop.back, -7);
  // the kitchen draws the counter over the gap and no second sink on the run
  const kit = fs.readFileSync(path.join(P3, "kit/backdrops.js"), "utf8");
  assert.match(kit, /const CT = opts\.counter;/);
  assert.match(kit, /if \(!CT && \(\(wx \+ 0\.6 \* k < g0/);
});

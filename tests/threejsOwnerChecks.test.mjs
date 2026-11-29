// the owner's free checks before Generate (owner 2026-11-29) and the length fit that keeps every line
import { test } from "node:test";
import assert from "node:assert/strict";
import { safetyProblems } from "../supabase/functions/_shared/blockyWorlds/safety.js";
import { ownerGate, lengthCheck, paceTable } from "../supabase/functions/_shared/blockyWorlds/ownerChecks.js";
import { restoreLines, keepsLines } from "../scripts/threejsEngine/switch/workerSteps.mjs";

const gate = (t) => ownerGate({ problems: safetyProblems(t) }, { lines: [{ text: t }], lengthSec: 60 }).problems.filter((p) => p.startsWith("Uses"));
test("ordinary words pass, game names and gore do not", () => {
  assert.deepEqual(gate("Everyone else stops and counts. Doors open. Heads tilt up."), []);
  assert.deepEqual(gate("He opened the doors."), []);
  assert.deepEqual(gate("My piggy bank was empty."), []);
  assert.ok(gate("We played Doors all night.").length);
  assert.ok(gate("I found the Piggy game on my tablet.").length);
  assert.ok(gate("We play roblox.").length);
  assert.ok(gate("Then the blood dripped.").length);
});
test("customers keep the old check", () => { assert.ok(safetyProblems("Doors open.").length); });
test("the length: short is a note, long blocks before the charge, the pace is published", () => {
  const L = (n) => [{ text: Array(n).fill("word").join(" ") }];
  assert.equal(lengthCheck(L(145), 60).verdict, "short");
  assert.equal(lengthCheck(L(145), 60).blocks, false);
  assert.equal(lengthCheck(L(260), 60).verdict, "ok");
  assert.equal(lengthCheck(L(300), 60).verdict, "long");
  assert.ok(ownerGate({ problems: [] }, { lines: L(300), lengthSec: 60 }).problems[0].startsWith("This script is about"));
  assert.equal(ownerGate({ problems: [] }, { lines: L(145), lengthSec: 60 }).problems.length, 0);
  assert.deepEqual(Object.keys(paceTable().lengths), ["60", "90", "120"]);
});
test("the length fit puts every original line back as written", () => {
  const orig = ["In this town, everybody stays silent.", "Every night, the knocking starts.", "Nobody answers.", "And I knocked back.", "It knocked twice."];
  for (const out of [["In this town, everybody stays silent.", "New A.", "Every night at midnight, the knocking starts.", "Nobody answers.", "And I knocked back.", "It knocked twice."],
    ["In this town, everybody stays silent.", "New A.", "Nobody answers.", "It knocked twice.", "New D."], ["New first.", "In this town everybody stays silent!", "Every night, the knocking starts.", "Nobody answers.", "And I knocked back.", "It knocked twice."]]) {
    assert.ok(keepsLines(orig, restoreLines(orig, out)));
  }
});
test("a line cut mid-word blocks before the charge; a whole line does not", async () => {
  const { cutLines } = await import("../supabase/functions/_shared/blockyWorlds/ownerChecks.js");
  assert.deepEqual(cutLines(["But I wanted t", "Like it was s"]).map((c) => c.n), [1, 2]);
  assert.deepEqual(cutLines(["Nobody answers.", "In this town, everybody", "and then I"]), []);
  assert.ok(ownerGate({ problems: [] }, { lines: [{ text: "But I wanted t" }], lengthSec: 60 }).problems.some((p) => p.startsWith("Line 1 looks cut off")));
});

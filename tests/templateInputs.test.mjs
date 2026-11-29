// One definition per template (owner 2026-11-29): Maestro asks the same questions as each template's own page, and the
// pages and the definition can't drift apart silently (each option the definition lists is in its page's source).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STYLES, styleById } from "../supabase/functions/_shared/director/styles.js";
import { TEMPLATE_INPUTS, cleanInputs, missingInputs, questionsLine } from "../supabase/functions/_shared/director/templateInputs.js";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("every template has one definition, and Maestro's template list carries its questions", () => {
  for (const s of STYLES) assert.ok(TEMPLATE_INPUTS[s.id], `${s.id}: no definition`);
  const brain = src("supabase/functions/_shared/maestro/brain.js");
  assert.match(brain, /\$\{where\} \$\{questionsLine\(s\.id\)\}`\.trim\(\);/);
  assert.match(brain, /const missing = missingInputs\(style\.id, answers\);/);
  assert.match(brain, /inputs: \{ type: "object", description: "the answers to the template's Ask questions/);
});

test("AI Fruit Story: one video or a series, then the episodes (3-10, default 8), like its page", () => {
  assert.deepEqual(missingInputs("ai-fruit-story", {}).map((q) => q.id), ["mode"]);
  assert.deepEqual(missingInputs("ai-fruit-story", { mode: "series" }).map((q) => q.id), ["episodes"]);
  assert.equal(missingInputs("ai-fruit-story", { mode: "series", episodes: 8 }).length, 0);
  assert.equal(missingInputs("ai-fruit-story", { mode: "single" }).length, 0);
  assert.deepEqual(cleanInputs("ai-fruit-story", { mode: "series", episodes: "8", junk: "x" }), { mode: "series", episodes: 8 });
  assert.match(questionsLine("ai-fruit-story"), /Episodes in the series \[episodes\] \(3 \/ 4 \/ 5 \/ 6 \/ 7 \/ 8 = default/);
  // the page itself: the slider 3-10 with 8
  const flow = src("src/components/viral-tools/ai-fruit-story-v2/hooks/useFruitV2Flow.js");
  assert.match(flow, /episodeCount[^\n]{0,40}8/);
});

test("the pages and the definition agree (each listed option is in its page's source)", () => {
  const has = (file, words) => { const s = src(file); for (const w of words) assert.ok(s.includes(String(w)), `${file}: "${w}" is no longer on the page: update templateInputs.js`); };
  has("src/components/viral-tools/two-am/TwoAmAdvancedSettings.jsx", ["anime", "realistic", "dreamcore", "cinematic"]);
  has("src/components/viral-tools/behind-the-scenes/api/behindTheScenesApi.js", ["tank-edge", "gantry", "crane-follow"]);
  has("src/components/viral-tools/thirty-days/api/thirtyDaysSeriesApi.js", ["30", "15", "10", "6"]);
  // the registry's lengths and shapes match the pages (the 2026-11-29 audit)
  assert.deepEqual(styleById("clay-rescue").lengths, [30, 45]);
  assert.deepEqual(styleById("face-asmr").lengths, [15, 30, 45]);
  assert.deepEqual(styleById("blocky-stories").formats, ["9:16"]);
});

test("the chat's answers travel to the template's page (its plan card lists them)", () => {
  assert.match(src("src/lib/directorHandoff.js"), /choices: choicesOf\(style\.id, inputs \?\? draft\.extras\?\.inputs \?\? \{\}\)/);
  assert.match(src("src/components/create/DirectorPlanCard.jsx"), /data-testid="plan-choices"/);
  assert.match(src("src/components/maestro/MaestroCards.jsx"), /handoffToZyvo\(draft, style, card\.inputs \?\? null\)/);
  assert.match(src("supabase/functions/_shared/director/api.js"), /if \(e\?\.inputs && typeof e\.inputs === "object"\)/);
});

// node --test tests/quickClipLock.test.mjs   (free: Quick Generate shows short clips locked for free accounts, 2026-12-18)
// 34 free accounts pressed Generate on a short clip in a month and job-worker refused each one
// (video:seedance15pro, tool_prices.min_plan = starter). Now the clip option shows "Starter plan" before they try.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { meetsPlan } from "../src/lib/planGating.js";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the plan ranking matches job-worker's gate", () => {
  for (const [plan, ok] of [["free", false], [null, false], ["", false], ["weird", false], ["starter", true], ["affiliate", true], ["pro", true], ["generative", true], [" Starter ", true]]) assert.equal(meetsPlan(plan, "starter"), ok, String(plan));
  assert.equal(meetsPlan("affiliate", "pro"), false);
  const w = read("supabase/functions/job-worker/index.ts");
  assert.match(w, /if \(code === "affiliate"\) return 1;/);
  assert.match(w, /const allowed = planTierIndex\(userPlan\) >= planTierIndex\(requiredPlan\);/);
});

test("Quick Generate: the clip model's plan is Starter, and the clip option is locked with that label before anything is sent", () => {
  const h = read("src/components/create/useQuickGenerate.js");
  assert.match(h, /videoModel: "video:seedance15pro"/);
  assert.match(h, /videoMinPlan: "starter"/);
  assert.match(h, /export const clipLockedFor = \(plan\) => !meetsPlan\(plan, QUICK\.videoMinPlan\);/);
  const q = read("src/pages/create/QuickGenerate.jsx");
  assert.match(q, /const clipLocked = DIRECTOR_MOCK \? .* : !planInfo\.loading && clipLockedFor\(planInfo\.plan\);/);
  assert.match(q, /onClick=\{\(\) => pickMode\(id\)\}/, "the mode buttons go through the lock");
  assert.match(q, /if \(id === "video" && clipLocked\) \{ setUpgrade\(true\); return; \}/);
  assert.match(q, /if \(req\.mode === "video" && clipLocked\) \{ setUpgrade\(true\); return; \}/, "Generate never sends a locked clip");
  assert.match(q, /\{PLAN_LABELS\[QUICK\.videoMinPlan\]\} plan<\/span>/, "the label reads Starter plan");
  assert.match(q, /<UpgradeDialog open=\{upgrade\}/);
});

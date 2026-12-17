// (2026-12-17) After the onboarding spin, "Create your first video now" opened the prize's Clipping page and froze it:
// usePrizeFor made a new prize object every render, ClippingPanel's effect listed it, reported up, and looped forever
// ("Maximum update depth exceeded"), so links changed only the address. The hook must hand back a stable object.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("usePrizeFor returns a memoised prize (same object until id, length or label change)", () => {
  const wheel = src("src/lib/wheel.js");
  const body = wheel.slice(wheel.indexOf("export function usePrizeFor"), wheel.indexOf("export function prizeUsed"));
  assert.match(body, /return useMemo\(\(\) => \(id \? \{ id, length, label \} : null\), \[id, length, label\]\);/);
  assert.doesNotMatch(body, /return p \? \{/);
});

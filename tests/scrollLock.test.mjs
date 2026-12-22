// The shared overlay scroll lock (src/lib/scrollLock.js) and the phone plan order (owner 2026-12-22).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

function fakeDom() {
  const el = (scrollTop = 0) => ({ style: {}, scrollTop });
  const html = el(), body = el(), root = el();
  globalThis.document = { documentElement: html, body, getElementById: (id) => (id === "root" ? root : null) };
  const win = { scrollX: 0, scrollY: 0, scrollTo(x, y) { win.scrollX = x; win.scrollY = y; } };
  globalThis.window = win;
  return { html, body, root, win };
}

test("lockScroll pins the page, counts holders, and puts every scroll offset back on the last release", async () => {
  const { html, body, root, win } = fakeDom();
  win.scrollY = 640; root.scrollTop = 0;
  const { lockScroll, scrollLockHolders } = await import("../src/lib/scrollLock.js?t=" + Date.now());
  const a = lockScroll(), b = lockScroll();
  assert.equal(scrollLockHolders(), 2);
  assert.equal(body.style.position, "fixed");
  assert.equal(body.style.top, "-640px");
  assert.equal(html.style.overflow, "hidden");
  // the page moved underneath while locked (what iPhone Safari did): it is put back on release
  root.scrollTop = 80; win.scrollY = 0;
  a(); a(); // a second call of the same release does nothing
  assert.equal(scrollLockHolders(), 1);
  assert.equal(body.style.position, "fixed", "still held by the other overlay");
  b();
  assert.equal(scrollLockHolders(), 0);
  assert.equal(body.style.position, undefined);
  assert.equal(html.style.overflow, undefined);
  assert.equal(root.scrollTop, 0);
  assert.equal(win.scrollY, 640);
});

test("the wheel, level-up and onboarding overlays use the shared lock, not their own overflow:hidden", () => {
  for (const f of ["src/components/rewards/WheelModal.jsx", "src/components/onboarding/ComparePlansSheet.jsx"]) {
    const src = fs.readFileSync(f, "utf8");
    assert.match(src, /useScrollLock\(\)/, f);
    assert.doesNotMatch(src, /style\.overflow = "hidden"/, f);
  }
  for (const f of ["src/components/rewards/WheelTopBar.jsx", "src/components/onboarding/OnboardingSurvey.jsx", "src/components/onboarding/ImageLimitScreen.jsx"]) {
    assert.match(fs.readFileSync(f, "utf8"), /useScrollLock\(\)/, f);
  }
  for (const f of ["src/pages/workspace/layout.jsx", "src/pages/workspace/layoutStudio.jsx"]) {
    assert.match(fs.readFileSync(f, "utf8"), /useFramePinned\(\)/, f);
  }
});

test("phones show the plans in the desktop order: Starter, Pro, Generative (Pro no longer jumps first)", async () => {
  const src = fs.readFileSync("src/components/pricing/PlanCards.jsx", "utf8");
  assert.doesNotMatch(src, /order-first/);
  assert.match(src, /PLAN_ORDER\.map\(\(id\) => <PlanCard key=\{id\} planId=\{id\}/);
  assert.match(src, /pay\.run\(`plan:\$\{planId\}`/, "the plan click is tracked by plan id, not by position");
});

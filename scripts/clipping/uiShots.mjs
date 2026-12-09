// Clipping Studio UI screenshots + checks (owner 2026-12-07, rounds 2-3), from the running dev server
// (localhost:5173, ?mock=1 = the laptop renderer, nothing charged):
//   1. the screens (home, generate, template generate, demo folder, editor) at 1366x768 and 1920x1080, tips off
//   2. the first-visit tour, all 5 steps, at both sizes: each tip must sit next to its own target (measured: gap,
//      side, no overlap, highlight on the target), also after a scroll and a window resize
//   node scripts/clipping/uiShots.mjs            -> artifacts/clipping/ui/*.png + a pass/fail line per tip
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const BASE = process.env.BASE ?? "http://localhost:5173/create/clipping";
const OUT = "artifacts/clipping/ui";
const SIZES = [[1366, 768], [1920, 1080]];
const DEMO = "demo-reddit";
const PAGES = [
  { id: "home", q: "?mock=1" },
  { id: "generate", q: "?new=1&t=find&mock=1", closePopup: true },
  { id: "generate-popup", q: "?new=1&t=find&mock=1" },
  { id: "generate-template", q: "?new=1&t=clipping-reddit&mock=1" },
  { id: "generate-reddit-options", q: "?new=1&t=clipping-reddit&mock=1", click: '[data-testid="clip-options"]', hover: '[data-testid="clip-bg-city-runner"]' },
  { id: "folder-demo", q: `?demo=${DEMO}&mock=1` },
  { id: "editor", q: `?demo=${DEMO}&edit=c1&mock=1`, wait: 2500 },
];
// tour step -> where it shows and what it must point at
const TOUR = [
  { step: 1, id: "link", q: "?mock=1", target: '[data-testid="clip-home-input"]', up: 1 },
  { step: 2, id: "template", q: null, target: '[data-testid="clip-recipes"]' },
  { step: 3, id: "create", q: "?new=1&t=find&mock=1", closePopup: true, target: '[data-testid="clip-gen-create"]' },
  { step: 4, id: "edit", q: `?demo=${DEMO}&mock=1`, target: '[data-testid="clip-card-edit"]' },
  { step: 5, id: "export", q: `?demo=${DEMO}&edit=c1&mock=1`, wait: 2500, target: '[data-testid="clip-editor-export"]', up: 1 },
];
const DONE = ["link", "template", "create", "edit", "export"];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const errors = [], fails = [];
const newPage = async (w, h, tourDone) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addCookies([{ name: "zyvo_cookie_consent", value: "declined", url: "http://localhost:5173" }]);
  if (tourDone) await ctx.addInitScript((d) => localStorage.setItem("zyvo:clip-tour:guest", JSON.stringify(d)), DONE);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${w}x${h} ${page.url()}: ${e.message}`));
  return { ctx, page };
};
/** where the tip is vs its target: the gap between them, the side, overlap, and the highlight ring on the target */
const measure = (page, sel, up = 0) => page.evaluate(([sel, up]) => {
  let t = document.querySelector(sel); for (let i = 0; i < up; i++) t = t?.parentElement;
  const tip = document.querySelector('[data-testid="clip-tip"]'), hl = document.querySelector('[data-testid="clip-tip-highlight"]');
  if (!t || !tip) return { ok: false, why: !t ? "no target" : "no tip" };
  const a = t.getBoundingClientRect(), b = tip.getBoundingClientRect(), c = hl?.getBoundingClientRect();
  const gapX = Math.max(0, b.left - a.right, a.left - b.right), gapY = Math.max(0, b.top - a.bottom, a.top - b.bottom);
  const overlap = !(b.right <= a.left || b.left >= a.right || b.bottom <= a.top || b.top >= a.bottom);
  const ringOn = c && Math.abs(c.left + 4 - a.left) < 3 && Math.abs(c.top + 4 - a.top) < 3 && Math.abs(c.width - 8 - a.width) < 3;
  const gap = Math.round(Math.max(gapX, gapY));
  return { ok: gap <= 24 && !overlap && !!ringOn, gap, side: tip.dataset.side, overlap, ring: !!ringOn, inView: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth };
}, [sel, up]);

for (const [w, h] of SIZES) {
  // 1. the screens
  {
    const { ctx, page } = await newPage(w, h, true);
    for (const p of PAGES) {
      await page.goto(BASE + p.q, { waitUntil: "networkidle" });
      await page.waitForTimeout(p.wait ?? 1200);
      if (p.closePopup) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
      if (p.click) { await page.click(p.click); await page.waitForTimeout(500); }
      if (p.hover) { await page.locator(p.hover).scrollIntoViewIfNeeded(); await page.hover(p.hover); await page.waitForTimeout(900); }
      const fit = await page.evaluate(() => { const s = document.scrollingElement, a = document.getElementById("workspace-scroll"); return { page: s.scrollHeight - s.clientHeight, area: a ? a.scrollHeight - a.clientHeight : null }; });
      await page.screenshot({ path: `${OUT}/${p.id}-${w}x${h}.png` });
      console.log(`${p.id}-${w}x${h}.png  overflow page ${fit.page}px, area ${fit.area}px`);
    }
    await ctx.close();
  }
  // 2. the tour, step by step (a fresh visitor)
  {
    const { ctx, page } = await newPage(w, h, false);
    for (const s of TOUR) {
      if (s.q) await page.goto(BASE + s.q, { waitUntil: "networkidle" });
      await page.waitForTimeout(s.wait ?? 1000);
      if (s.closePopup) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
      await page.waitForSelector(s.target, { timeout: 15000 }).catch(() => {}); // (a slow first load is not a failed tip)
      await page.waitForTimeout(300);
      const name = `tour-${s.step}-${s.id}-${w}x${h}`;
      let m = await measure(page, s.target, s.up);
      await page.screenshot({ path: `${OUT}/${name}.png` });
      console.log(`${name}: ${m.ok ? "OK" : "FAIL"} ${JSON.stringify(m)}`);
      if (!m.ok) fails.push(name);
      if (s.step === 2) {
        // stays attached when the page scrolls
        await page.evaluate(() => { const a = document.getElementById("workspace-scroll"); (a ?? document.scrollingElement).scrollBy(0, 120); });
        await page.waitForTimeout(250);
        m = await measure(page, s.target, s.up);
        await page.screenshot({ path: `${OUT}/${name}-scrolled.png` });
        console.log(`${name}-scrolled: ${m.ok ? "OK" : "FAIL"} ${JSON.stringify(m)}`);
        if (!m.ok) fails.push(`${name}-scrolled`);
        await page.evaluate(() => { const a = document.getElementById("workspace-scroll"); (a ?? document.scrollingElement).scrollTo(0, 0); });
      }
      if (s.step === 1) {
        // stays attached when the window is resized
        await page.setViewportSize({ width: Math.round(w * 0.8), height: h });
        await page.waitForTimeout(300);
        m = await measure(page, s.target, s.up);
        console.log(`${name}-resized: ${m.ok ? "OK" : "FAIL"} ${JSON.stringify(m)}`);
        if (!m.ok) fails.push(`${name}-resized`);
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(300);
      }
      await page.click('[data-testid="clip-tip-done"]');
      await page.waitForTimeout(250);
    }
    await ctx.close();
  }
}
await browser.close();
console.log(errors.length ? `PAGE ERRORS:\n${errors.join("\n")}` : "no page errors");
console.log(fails.length ? `TIP CHECKS FAILED: ${fails.join(", ")}` : "all tip checks passed");

// Clipping Studio UI screenshots (owner 2026-12-07, UI round 2): the studio home, the generate page and the editor at
// 1366x768 and 1920x1080, from the running dev server (localhost:5173, ?mock=1 = the laptop renderer, nothing charged).
//   node scripts/clipping/uiShots.mjs            -> artifacts/clipping/ui/*.png  (+ a fit report: does anything scroll?)
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const BASE = process.env.BASE ?? "http://localhost:5173/create/clipping";
const OUT = "artifacts/clipping/ui";
const SIZES = [[1366, 768], [1920, 1080]];
const PAGES = [
  { id: "home", q: "?mock=1" },
  { id: "generate", q: "?new=1&t=find&mock=1", closePopup: true },
  { id: "generate-popup", q: "?new=1&t=find&mock=1" },
  { id: "generate-template", q: "?new=1&t=clipping-reddit&mock=1" },
  { id: "folder-demo", q: "?demo=demo-landfill&mock=1" },
  { id: "editor", q: "?demo=demo-landfill&edit=c1&mock=1", wait: 2500 },
];
const TOUR_DONE = ["link", "template", "create", "edit", "export"];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const errors = [];
for (const [w, h] of SIZES) {
  for (const tour of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    // without the tips (clean) and with them (first visit) for the home only
    if (!tour) await ctx.addInitScript((done) => { for (const k of ["guest"]) localStorage.setItem(`zyvo:clip-tour:${k}`, JSON.stringify(done)); }, TOUR_DONE);
    await ctx.addCookies([{ name: "zyvo_cookie_consent", value: "declined", url: "http://localhost:5173" }]);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`${w}x${h} ${page.url()}: ${e.message}`));
    for (const p of PAGES) {
      if (tour && p.id !== "home" && p.id !== "editor") continue;
      await page.goto(BASE + p.q, { waitUntil: "networkidle" });
      await page.waitForTimeout(p.wait ?? 1200);
      if (p.closePopup) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
      const fit = await page.evaluate(() => { const s = document.scrollingElement, a = document.getElementById("workspace-scroll"); return { page: s.scrollHeight - s.clientHeight, area: a ? a.scrollHeight - a.clientHeight : null }; });
      const name = `${p.id}${tour ? "-tips" : ""}-${w}x${h}.png`;
      await page.screenshot({ path: `${OUT}/${name}` });
      console.log(`${name}  overflow page ${fit.page}px, area ${fit.area}px`);
    }
    await ctx.close();
  }
}
await browser.close();
console.log(errors.length ? `PAGE ERRORS:\n${errors.join("\n")}` : "no page errors");

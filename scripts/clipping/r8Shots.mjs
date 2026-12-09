// CLIPPING UI ROUND 8 CHECK (owner 2026-12-09): the same views of the Clipping pages at 1366x768, 1920x1080 and a phone
// (390x844, touch), with measured checks. FREE: mock mode (?mock=1, the laptop renderer at :8803, nothing is charged).
//   node scripts/clipping/r8Shots.mjs [site base] [tag]     -> artifacts/clipping/r8/<tag>/<size>-<view>.png + checks.json
// Run it once against the old build (before) and once against the dev server (after).
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const BASE = (process.argv[2] ?? "http://localhost:5173").replace(/\/$/, "");
const TAG = process.argv[3] ?? "after";
const OUT = `artifacts/clipping/r8/${TAG}`;
const TOUR_DONE = ["link", "template", "create", "edit", "export"];
const SIZES = {
  desk: { viewport: { width: 1366, height: 768 } },
  wide: { viewport: { width: 1920, height: 1080 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};
const LONG = "https://www.twitch.tv/videos/2041188877?t=1h02m33s and also this second very long link https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/view?usp=sharing please clip the funniest parts";
const results = [];
const check = (size, name, ok, got) => { results.push({ size, name, ok, got }); console.log(`${ok ? "PASS" : "FAIL"}  [${size}] ${name}${got !== undefined ? `  ${JSON.stringify(got)}` : ""}`); };

const browser = await chromium.launch();
await mkdir(OUT, { recursive: true });
for (const [size, opts] of Object.entries(SIZES)) {
  const ctx = await browser.newContext(opts);
  await ctx.addCookies([{ name: "zyvo_cookie_consent", value: "declined", url: BASE }]);
  await ctx.addInitScript((d) => { localStorage.setItem("zyvo:clip-tour:guest", JSON.stringify(d)); localStorage.setItem("zyvo:clip-tour:local", JSON.stringify(d)); }, TOUR_DONE);
  const page = await ctx.newPage();
  const shot = async (view) => { await page.waitForTimeout(1800); await page.screenshot({ path: `${OUT}/${size}-${view}.png` }); };
  const go = async (q) => { await page.goto(`${BASE}/create/clipping?mock=1${q}`, { waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-testid=clipping-studio]", { timeout: 60_000 }); await page.waitForTimeout(1500); };
  const vh = opts.viewport.height;

  // 1. home + the template dropdown (on top of everything)
  await go("&mockuser=off");
  await shot("home");
  const tpl = page.locator("[data-testid=clip-home-template]");
  if (await tpl.count()) {
    await tpl.click();
    await page.waitForTimeout(500);
    await shot("home-template-open");
    const onTop = await page.evaluate(() => {
      const items = [...document.querySelectorAll('[role=menuitemradio]')];
      if (!items.length) return { items: 0 };
      // every option must be the top element where it is drawn (nothing covers it)
      const covered = items.filter((it) => { const r = it.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20)); return !(el && it.contains(el)); }).length;
      return { items: items.length, covered };
    });
    check(size, "template dropdown: every option drawn on top (nothing covers it)", onTop.items > 0 && onTop.covered === 0, onTop);
    await page.mouse.click(5, Math.round(vh / 2));
    await page.waitForTimeout(400);
    check(size, "template dropdown closes on a click outside", (await page.locator('[role=menuitemradio]').count()) === 0);
    await tpl.click(); await page.waitForTimeout(300); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    check(size, "template dropdown closes on Esc", (await page.locator('[role=menuitemradio]').count()) === 0);
  }
  // 2. the input with long text: never under the Start button
  const input = page.locator("[data-testid=clip-home-input]");
  if (await input.count()) {
    await input.fill(LONG);
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const i = document.querySelector("[data-testid=clip-home-input]"), b = document.querySelector("[data-testid=clip-home-start]");
      const ri = i.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(i).lineHeight) || 24;
      return { inputRight: Math.round(ri.right), buttonLeft: Math.round(rb.left), lines: Math.round((ri.height - 16) / lh), wraps: i.tagName === "TEXTAREA", overflowX: i.scrollWidth > i.clientWidth + 2 };
    });
    check(size, "long text wraps and grows (never under the Start button)", m.wraps && m.inputRight <= m.buttonLeft && !m.overflowX && m.lines >= 2 && m.lines <= 4, m);
    await shot("home-longtext");
    await input.fill("");
  }
  // 3. the template row: snap + arrows (computer)
  const row = await page.evaluate(() => { const r = document.querySelector("[data-testid=clip-recipes]"); if (!r) return null; const cs = getComputedStyle(r); return { snap: cs.scrollSnapType, smooth: cs.scrollBehavior, arrows: document.querySelectorAll("[data-testid=clip-row-r]").length, scrolls: r.scrollWidth > r.clientWidth }; });
  if (row) check(size, "template row snaps to cards, smooth", /x/.test(row.snap) && /mandatory/.test(row.snap) && row.smooth === "smooth", row);
  if (row && size !== "phone" && row.scrolls) {
    const arrow = page.locator("[data-testid=clip-row-r]").first();
    const before = await page.evaluate(() => document.querySelector("[data-testid=clip-recipes]").scrollLeft);
    if (await arrow.count()) { await arrow.click(); await page.waitForTimeout(900); }
    const after = await page.evaluate(() => document.querySelector("[data-testid=clip-recipes]").scrollLeft);
    check(size, "template row: the right arrow scrolls it", after > before, { before, after });
    await shot("home-row-scrolled");
  }
  // 4. a normal account: the default template is Reddit Story
  await go("&mockuser=paid");
  await shot("home-normal");
  const playing = await page.evaluate(() => document.querySelectorAll('[data-playing=true]').length);
  check(size, "normal account home: example videos play (on screen)", playing > 0, { playing });
  check(size, "phone: at most 3 videos play at once", size !== "phone" || playing <= 3, { playing });
  await page.locator("[data-testid=clip-recipe-clipping-reddit]").first().click().catch(() => {});
  await page.waitForTimeout(1500);
  check(size, "normal account: Make on the hero opens Reddit Story", /t=clipping-reddit/.test(page.url()), page.url().replace(BASE, ""));

  // 5. the demo project page: everything visible, Edit always showing
  await go("&mockuser=off&demo=demo-reddit-ask-parkour");
  await shot("demo");
  const demo = await page.evaluate((h) => {
    const e = document.querySelector("[data-testid=clip-card-edit]");
    const bars = [...document.querySelectorAll("*")].find((x) => x.textContent === "Hook" && x.children.length === 0);
    const r = e?.getBoundingClientRect(), rb = bars?.getBoundingClientRect();
    return { edit: r ? Math.round(r.bottom) : null, bars: rb ? Math.round(rb.bottom) : null, vh: h, pageScroll: document.scrollingElement.scrollHeight > h + 4 };
  }, vh);
  check(size, "demo page: Edit + score bars visible without scrolling", demo.edit != null && demo.edit <= vh && demo.bars != null && demo.bars <= vh, demo);

  // 6. Reddit Story generate page: real numbers, price on Create, live updates
  await go("&mockuser=paid&new=1&t=clipping-reddit");
  await shot("gen-reddit");
  const sum = async () => page.evaluate(() => {
    const s = document.querySelector("[data-testid=clip-gen-summary]");
    const create = document.querySelector("[data-testid=clip-gen-create]")?.textContent.trim();
    return { text: s?.innerText.replace(/\s+/g, " ").slice(0, 400), dash: /–|—/.test(s?.innerText ?? ""), create };
  });
  const s1 = await sum();
  check(size, "Summary: no dashes / blanks, Create shows the price", !s1.dash && /credits|Free/.test(s1.create ?? "") && /Total \S+/.test(s1.text), s1);
  const ex1 = await page.evaluate(() => [...document.querySelectorAll("[data-testid=clip-example]")].filter((e) => e.offsetParent).map((e) => e.dataset.example));
  check(size, "Reddit Story: 'This is what you'll get' example shows", ex1.length > 0, ex1);
  // options open: caption samples, card pop-in, background loops; change the length -> the Summary follows
  const opt = page.locator("[data-testid=clip-options]");
  if (await opt.count()) {
    await opt.click(); await page.waitForTimeout(700);
    await page.locator("[data-testid=clip-options-panel]").scrollIntoViewIfNeeded().catch(() => {});
    await shot("gen-reddit-options");
    const len = page.getByRole("button", { name: "60s", exact: true });
    if (await len.count()) { await len.first().click(); await page.waitForTimeout(600); }
    const s2 = await sum();
    check(size, "Summary follows the options live (60 s)", /60 s · 4 credits|60 s 4 credits|Video · 60 s/.test(s2.text) && /4 credits/.test(s2.create ?? ""), s2);
    const ui = await page.evaluate(() => ({ captionSamples: document.querySelectorAll("[data-testid^=clip-capsample-]").length, cardTiles: document.querySelectorAll("[data-testid^=clip-card-]").length, bgVideos: document.querySelectorAll("[data-testid^=clip-bg-video-]").length, importLink: !!document.querySelector("[data-testid=reddit-import-open]") }));
    check(size, "Options: animated caption samples + card tiles + background loops", ui.captionSamples >= 4 && ui.cardTiles >= 2 && ui.bgVideos >= 4, ui);
    check(size, "Import from link is hidden", !ui.importLink, ui);
    // Ask Reddit -> the example follows
    await page.locator("[data-testid=clip-mode] button", { hasText: "Ask Reddit" }).first().click().catch(() => {});
    await page.waitForTimeout(800);
    const ex2 = await page.evaluate(() => [...document.querySelectorAll("[data-testid=clip-example]")].filter((e) => e.offsetParent).map((e) => e.dataset.example));
    check(size, "example follows the mode (Ask Reddit)", ex2.some((x) => /ask/.test(x ?? "")), ex2);
  }
  // 7. Brand kit window: centred, fits the screen, scrolls inside
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator("[data-testid=clip-brandkit-tile]").click();
  await page.waitForTimeout(500);
  await page.getByText("New brand kit").first().click();
  await page.waitForTimeout(900);
  await shot("brandkit");
  const kit = await page.evaluate((h) => { const d = document.querySelector("[role=dialog][aria-modal=true]"); if (!d) return null; const r = d.getBoundingClientRect(); const save = document.querySelector("[data-testid=clip-brandkit-save]")?.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: h, save: save ? Math.round(save.bottom) : null }; }, vh);
  check(size, "Brand kit: whole window on screen, Save visible", kit && kit.top >= 0 && kit.bottom <= vh && kit.save != null && kit.save <= vh, kit);
  await page.keyboard.press("Escape");

  // 8. Find best moments: the explainer + example, the pill pickers (one open at a time)
  await go("&mockuser=off&new=1&t=find");
  await page.keyboard.press("Escape"); await page.waitForTimeout(500);
  await shot("gen-find");
  const intro = await page.evaluate(() => ({ intro: !!document.querySelector("[data-testid=clip-find-intro]"), example: !!document.querySelector("[data-testid=clip-find-example]") }));
  check(size, "Find: explanation + example at the top", intro.intro && intro.example, intro);
  const s3 = await sum();
  check(size, "Find Summary: real numbers before a video is added", !s3.dash, s3);
  const lenBtn = page.locator("[data-testid=clip-gen-length]");
  if (await lenBtn.count()) {
    await lenBtn.scrollIntoViewIfNeeded();
    await lenBtn.click(); await page.waitForTimeout(400);
    const pills = page.getByRole("button", { name: /^Clips/ });
    if (await pills.count()) { await pills.first().click(); await page.waitForTimeout(400); }
    const open = await page.evaluate(() => document.querySelectorAll("[role=listbox]").length);
    check(size, "pickers: only one dropdown open at a time", open === 1, { open });
    await shot("gen-find-picker");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    check(size, "picker closes on Esc", (await page.evaluate(() => document.querySelectorAll("[role=listbox]").length)) === 0);
  }
  await ctx.close();
}
await browser.close();
await writeFile(`${OUT}/checks.json`, JSON.stringify(results, null, 1));
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} passed`);

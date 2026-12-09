// CLIPPING GO-LIVE CHECK (owner 2026-12-09, round 7). FREE: the laptop renderer in mock-money mode, nothing real is
// charged. Needs the dev server (5173) and scripts/clipping/localServer.mjs (8803) running.
//   1. FLOW: as a never-paid user (?mockuser=new, 10 credits) and a paid user (?mockuser=paid, 200 credits), for Reddit
//      Story and Document Story: template -> fill in -> Make -> wait -> Edit -> Export -> wait. Checks every credit
//      charge, the "Made with Zyvo" badge (never-paid only), the 402 "not enough credits" path, and that a normal user
//      sees no streamer templates.
//   2. PHONE: the Clipping pages and the editor at 390x844 (touch): screenshots + anything wider than the screen.
//   node scripts/clipping/goLiveCheck.mjs [flow|phone]   -> artifacts/clipping/r7/phone/*.png, artifacts/clipping/r7/flow/*.png
import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const SITE = "http://localhost:5173/create/clipping";
const API = "http://127.0.0.1:8803/api";
const JOBS = "artifacts/clipping/local/jobs";
const only = process.argv[2];
const TOUR_DONE = ["link", "template", "create", "edit", "export"];
const STORY = {
  "clipping-reddit": { title: "AITA for labelling my own lunch?", body: "My coworker kept eating my lunch, so I started labelling it. Then he started labelling it too, with his name. So I packed a sandwich full of hot sauce and labelled it with his name. He never touched my lunch again." },
  "clipping-document": { title: "The town that banned Mondays", body: "In a small town, the council voted to skip Mondays for one week as a joke. Shops opened on Tuesday instead. Nobody noticed for three days. Then the bakery ran out of bread, because nobody had baked on the Monday that did not exist." },
};

const browser = await chromium.launch();
const errors = [];
const log = (...a) => console.log(...a);
const balance = async (u) => (await (await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "price", mockUser: u }) })).json()).balance;
const job = async (id) => JSON.parse(await readFile(join(JOBS, id, "job.json"), "utf8").catch(() => readFile(join(JOBS, `${id}.json`), "utf8")));
const ctxFor = async (opts) => {
  const ctx = await browser.newContext(opts);
  await ctx.addCookies([{ name: "zyvo_cookie_consent", value: "declined", url: "http://localhost:5173" }]);
  await ctx.addInitScript((d) => localStorage.setItem("zyvo:clip-tour:guest", JSON.stringify(d)), TOUR_DONE);
  return ctx;
};
const results = [];
const check = (name, ok, got) => { results.push({ name, ok, got }); log(`${ok ? "PASS" : "FAIL"}  ${name}${got !== undefined ? `  (${JSON.stringify(got)})` : ""}`); };

// ------------------------------------------------------------------ 1. FLOW
async function flow(user, tpl, expect) {
  const ctx = await ctxFor({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${user} ${tpl}: ${e.message}`));
  const before = await balance(user);
  await page.goto(`${SITE}?mock=1&mockuser=${user}`, { waitUntil: "networkidle" });
  // a normal user: only the two story templates
  const cards = await page.$$eval('[data-testid^="clip-recipe-"]', (els) => els.map((e) => e.dataset.testid.replace("clip-recipe-", "")));
  check(`${user}: only story templates on the home`, cards.length === 2 && cards.every((c) => c === "clipping-reddit" || c === "clipping-document"), cards);
  await page.click(`[data-testid="clip-recipe-${tpl}"]`);
  await page.waitForSelector('[data-testid="clip-story"]');
  await page.fill('[data-testid="reddit-title"]', STORY[tpl].title);
  await page.fill('textarea[data-testid="clip-story"]', STORY[tpl].body);
  const dir = `artifacts/clipping/r7/flow`;
  await page.screenshot({ path: `${dir}/${user}-${tpl}-1-filled.png` });
  const resp = page.waitForResponse((r) => r.url().startsWith(API) && r.request().postData()?.includes('"render"'));
  await page.click('[data-testid="clip-gen-create"]');
  const rr = await (await resp).json().catch(() => ({}));
  if (expect.render === "402") {
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${dir}/${user}-${tpl}-2-no-credits.png` });
    const text = await page.textContent("body");
    check(`${user} ${tpl}: render refused, not enough credits`, rr.code === "INSUFFICIENT_CREDITS" && /credit/i.test(text), { code: rr.code, balance: rr.balance });
    check(`${user} ${tpl}: balance unchanged`, (await balance(user)) === before, await balance(user));
    await ctx.close();
    return;
  }
  check(`${user} ${tpl}: render charged ${expect.render}`, rr.charged === expect.render && rr.balance === before - expect.render, { charged: rr.charged, balance: rr.balance });
  const id = rr.job?.id;
  const j0 = await job(id);
  check(`${user} ${tpl}: badge on the video = ${expect.badge}`, j0.watermark === expect.badge, j0.watermark);
  // wait for the render, then Edit
  await page.waitForSelector('[data-testid="clip-job-edit"]', { timeout: 300_000 });
  await page.screenshot({ path: `${dir}/${user}-${tpl}-2-done.png` });
  await page.click('[data-testid="clip-job-edit"]');
  await page.waitForSelector('[data-testid="clip-editor-export"]', { timeout: 30_000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${dir}/${user}-${tpl}-3-editor.png` });
  // (round 7 fix) not edited yet: the finished video downloads FREE (no export job, nothing charged)
  const btn = '[data-testid="clip-editor-export"]';
  const label0 = (await page.textContent(btn)).trim();
  const free0 = await page.getAttribute(btn, "data-free");
  const href = await page.getAttribute(btn, "href");
  const b0 = await balance(user);
  check(`${user} ${tpl}: unedited = "Download · Free" (the made video, no charge)`, /Download · Free/.test(label0) && free0 === "true" && Boolean(href), { label: label0, href: Boolean(href), balance: b0 });
  /** make one edit (a caption style), export, wait; returns the export answer */
  const editAndExport = async (style, n) => {
    await page.getByText(style, { exact: true }).first().click();
    await page.waitForTimeout(700);
    const label = (await page.textContent(btn)).trim();
    const before = await balance(user);
    const er = page.waitForResponse((r) => r.url().startsWith(API) && r.request().postData()?.includes('"export"') && !r.request().postData()?.includes("export_quote"));
    await page.click(btn);
    const ej = await (await er).json().catch(() => ({}));
    if (ej.job?.id) {
      for (let i = 0; i < 120; i++) { const x = await job(ej.job.id); if (x.status === "done" || x.status === "failed") break; await page.waitForTimeout(2500); }
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${dir}/${user}-${tpl}-4-export${n}.png` });
      await page.getByRole("button", { name: "Close" }).last().click().catch(() => {});
      await page.waitForTimeout(1200); // the editor asks again whether the next export is free
    }
    return { ej, label, before, after: await balance(user) };
  };
  // first export after an edit: FREE
  const e1 = await editAndExport("Big centre", 1);
  check(`${user} ${tpl}: 1st export after an edit is free (button "${e1.label}")`, e1.ej.charged === 0 && e1.after === e1.before && /Free/.test(e1.label), { charged: e1.ej.charged, balance: e1.after });
  if (e1.ej.job?.id) {
    const x1 = await job(e1.ej.job.id);
    check(`${user} ${tpl}: export badge = ${expect.badge}`, x1.watermark === expect.badge && x1.params?.spec?.watermark === expect.badge, { job: x1.watermark, spec: x1.params?.spec?.watermark });
    check(`${user} ${tpl}: 1st export finished`, x1.status === "done", x1.status);
  }
  // second export (another edit): the normal price, shown on the button
  const e2 = await editAndExport("Bold white", 2);
  if (expect.export === "402") {
    check(`${user} ${tpl}: 2nd export refused, not enough credits`, e2.ej.code === "INSUFFICIENT_CREDITS", { code: e2.ej.code, balance: e2.ej.balance });
  } else {
    check(`${user} ${tpl}: 2nd export costs ${expect.export} (button "${e2.label}")`, e2.ej.charged === expect.export && e2.after === e2.before - expect.export && e2.label.includes(`${expect.export} credits`), { charged: e2.ej.charged, balance: e2.after });
    const x2 = await job(e2.ej.job.id);
    check(`${user} ${tpl}: 2nd export finished`, x2.status === "done", x2.status);
  }
  await ctx.close();
}

if (!only || only === "flow") {
  await mkdir("artifacts/clipping/r7/flow", { recursive: true });
  // the owner test (no mockuser) still sees all 5 templates
  {
    const ctx = await ctxFor({ viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${SITE}?mock=1&mockuser=off`, { waitUntil: "networkidle" });
    const n = await page.$$eval('[data-testid^="clip-recipe-"]', (els) => els.length);
    check("owner (no mock user): all 5 templates", n === 5, n);
    await ctx.close();
  }
  // never paid: 10 credits. Reddit 60 s = 4 -> 6, download free, 1st edited export free -> 6, 2nd export (30 s bucket) 3 -> 3,
  // then Document 60 s = 4 > 3 -> 402 at Make
  await flow("new", "clipping-reddit", { render: 4, export: 3, badge: true });
  await flow("new", "clipping-document", { render: "402" });
  // paid: 200 credits, no badge
  await flow("paid", "clipping-reddit", { render: 4, export: 3, badge: false });
  await flow("paid", "clipping-document", { render: 4, export: 3, badge: false });
}

// ------------------------------------------------------------------ 2. PHONE (390x844)
if (!only || only === "phone") {
  const OUT = "artifacts/clipping/r7/phone";
  await mkdir(OUT, { recursive: true });
  const demo = "demo-reddit-ask-parkour";
  const PAGES = [
    { id: "01-home", q: "?mock=1&mockuser=new" },
    { id: "02-home-scrolled", q: "?mock=1&mockuser=new", scroll: 900 },
    { id: "03-reddit", q: "?new=1&t=clipping-reddit&mock=1&mockuser=new" },
    { id: "04-reddit-options", q: "?new=1&t=clipping-reddit&mock=1&mockuser=new", click: '[data-testid="clip-options"]' },
    { id: "05-reddit-write", q: "?new=1&t=clipping-reddit&mock=1&mockuser=new", click: '[data-testid="reddit-write-open"]' },
    { id: "06-document", q: "?new=1&t=clipping-document&mock=1&mockuser=new" },
    { id: "07-document-options", q: "?new=1&t=clipping-document&mock=1&mockuser=new", click: '[data-testid="clip-options"]' },
    { id: "08-template-menu", q: "?new=1&t=clipping-document&mock=1&mockuser=new", click: '[data-testid="clip-gen-template"]' },
    { id: "09-demo-folder", q: `?demo=${demo}&mock=1&mockuser=new` },
    { id: "10-demo-editor", q: `?demo=${demo}&edit=c1&mock=1&mockuser=new`, wait: 2500 },
    { id: "11-create-lobby", url: "http://localhost:5173/create?mock=1&mockuser=new" },
    { id: "12-home-page", url: "http://localhost:5173/?mock=1&mockuser=new", find: '[data-testid="home-clipping"]' },
  ];
  const ctx = await ctxFor({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  for (const p of PAGES) {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`phone ${p.id}: ${e.message}`));
    await page.goto(p.url ?? `${SITE}${p.q}`, { waitUntil: "networkidle" }).catch(() => {});
    await page.waitForTimeout(p.wait ?? 1200);
    if (p.click) { await page.click(p.click).catch((e) => errors.push(`phone ${p.id}: click ${e.message.split("\n")[0]}`)); await page.waitForTimeout(600); }
    if (p.scroll) { await page.evaluate((y) => { window.scrollBy(0, y); document.querySelector("main")?.scrollBy?.(0, y); document.querySelectorAll("*").forEach((e) => { if (e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) e.scrollBy(0, y); }); }, p.scroll); await page.waitForTimeout(1200); }
    if (p.find) { const el = await page.$(p.find); if (el) { await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(1000); } else errors.push(`phone ${p.id}: ${p.find} missing`); }
    // anything wider than the screen (cut off) that is not inside a sideways scroller
    const wide = await page.evaluate(() => {
      const W = innerWidth, out = [];
      const scrolls = (el) => { for (let e = el.parentElement; e; e = e.parentElement) { const s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) return true; } return false; };
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height && (r.right > W + 1 || r.left < -1) && !scrolls(el) && getComputedStyle(el).position !== "fixed") out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} ${Math.round(r.left)}..${Math.round(r.right)}`);
      }
      return { page: document.documentElement.scrollWidth, list: out.slice(0, 6) };
    });
    check(`phone ${p.id}: nothing cut off sideways`, wide.page <= 391 && !wide.list.length, wide.page > 391 || wide.list.length ? wide : undefined);
    await page.screenshot({ path: `${OUT}/${p.id}.png` });
    await page.close();
  }
  await ctx.close();
}

await browser.close();
if (errors.length) { log("\nPAGE ERRORS:"); errors.forEach((e) => log("  " + e)); }
const bad = results.filter((r) => !r.ok);
log(`\n${results.length - bad.length}/${results.length} passed`);

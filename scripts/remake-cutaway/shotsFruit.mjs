// Real screenshots of the live AI Fruit page for a remake ($0, read-only, logged out): node shotsFruit.mjs <episode dir> [probe]
//   probe: one screenshot + the page's text fields, to see what is there. Without it: typing frames of STORY into the story box.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const puppeteer = createRequire("C:/Users/Public/Zylo-contentmachine/content/studio-worker/proto/package.json")("puppeteer-core");
const out = path.join(path.resolve(process.argv[2]), "assets", "shots");
fs.mkdirSync(out, { recursive: true });
const probe = process.argv[3] === "probe";
const STORY = process.env.STORY ?? "A poor strawberry is betrayed by his rich banana brother over the family fortune.";
const SEL = process.env.SEL ?? "textarea";
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const p = await browser.newPage();
await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 2 });
await p.setCookie({ name: "zyvo_cookie_consent", value: "declined", domain: "tryzyvo.com", path: "/" });
await p.goto("https://tryzyvo.com/workspace/ai-fruit-story", { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 5000));
await p.click('button[aria-label="Close"]').catch(() => {});
const clickText = (t) => p.evaluate((t) => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim().startsWith(t)); if (b) b.click(); return !!b; }, t);
console.log("decline", await clickText("Decline"));
await new Promise((r) => setTimeout(r, 800));
if (process.env.TAB) { console.log("tab", await clickText(process.env.TAB)); await new Promise((r) => setTimeout(r, 1200)); }
if (probe) {
  await p.screenshot({ path: `${out}/fruit_probe.png` });
  const f = await p.evaluate(() => [...document.querySelectorAll("textarea,input[type=text],input:not([type])")].map((e) => { const r = e.getBoundingClientRect(); return { tag: e.tagName, id: e.id, ph: e.placeholder, x: r.x, y: r.y, w: r.width, h: r.height }; }));
  console.log(JSON.stringify(f, null, 1));
} else {
  await p.click(SEL).catch((e) => console.log("no box:", e.message));
  await p.screenshot({ path: `${out}/fruit_00.png` });
  const per = Math.ceil(STORY.length / 20);
  for (let i = 1; i <= STORY.length; i++) {
    await p.keyboard.type(STORY[i - 1]);
    if (i % per === 0 || i === STORY.length) await p.screenshot({ path: `${out}/fruit_${String(Math.ceil(i / per)).padStart(2, "0")}.png` });
  }
  const box = await p.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height }; }, SEL);
  fs.writeFileSync(`${out}/fruit.json`, JSON.stringify({ story: STORY, box, frames: Math.ceil(STORY.length / per) + 1 }));
  console.log("box", box);
}
await browser.close();

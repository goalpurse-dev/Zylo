// Real screenshots of the site for the remake (local dev server on 5173, $0): node shots.mjs <episode dir>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const puppeteer = createRequire("C:/Users/Public/Zylo-contentmachine/content/studio-worker/proto/package.json")("puppeteer-core");
const out = path.join(path.resolve(process.argv[2]), "assets", "shots");
fs.mkdirSync(out, { recursive: true });
const TOPIC = "How a French drain keeps a basement dry";
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const open = async (url) => {
  const p = await browser.newPage();
  await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 2 });
  // no cookie card (it blurs the whole page behind it)
  await p.setCookie({ name: "zyvo_cookie_consent", value: "declined", domain: "localhost", path: "/" });
  await p.goto(`http://localhost:5173${url}`, { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 4500));
  return p;
};
let p = await open("/");
await p.click('button[aria-label="Close"]').catch(() => {});   // the Long Form launch popup
await new Promise((r) => setTimeout(r, 1200));
await p.screenshot({ path: `${out}/home.png` }); await p.close();
p = await open("/signup"); await p.screenshot({ path: `${out}/signup.png` }); await p.close();
p = await open("/workspace/cutaway-explainer");
await p.click("#cutaway-topic").catch((e) => console.log("no topic box:", e.message));
await p.screenshot({ path: `${out}/cutaway_00.png` });
for (let i = 1; i <= TOPIC.length; i++) {
  await p.keyboard.type(TOPIC[i - 1]);
  if (i % 2 === 0 || i === TOPIC.length) await p.screenshot({ path: `${out}/cutaway_${String(Math.ceil(i / 2)).padStart(2, "0")}.png` });
}
const box = await p.evaluate(() => { const r = document.querySelector("#cutaway-topic")?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height }; });
fs.writeFileSync(`${out}/cutaway.json`, JSON.stringify({ topic: TOPIC, box, frames: Math.ceil(TOPIC.length / 2) + 1 }));
await p.close();
await browser.close();
console.log("shots in", out, box);

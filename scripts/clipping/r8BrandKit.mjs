// CLIPPING r8: the brand kit END TO END on a story video (owner 2026-12-09). FREE: mock mode, the laptop renderer.
// In the real page: save a kit (a logo, Bold white captions, 130 %, Top, top-left corner, pink), make a 30 s Reddit Story
// with it, then check the finished video: the logo in its corner, the captions high on the frame, in pink, bigger.
//   node scripts/clipping/r8BrandKit.mjs     -> artifacts/clipping/r8/brandkit/ (frames, page shots, result.json)
import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { FFMPEG, run } from "./render.mjs";

const SITE = "http://localhost:5173/create/clipping";
const OUT = resolve("artifacts/clipping/r8/brandkit");
const JOBS = resolve("artifacts/clipping/local/jobs");
const PINK = "#FF5C8A";
await mkdir(OUT, { recursive: true });
// a logo nobody can miss: a bright cyan block
const logo = join(OUT, "test-logo.png");
await run(FFMPEG, ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x00E5FF:s=400x160", "-frames:v", "1", logo]);

const results = [];
const check = (name, ok, got) => { results.push({ name, ok, got }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${got !== undefined ? `  ${JSON.stringify(got)}` : ""}`); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
await ctx.addCookies([{ name: "zyvo_cookie_consent", value: "declined", url: "http://localhost:5173" }]);
await ctx.addInitScript(() => { for (const u of ["guest", "local"]) localStorage.setItem(`zyvo:clip-tour:${u}`, JSON.stringify(["link", "template", "create", "edit", "export"])); });
const page = await ctx.newPage();
await page.goto(`${SITE}?mock=1&mockuser=paid&new=1&t=clipping-reddit`);
await page.waitForSelector("[data-testid=clip-gen-summary]");
await page.waitForTimeout(1500);

// 1. the kit
await page.click("[data-testid=clip-brandkit-tile]");
await page.click("[data-testid=clip-brandkit-new]");
await page.waitForSelector("[data-testid=clip-brandkit-modal]");
await page.locator("[data-testid=clip-modal] input").first().fill("Test brand");
await page.locator("[data-testid=clip-modal] input[type=file]").first().setInputFiles(logo);
await page.waitForSelector("[data-testid=clip-modal] img[src^='data:image']", { timeout: 30_000 });
await page.getByRole("radio", { name: "Top left" }).click();
await page.click("[data-testid=clip-kit-style-bold]");
await page.evaluate(() => { const r = document.querySelector("[data-testid=clip-modal] input[type=range]"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(r, "1.3"); r.dispatchEvent(new Event("input", { bubbles: true })); });
await page.getByRole("radio", { name: "Top", exact: true }).click();
await page.click(`[aria-label="Keyword colour ${PINK}"]`);
await page.waitForTimeout(800);
await page.screenshot({ path: join(OUT, "1-kit.png") });
await page.click("[data-testid=clip-brandkit-save]");
await page.waitForTimeout(800);
check("kit saved and picked", (await page.textContent("[data-testid=clip-brandkit-tile]")).includes("Test brand"));

// 2. the story (30 s)
await page.fill("[data-testid=reddit-title]", "TIFU by teaching my grandma to use voice messages");
await page.fill("[data-testid=clip-story]", "Last week I showed my grandma how to send voice messages. She loved it. Now I get one every morning at six. Yesterday she sent me a four minute message of her cat purring, followed by a whisper that said, he says good morning too. Honestly, best alarm clock I have ever had.");
await page.click("[data-testid=clip-options]");
await page.getByRole("button", { name: "30s", exact: true }).first().click();
await page.waitForTimeout(500);
const summary = (await page.innerText("[data-testid=clip-gen-summary]")).replace(/\s+/g, " ");
check("Summary: 30 s, 3 credits, brand kit Free", /Video · 30 s 3 credits/.test(summary) && /Brand kit Free/.test(summary) && /Create · 3 credits/.test(summary), summary.slice(0, 220));
await page.screenshot({ path: join(OUT, "2-page.png") });
const req = page.waitForRequest((r) => r.url().includes("8803") && (r.postData() ?? "").includes('"render"'));
await page.click("[data-testid=clip-gen-create]");
const body = JSON.parse((await req).postData());
check("render request carries the kit (logo upload, corner, size, position, colour, caption style)", body.options?.brand?.logoUpload && body.options.brand.corner === "tl" && body.options.brand.scale === 1.3 && body.options.brand.position === "top" && body.options.brand.accent === PINK && body.options.captionStyle === "bold", { brand: body.options?.brand, captionStyle: body.options?.captionStyle });

// 3. wait for the laptop render
let job = null;
for (let i = 0; i < 240; i++) {
  await page.waitForTimeout(2500);
  const latest = readdirSync(JOBS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    .map((d) => ({ d, f: join(JOBS, d, "job.json") })).filter((x) => existsSync(x.f));
  const found = [];
  for (const x of latest) { try { const j = JSON.parse(await readFile(x.f, "utf8")); if (j.params?.options?.brand?.accent === PINK && String(j.params?.story?.text ?? "").includes("grandma")) found.push(j); } catch { /* writing */ } }
  job = found.sort((a, b) => String(b.created_at ?? b.id).localeCompare(String(a.created_at ?? a.id)))[0] ?? null;
  if (job && (job.status === "done" || job.status === "failed")) break;
}
check("the video finished", job?.status === "done", job?.status ?? null);
await page.screenshot({ path: join(OUT, "3-done.png") });
await browser.close();

if (job?.status === "done") {
  const video = join(JOBS, job.id, "video.mp4");
  const at = Math.max(4, (job.result?.cardEnd ?? 3) + 2.5);
  const frame = join(OUT, "frame.png");
  await run(FFMPEG, ["-v", "error", "-y", "-ss", String(at), "-i", video, "-frames:v", "1", frame]);
  await run(FFMPEG, ["-v", "error", "-y", "-ss", String(at), "-i", video, "-frames:v", "1", "-vf", "scale=540:-2", join(OUT, "frame_small.jpg")]);
  // raw pixels of the frame (1080x1920 rgb)
  const raw = join(OUT, "frame.rgb");
  await run(FFMPEG, ["-v", "error", "-y", "-i", frame, "-f", "rawvideo", "-pix_fmt", "rgb24", raw]);
  const px = await readFile(raw);
  const W = 1080, H = 1920;
  const count = (x0, y0, x1, y1, f) => { let n = 0; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * W + x) * 3; if (f(px[i], px[i + 1], px[i + 2])) n++; } return n; };
  const cyan = (r, g, b) => r < 60 && g > 190 && b > 220;
  const pink = (r, g, b) => r > 220 && g < 130 && g > 50 && b > 100 && b < 180;
  const white = (r, g, b) => r > 235 && g > 235 && b > 235;
  // the logo: 170 px wide at (60, 180) = top left
  const logoTL = count(60, 180, 230, 250, cyan), logoTR = count(W - 370, 180, W - 200, 250, cyan);
  check("logo in the top-left corner (not top-right)", logoTL > 1000 && logoTR < 50, { logoTL, logoTR });
  // captions at "top" (centre line y 560): white / pink text in the top band, none at the old bottom line (1250)
  let bestPink = 0, bestFrame = null;
  for (const t of [at, at + 1.3, at + 2.6, at + 3.9, at + 5.2, at + 6.5]) {
    const f = join(OUT, `f_${t.toFixed(1)}.rgb`);
    await run(FFMPEG, ["-v", "error", "-y", "-ss", String(t), "-i", video, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", f]);
    const p = await readFile(f);
    let n = 0; for (let y = 430; y < 700; y += 2) for (let x = 60; x < 1000; x += 2) { const i = (y * W + x) * 3; if (pink(p[i], p[i + 1], p[i + 2])) n++; }
    if (n > bestPink) { bestPink = n; bestFrame = t; }
  }
  const topText = count(60, 430, 1000, 700, white), lowText = count(60, 1150, 1000, 1350, white);
  check("captions sit at the top (Top position), not at the bottom line", topText > 400 && topText > lowText * 3, { topText, lowText });
  check("the kit colour (pink) shows in the captions", bestPink > 150, { bestPink, at: bestFrame });
  if (bestFrame) await run(FFMPEG, ["-v", "error", "-y", "-ss", String(bestFrame), "-i", video, "-frames:v", "1", "-vf", "scale=540:-2", join(OUT, "frame_pink.jpg")]);
  // the caption size: the ASS file asks for 130 %
  const ass = await readFile(join(JOBS, job.id, "work", "captions.ass"), "utf8").catch(() => "");
  check("caption size 130 % (and Bold white style) in the captions file", /\\fscx13\d/.test(ass) && /Style: Cap,Anton,148/.test(ass), { scale: ass.match(/\\fscx\d+/)?.[0], style: ass.match(/Style: Cap,[^,]+,\d+/)?.[0] });
}
await writeFile(join(OUT, "result.json"), JSON.stringify({ job: job?.id, results }, null, 1));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);

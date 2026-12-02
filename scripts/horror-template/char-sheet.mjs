// Free check of the character kit: one sheet of the heroes' expressions, the 9 villains and the side characters.
//   node scripts/horror-template/char-sheet.mjs [out.png]
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, '../../artifacts/horror-template/characters.png'));
const html = `<!doctype html><canvas id="c" width="2400" height="2160"></canvas><script type="module">
import { drawBust, drawPerson, VILLAINS, HEROES, SIDES, EXPRESSIONS } from './characters.js';
const c = document.getElementById('c'); const ctx = c.getContext('2d');
ctx.fillStyle = '#1a1c24'; ctx.fillRect(0, 0, 2400, 2160);
const label = (t, x, y) => { ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(t, x, y); };
EXPRESSIONS.forEach((e, i) => { drawBust(ctx, 150 + i * 300, 520, 0.62, HEROES.maya, { expr: e, t: 0.6 }); label(e, 150 + i * 300, 560); });
Object.entries(VILLAINS).forEach(([id, v], i) => { const x = 133 + i * 266; drawBust(ctx, x, 1100, 0.55, v, { expr: 'calm', t: 1 }); label(v.name, x, 1140); });
Object.entries(HEROES).forEach(([id, h], i) => { const x = 120 + i * 200; drawBust(ctx, x, 1560, 0.4, h, { expr: ['scared', 'crying', 'sweating', 'shocked', 'shut', 'calm'][i], t: 0.4 }); label(id, x, 1590); });
Object.entries(SIDES).forEach(([id, h], i) => { const x = 1330 + i * 180; drawBust(ctx, x, 1560, 0.36, h, { expr: 'calm', t: 0.4 }); label(id, x, 1590); });
['under-the-bed', 'last-train', 'doorbell-cam', 'night-shift'].forEach((id, i) => drawPerson(ctx, 300 + i * 260, 2120, 0.92, VILLAINS[id], { t: 1, stride: 0.3 }));
drawPerson(ctx, 1500, 2120, 0.92, HEROES.leo, { expr: 'scared', t: 1 });
drawPerson(ctx, 1800, 2120, 0.92, SIDES.officer, { t: 1 });
window.done = c.toDataURL('image/png').split(',')[1];
</script>`;
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL === 'none' ? undefined : 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 2400, height: 2160 } });
page.on('pageerror', (e) => console.error(e));
await page.route('https://chars.invalid/**', async (r) => {
  const p = new URL(r.request().url()).pathname;
  if (p === '/') return r.fulfill({ contentType: 'text/html', body: html });
  return r.fulfill({ contentType: 'text/javascript', body: await readFile(join(here, p.slice(1))) });
});
await page.goto('https://chars.invalid/');
await page.waitForFunction(() => window.done, null, { timeout: 20000 });
await writeFile(out, Buffer.from(await page.evaluate(() => window.done), 'base64'));
await browser.close();
console.log(out);

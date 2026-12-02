// Free check of the Scary Stories sets: paints every set (with and without the threat) in headless Chrome and saves
// one PNG each plus a contact sheet per story.  node scripts/horror-template/set-stills.mjs [outDir]
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, '../../artifacts/horror-template/set-stills'));
await mkdir(out, { recursive: true });
const page$ = `<!doctype html><meta charset="utf-8"><canvas id="c" width="720" height="1280"></canvas>
<script type="module">
import { SETS } from './sets.js';
window.SETS_LIST = Object.entries(SETS).map(([id, s]) => [id, s.story]);
window.paintSet = (id, options) => {
  const c = document.getElementById('c');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 720, 1280);
  SETS[id].paint(ctx, options);
  return c.toDataURL('image/png').split(',')[1];
};
</script>`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  page.on('pageerror', (e) => console.error(e));
  await page.route('https://sets.invalid/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: page$ });
    return route.fulfill({ contentType: 'text/javascript', body: await readFile(join(here, path.slice(1))) });
  });
  await page.goto('https://sets.invalid/');
  await page.waitForFunction(() => window.SETS_LIST);
  const list = await page.evaluate(() => window.SETS_LIST);
  const byStory = {};
  for (const [id, story] of list) {
    for (const threat of [0, 1]) {
      const png = await page.evaluate(([id, threat]) => window.paintSet(id, { threat, t: 2, near: 0.7 }), [id, threat]);
      const file = join(out, `${story}--${id}--${threat ? 'threat' : 'empty'}.png`);
      await writeFile(file, Buffer.from(png, 'base64'));
      (byStory[story] ??= []).push(file);
    }
  }
  for (const [story, files] of Object.entries(byStory)) {
    const args = ['-v', 'error', '-y'];
    for (const f of files) args.push('-i', f);
    const scaled = files.map((_, i) => `[${i}:v]scale=200:-2[s${i}]`).join(';');
    const inputs = files.map((_, i) => `[s${i}]`).join('');
    args.push('-filter_complex', `${scaled};${inputs}xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % 2) * 200 + Math.floor(i / 2) * 400}_0`).join('|')}`, join(out, `sheet-${story}.png`));
    const r = spawnSync('ffmpeg', args, { windowsHide: true });
    if (r.status !== 0) console.error(r.stderr.toString());
  }
  console.log(out);
} finally {
  await browser.close();
}

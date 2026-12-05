// NIGHTMARE WHEEL: one headless Chrome page that serves our code (/code/*), the assets (/assets/*) and the Anton font,
// for the sheets, the room pictures and the video frames. CPU only (no GPU needed for flat 2D).
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const assets = resolve(root, 'assets/nightmare-wheel');
const font = resolve(process.env.SCARY_FONT ?? join(root, 'render-worker/assets/fonts/Anton-Regular.ttf'));
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

/** open a page with a canvas#frame of width x height and `module` (a file in this folder) loaded */
export async function openPage({ width = 1080, height = 1920, module = 'page.js' } = {}) {
  const browser = await chromium.launch({ ...(process.env.CHROME_CHANNEL === 'none' ? {} : { channel: process.env.CHROME_CHANNEL ?? 'chrome' }), headless: true, ...(process.env.CHROME_ARGS ? { args: process.env.CHROME_ARGS.split(' ') } : {}) });
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('page:', m.text()); });
  const html = `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Anton;src:url("/anton.ttf")}html,body{margin:0;background:#000}</style><canvas id="frame" width="${width}" height="${height}"></canvas><script type="module" src="/code/${module}"></script>`;
  await page.route('https://nw.invalid/**', async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    try {
      if (path === '/') return await route.fulfill({ contentType: 'text/html', body: html });
      if (path === '/anton.ttf') return await route.fulfill({ contentType: 'font/ttf', body: await readFile(font) });
      if (path.startsWith('/code/')) return await route.fulfill({ contentType: TYPES[extname(path)] ?? 'text/plain', body: await readFile(join(here, path.slice(6))) });
      if (path.startsWith('/assets/')) return await route.fulfill({ contentType: TYPES[extname(path)] ?? 'text/plain', body: await readFile(join(assets, path.slice(8))) });
      return await route.fulfill({ status: 404, body: 'not found' });
    } catch { return route.fulfill({ status: 404, body: 'missing' }); }
  });
  await page.goto('https://nw.invalid/');
  await page.waitForFunction(() => window.nwReady === true, null, { timeout: 30000 });
  await page.evaluate(() => document.fonts.load('60px Anton'));
  return { page, browser, close: () => browser.close() };
}

/** a PNG of the canvas */
export async function canvasPng(page) {
  const b64 = await page.evaluate(() => document.getElementById('frame').toDataURL('image/png').split(',')[1]);
  return Buffer.from(b64, 'base64');
}

// (owner 2026-12-20) "signed-out visitors and Google should see the pre-built page content straight away, with no blank
// wait and no flash of the old design"; the real creator count in the pre-built pages; the 13 lost Home links back.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { drawBehind, drawnEnough, textLength } from "../src/lib/drawBehind.js";
import { HOME_MAKER_LINKS } from "../src/data/homeMakerLinks.js";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const gen = src("scripts/generateSeoHtml.js");
const V2_GUARD = JSON.parse(gen.match(/export const V2_GUARD = ("(?:[^"\\]|\\.)*");/)[1]);

function runGuard(storage) {
  const dom = new JSDOM("<!doctype html><html><head></head><body><div id=\"root\"><h1>Page</h1></div></body></html>", { url: "https://www.tryzyvo.com/in-this-town-story-video-maker", runScripts: "outside-only" });
  for (const [k, v] of Object.entries(storage)) dom.window.localStorage.setItem(k, v);
  dom.window.eval(V2_GUARD);
  const d = dom.window.document;
  return { shell: d.documentElement.getAttribute("data-shell") === "true", hidden: Boolean(d.getElementById("shell-hide")) };
}

test("a signed-out visitor sees the pre-rendered page at once (first visit and every later one)", () => {
  assert.deepEqual(runGuard({}), { shell: false, hidden: false });
  assert.deepEqual(runGuard({ zyvo_studio_v2_guest: JSON.stringify({ allowed: true, at: 1 }) }), { shell: false, hidden: false });
});

test("the page waits hidden only where the app draws something else: a saved session, or a visitor told no", () => {
  assert.deepEqual(runGuard({ "sb-ilpiwoxubnevmxxikyvx-auth-token": "{}" }), { shell: true, hidden: true });
  assert.deepEqual(runGuard({ zyvo_studio_v2_guest: JSON.stringify({ allowed: false, at: 1 }) }), { shell: true, hidden: true });
  // an old account answer left after signing out doesn't hide the page by itself
  assert.deepEqual(runGuard({ zyvo_studio_v2_v1: JSON.stringify({ userId: "u", allowed: true }) }), { shell: false, hidden: false });
});

test("the pre-render draws the signed-out page (the new interface while guests are told yes), every page written once", () => {
  const v2 = src("src/lib/studioV2.js");
  assert.match(v2, /export const PRERENDER_GUEST_V2 = true;/);
  assert.match(v2, /const guestGuess = \(\) => \{ if \(SSR\) return PRERENDER_GUEST_V2;/);
  assert.match(src("src/entry-server.jsx"), /if \(piped\) return;\s+piped = true;\s+pipe\(writable\);/);
  // Home hydrates inside the new layout, so its code is fetched before hydrating
  assert.match(src("src/lib/splitChunks.js"), /export const LayoutStudio = preloadableLazy\(\(\) => import\("\.\.\/pages\/workspace\/layoutStudio\.jsx"\)\);/);
  assert.match(src("src/lib/splitChunks.js"), /\? \[WorkspaceLayout\.preload\(\), LayoutStudio\.preload\(\), HomeV2\.preload\(\)\]/);
  assert.match(src("src/pages/workspace/layout.jsx"), /import \{ LayoutStudio \} from "\.\.\/\.\.\/lib\/splitChunks\.js";/);
});

test("a hidden (signed-in) page fetches the app script as soon as the document is read, not after 3 s", () => {
  assert.match(gen, /document\.addEventListener\("DOMContentLoaded",function\(\)\{if\(document\.documentElement\.getAttribute\("data-shell"\)==="true"\)go\(\)\}\);/);
});

function page(serverText) {
  const dom = new JSDOM(`<!doctype html><html><body><div id="root"><main><style>.x{}</style><h1>${serverText}</h1></main></div></body></html>`, { pretendToBeVisual: true });
  return { dom, doc: dom.window.document, win: dom.window };
}
const frames = (win, n = 3) => new Promise((resolve) => { const step = (k) => (k ? win.requestAnimationFrame(() => step(k - 1)) : resolve()); step(n); });

test("textLength counts what a visitor reads (no <style> / <script>)", () => {
  const { doc } = page("Hello town");
  assert.equal(textLength(doc.getElementById("root")), "Hellotown".length + 1);
});

test("a page that isn't hydrated keeps its server HTML on screen until the app has drawn it, then swaps", async () => {
  const words = "Turn one sentence into a viral In this town story video";
  const { doc, win } = page(words);
  const shown = doc.getElementById("root");
  let next;
  drawBehind(shown, (el) => { next = el; el.innerHTML = '<div data-app-fallback="true"><span></span></div>'; }, { maxWaitMs: 5000 });
  // the twin comes first, so the app's getElementById("root") finds it; it is hidden while it draws
  assert.equal(doc.getElementById("root"), next);
  assert.match(next.getAttribute("style"), /visibility: ?hidden/);
  await frames(win);
  assert.ok(shown.isConnected, "the loading spinner is never shown: the server page stays");
  next.innerHTML = `<main><h1>${words.slice(0, 20)}</h1></main>`; // too little of the page yet
  await frames(win);
  assert.ok(shown.isConnected);
  next.innerHTML = `<main><h1>${words}</h1></main>`;
  await frames(win, 4);
  assert.equal(shown.isConnected, false, "swapped once drawn");
  assert.equal(next.getAttribute("style"), null);
  assert.equal(next.getAttribute("data-drawing"), null);
  assert.equal(doc.querySelectorAll("#root").length, 1);
});

test("a page that draws less than the server page swaps anyway after the wait", async () => {
  const { doc, win } = page("A long server page with plenty of words in it");
  const shown = doc.getElementById("root");
  drawBehind(shown, (el) => { el.innerHTML = "<p>Hi</p>"; }, { maxWaitMs: 50 });
  await new Promise((r) => win.setTimeout(r, 120));
  assert.equal(shown.isConnected, false);
  assert.equal(doc.querySelectorAll("#root").length, 1);
});

test("a slow phone: past the wait, the server page still stays while the app shows its loading spinner", async () => {
  const words = "A long server page with plenty of words in it";
  const { doc, win } = page(words);
  const shown = doc.getElementById("root");
  let next;
  drawBehind(shown, (el) => { next = el; el.innerHTML = '<div data-app-fallback="true"></div>'; }, { maxWaitMs: 50 });
  await new Promise((r) => win.setTimeout(r, 150));
  assert.ok(shown.isConnected, "no spinner swap, even after the wait");
  next.innerHTML = `<main><h1>${words}</h1></main>`; // the page's code came
  await frames(win, 4);
  assert.equal(shown.isConnected, false);
});

test("the swap waits until the twin's heading sits where the visitor sees it (a late bar settles out of sight)", async () => {
  const words = "Make more videos every month with plenty of words";
  const { doc, win } = page(words);
  const shown = doc.getElementById("root");
  const at = (el, top) => { el.getBoundingClientRect = () => ({ top, left: 0, width: 300, height: 40, bottom: top + 40, right: 300 }); };
  at(shown.querySelector("h1"), 160);
  let next;
  drawBehind(shown, (el) => { next = el; el.innerHTML = `<main><h1>${words}</h1></main>`; at(el.querySelector("h1"), 123); }, { alignWaitMs: 5000 });
  await frames(win, 4);
  assert.ok(shown.isConnected, "37 px off: not yet");
  next.querySelector("main").insertAdjacentHTML("afterbegin", "<div>bar</div>"); // the bar comes: the heading moves to 160
  at(next.querySelector("h1"), 160);
  await frames(win, 4);
  assert.equal(shown.isConnected, false, "same spot: swapped");
});

test("a heading that never lines up still swaps after the short wait", async () => {
  const words = "Make more videos every month with plenty of words";
  const { doc, win } = page(words);
  const shown = doc.getElementById("root");
  shown.querySelector("h1").getBoundingClientRect = () => ({ top: 160 });
  drawBehind(shown, (el) => { el.innerHTML = `<main><h1>${words}</h1></main>`; el.querySelector("h1").getBoundingClientRect = () => ({ top: 367 }); }, { alignWaitMs: 60 });
  await new Promise((r) => win.setTimeout(r, 200));
  assert.equal(shown.isConnected, false);
});

test("drawnEnough: a loading fallback anywhere in the twin means not yet", () => {
  const { doc } = page("x");
  const el = doc.createElement("div");
  el.innerHTML = '<p>plenty of text here</p><div data-app-fallback="true"></div>';
  assert.equal(drawnEnough(el, 1), false);
  el.querySelector("[data-app-fallback]").remove();
  assert.equal(drawnEnough(el, 1), true);
  assert.match(src("src/App.jsx"), /<div data-app-fallback="true" className="min-h-screen flex items-center justify-center/);
  assert.match(src("src/main.jsx"), /drawBehind\(container, \(next\) => ReactDOM\.createRoot\(next\)\.render\(app\)\);/);
});

test("the first draw of a pre-rendered page leaves the visitor's scroll alone", () => {
  assert.match(src("src/components/ScrollToTop.jsx"), /if \(firstDraw\) \{ firstDraw = false; return; \}/);
});

test("the creator count: the build asks the database, the fallback is today's real number", () => {
  const cc = src("src/lib/creatorCount.js");
  assert.match(cc, /const LAST_KNOWN = 46000;/);
  assert.match(cc, /useState\(cached \?\? AT_BUILD\)/);
  const vite = src("vite.config.js");
  assert.match(vite, /__CREATOR_COUNT__: JSON\.stringify\(command === "build" \? await creatorCountAtBuild/);
  assert.match(vite, /rest\/v1\/rpc\/public_creator_count/);
});

test("Home links every video maker it linked before 17 Dec, plus In This Town, in the first render", () => {
  const lost = ["/2am-worlds-ai-generator", "/ai-fruit-story-maker", "/ai-stickman-video-generator", "/behind-the-scenes-video-maker", "/blocky-story-video-maker", "/cartoon-drive-by-video-maker", "/clay-rescue-maker", "/long-form", "/micro-camera-animal-maker", "/workspace/ai-cooking-matic", "/workspace/cutaway-explainer", "/workspace/image-generator", "/workspace/video-generator"];
  const to = HOME_MAKER_LINKS.map((l) => l.to);
  for (const p of lost) assert.ok(to.includes(p), p);
  assert.equal(to[0], "/in-this-town-story-video-maker");
  assert.equal(new Set(to).size, to.length);
  const home = src("src/components/landing-home/LandingHome.jsx");
  assert.match(home, /data-testid="home-maker-links"/);
  // outside any <Part>: drawn in the first render, so the pre-rendered Home has the links
  assert.ok(home.indexOf("home-maker-links") > home.lastIndexOf("</Part>"));
});

test("the pre-rendered pages carry every chunk stylesheet and /pricing's heading font (no jump when the app's code comes)", () => {
  assert.match(gen, /const template = withChunkStyles\(readFileSync\(indexTemplatePath, "utf8"\)\);/);
  assert.match(gen, /fontHref: metadata\?\.fontHref \|\| workspacePolicy\?\.fontHref/);
  assert.match(src("src/data/routeSeoPolicy.js"), /fontHref: "https:\/\/fonts\.googleapis\.com\/css2\?family=Barlow\+Condensed:wght@700;800&display=swap"/);
  assert.match(src("src/pages/Pricing.jsx"), /family=Barlow\+Condensed:wght@700;800&display=swap/, "the same font the page adds");
});

test("the Christmas top bar keeps its space until the deal's first tick (it closed up for one frame: a 37 px jump)", () => {
  const x = src("src/lib/useXmasDeal.js");
  assert.match(x, /tick\(\);\s+setDecided\(true\);/);
  assert.match(x, /ready: !account\.loading && deal\.decided,/);
  assert.match(src("src/components/launch/AnnouncementBar.jsx"), /!xmas\.ready\) return <div aria-hidden="true"[^>]*data-testid="launch-bar-space"/);
});

test("the Christmas bar itself keeps its height for its own first frame", () => {
  assert.match(src("src/components/NewsBar.jsx"), /if \(!decided\) return <div aria-hidden="true"[^>]*data-testid="launch-bar-space">/);
});

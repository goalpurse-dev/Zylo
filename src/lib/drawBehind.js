// (owner 2026-12-20: "signed-out visitors and Google should see the pre-built page content straight away, with no
// blank wait and no flash") A pre-rendered page that is not hydrated (most of them: publicSeoMetadata.js inlineContent
// is the opt-in) used to be hidden, or replaced by the app's loading spinner while the page's code arrived. Now the
// server HTML stays on screen; the app draws the same page in a hidden twin #root placed before it (so the app's own
// getElementById("root") finds the twin), and the twin takes its place once it has really drawn: no loading spinner
// inside it and at least `minShare` of the server page's text. After `maxWaitMs` a page that draws less text swaps
// too, but never while the twin still shows a loading spinner: on a slow phone the server page stays until the
// page's code has come (tested at 1.5 s per script file: the server page stayed on screen until the app drew, 13.7 s).

/** the visible text of an element, without <style> / <script> contents */
export function textLength(el) {
  let n = 0;
  const walker = el.ownerDocument.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const tag = t.parentNode?.nodeName;
    if (tag !== "STYLE" && tag !== "SCRIPT") n += t.nodeValue.trim().length;
  }
  return n;
}

export const DRAWING_STYLE = "position:fixed;inset:0;visibility:hidden;overflow:hidden;pointer-events:none;z-index:-1";

/** the twin is ready: nothing of it is a loading fallback and it carries enough of the page's text */
export const drawnEnough = (next, target) => !next.querySelector("[data-app-fallback]") && textLength(next) >= target;

/** where the page's main heading sits inside a root (px from the root's top), or null without one */
export function headingOffset(root) {
  const h = root.querySelector("h1");
  return h ? h.getBoundingClientRect().top - root.getBoundingClientRect().top : null;
}
/** the twin's heading is where the visitor sees it now (so the swap moves nothing), or there is no heading to compare */
export const sameSpot = (shown, next, tolerance = 4) => {
  const a = headingOffset(shown), b = headingOffset(next);
  return a == null || b == null || Math.abs(a - b) <= tolerance;
};

/**
 * render(next) draws the app into the twin; returns the twin. Once drawn, the swap also waits (up to `alignWaitMs`)
 * until the twin's main heading is in the same place as the visible one: a bar or banner the app adds a moment later
 * settles in the hidden twin instead of pushing the visible page (measured 2026-12-20 on /pricing: a 37-40 px dip; on a
 * computer its top bar came ~1.1 s after the page had drawn, so the wait is 2.5 s).
 */
export function drawBehind(shown, render, { minShare = 0.6, maxWaitMs = 8000, alignWaitMs = 2500 } = {}) {
  const doc = shown.ownerDocument;
  const win = doc.defaultView;
  const next = doc.createElement("div");
  next.id = "root";
  next.setAttribute("data-drawing", "true");
  next.style.cssText = DRAWING_STYLE;
  shown.before(next);
  const target = textLength(shown) * minShare;
  let done = false;
  let queued = false;
  let waited = false; // past maxWaitMs: a drawn page with less text than the server page swaps too (never a spinner)
  let aligned = false; // past alignWaitMs after the twin was drawn: swap even if the heading sits elsewhere
  let alignTimer = null;
  const swap = () => {
    if (done) return;
    done = true;
    observer.disconnect();
    win.clearTimeout(timer);
    win.clearTimeout(alignTimer);
    shown.remove();
    next.removeAttribute("style");
    next.removeAttribute("data-drawing");
  };
  // checked once a frame at most (a drawing page changes a lot); the swap happens on the next frame, after the paint
  const check = () => {
    queued = false;
    if (done || !drawnEnough(next, waited ? 1 : target)) return;
    if (aligned || sameSpot(shown, next)) { win.requestAnimationFrame(swap); return; }
    alignTimer ??= win.setTimeout(() => { aligned = true; check(); }, alignWaitMs);
  };
  const observer = new win.MutationObserver(() => {
    if (queued || done) return;
    queued = true;
    win.requestAnimationFrame(check);
  });
  observer.observe(next, { childList: true, subtree: true, characterData: true });
  const timer = win.setTimeout(() => { waited = true; check(); }, maxWaitMs);
  render(next);
  return next;
}

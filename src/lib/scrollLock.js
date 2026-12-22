// One scroll lock for every full-screen overlay, and a guard for the app frame (owner 2026-12-22, iPhone bug:
// scrolling while the prize wheel was open moved the page behind it; after closing, the top bar was gone and a dark
// strip sat above the bottom nav until a refresh).
//
// The cause: html, body and #root are each a one-screen scroll box (height:100% + overflow-x:hidden, index.css),
// and the app frame inside them is h-[100dvh] with the bottom nav fixed to the screen. On iPhone Safari 100dvh grows
// when the toolbars shrink, so the frame becomes taller than #root and #root/body can scroll by that difference. The
// wheel's lock (overflow:hidden on <html>) does not stop touch scrolling on iPhone, so a swipe on the wheel ran on
// into the page: #root/body scrolled, the top bar slid off the top, and the body's own background (#12141A, the
// "dark blue strip") showed between the frame and the fixed bottom nav. Nothing ever scrolled it back.
//
// The fix, in two parts:
//   lockScroll / useScrollLock  while any overlay is open, <body> is pinned (position:fixed, overflow hidden) and
//                               <html> too, so the page behind cannot move on any browser; on the last release
//                               every scroll offset (window, html, body, #root) is put back exactly as it was.
//                               Counted: the wheel is drawn by both the desktop and the phone top bar.
//   useFramePinned              in the app frame (workspace layouts), html/body/#root must never stay scrolled:
//                               if one is (whatever caused it), it is put back to 0 at once.
// Headless UI dialogs (components/ui/zyvo/Dialog, e.g. "What stopped you?") keep their own lock, which handles iPhone.
import { useEffect } from "react";

let holders = 0;
let saved = null;

const boxes = () => [document.documentElement, document.body, document.getElementById("root")].filter(Boolean);

export function lockScroll() {
  if (typeof document === "undefined") return () => {};
  if (holders++ === 0) {
    const { body, documentElement: html } = document;
    const x = window.scrollX || 0, y = window.scrollY || 0;
    saved = {
      x, y,
      tops: boxes().map((el) => [el, el.scrollTop]),
      body: { position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, width: body.style.width, overflow: body.style.overflow },
      html: { overflow: html.style.overflow, overscroll: html.style.overscrollBehavior },
    };
    Object.assign(body.style, { position: "fixed", top: `-${y}px`, left: `-${x}px`, right: "0", width: "100%", overflow: "hidden" });
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--holders > 0 || !saved) return;
    const { body, documentElement: html } = document;
    Object.assign(body.style, saved.body);
    html.style.overflow = saved.html.overflow;
    html.style.overscrollBehavior = saved.html.overscroll;
    const { x, y, tops } = saved;
    saved = null;
    for (const [el, top] of tops) if (el.scrollTop !== top) el.scrollTop = top;
    window.scrollTo(x, y);
  };
}

/** Locks the page behind while `active` is true (default: while mounted). */
export function useScrollLock(active = true) {
  useEffect(() => (active ? lockScroll() : undefined), [active]);
}

/** The app frame (one screen tall, only #workspace-scroll scrolls): html/body/#root are kept at scroll 0. */
export function useFramePinned() {
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const fix = () => {
      if (holders > 0) return; // an overlay holds the page; it restores on release
      for (const el of boxes()) if (el.scrollTop !== 0) el.scrollTop = 0;
      if (window.scrollY !== 0) window.scrollTo(window.scrollX, 0);
    };
    const els = boxes();
    // scroll events of these boxes do not bubble from #workspace-scroll (it is its own scroller), so this only
    // runs when the frame itself moves, or the viewport changes size (Safari's toolbars)
    for (const el of els) el.addEventListener("scroll", fix, { passive: true });
    window.addEventListener("scroll", fix, { passive: true });
    window.visualViewport?.addEventListener("resize", fix);
    fix();
    return () => {
      for (const el of els) el.removeEventListener("scroll", fix);
      window.removeEventListener("scroll", fix);
      window.visualViewport?.removeEventListener("resize", fix);
    };
  }, []);
}

// for the tests
export const scrollLockHolders = () => holders;

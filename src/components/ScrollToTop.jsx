import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

// (2026-12-20) a pre-rendered page is on screen before the app draws (src/main.jsx): the first draw leaves the scroll
// where the visitor already put it; only a move to another page scrolls to the top.
let firstDraw = typeof document !== "undefined" && document.documentElement.dataset.prerendered === "true";

export default function ScrollToTop() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    if (firstDraw) { firstDraw = false; return; }
    // 1️⃣ Try workspace scroll container
    const workspaceScroller = document.getElementById("workspace-scroll");

    if (workspaceScroller) {
      workspaceScroller.scrollTop = 0;
      return;
    }

    // 2️⃣ Fallback to window scroll (blogs, landing pages, etc.)
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname]);

  return null;
}

import { Suspense as StudioSuspense } from "react";
import { LayoutStudio } from "../../lib/splitChunks.js";
import { useStudioV2 } from "../../lib/studioV2.js";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { rememberAfterLogin } from "../../lib/afterLogin";
// (the same check as hasSpinLink in src/lib/wheel.js, kept here so the layout doesn't load the wheel's code)
const hasSpinLink = () => { try { return new URLSearchParams(window.location.search).get("spin") === "1"; } catch { return false; } };
import { useEffect, useRef, useState } from "react";
import ToolShell from "../../components/workspace/toolshell.jsx";
import TopRow from "../../components/workspace/toprow.jsx";
import MobileBottomNav from "../../components/workspace/MobileBottomNav";
import WorkspaceRouteSeo from "../../components/seo/LazyWorkspaceRouteSeo.jsx";
import AnnouncementBar from "../../components/launch/AnnouncementBar.jsx";
import { OfferBar } from "../../components/offer/OfferBanners.jsx";
import { useOffer } from "../../lib/useOffer";
import PastDueNotice from "../../components/billing/PastDueNotice.jsx";
import { BLOCKY_STORIES_NAME, BLOCKY_STORIES_PATH } from "../../data/blockyStories";
import { useAuth } from "../../context/AuthContext";
import { useFramePinned } from "../../lib/scrollLock";


// ── Promo banner ──────────────────────────────────────────────
function WorkspaceLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const noticeRef = useRef(null);

  const location = useLocation();
  const offer = useOffer();
  // Phase 6d-1: the mobile Edit page is a full-screen editor — no promo banner there.
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => { const mq = window.matchMedia("(max-width: 767px)"); const on = () => setNarrow(mq.matches); mq.addEventListener("change", on); return () => mq.removeEventListener("change", on); }, []);
  // (step 13) no countdown bar in the creator hub
  const hidePromo = location.pathname.startsWith("/welcome/create") || (narrow && /\/long-form\/project\/[^/]+\/(edit|publish)\/?$/.test(location.pathname));

  // Clean up trailing # left by Supabase OAuth token exchange
  useEffect(() => {
    if (window.location.hash === "#") {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  const lastScrollY = useRef(0);
  // the frame is one screen tall: html/body/#root never stay scrolled (iPhone: top bar gone + dark strip, 2026-12-22)
  useFramePinned();
  const [showTopRow, setShowTopRow] = useState(true);
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);

  // (owner 2026-12-16) the "5 free generations" welcome screen is gone and the In This Town popup is now the news popup
  // (components/NewsPopup.jsx, mounted in App.jsx on every page).

  /* ================= RESET HEADER ================= */
  useEffect(() => {
    setShowTopRow(true);
    lastScrollY.current = 0;
  }, [location.pathname]);

  /* ================= SCROLL (FIXED) ================= */
useEffect(() => {
  const el = document.getElementById("workspace-scroll");
  if (!el) return;

  let ticking = false;

  const onScroll = () => {
    if (!ticking) {
      requestAnimationFrame(() => {
        const currentY = el.scrollTop;

        if (window.innerWidth >= 1024) {
          setShowTopRow(!(currentY > lastScrollY.current && currentY > 60));
        } else {
          setShowTopRow(true);
        }

        lastScrollY.current = currentY;
        ticking = false;
      });

      ticking = true;
    }
  };

  el.addEventListener("scroll", onScroll, { passive: true });

  return () => el.removeEventListener("scroll", onScroll);
}, []);

  /* ================= TITLE ================= */
  const titleMap = {
    "/workspace": "Home",
    "/": "Home",
    "/workspace/creations": "Creations",
    "/workspace/creations/viral-videos": "Viral Videos",
    "/pricing": "Pricing",
    "/workspace/image-generator": "Image Generator",
    "/workspace/video-generator": "Video Generator",
    "/workspace/viral-script": "Video Generator",
    "/workspace/skeleton-shorts": "Skeleton Shorts",
    "/workspace/ai-fruit-story": "AI Fruit Story",
    [BLOCKY_STORIES_PATH]: BLOCKY_STORIES_NAME,
    "/workspace/face-asmr": "Face ASMR",
    "/workspace/micro-camera-animal": "Micro Camera",
    "/workspace/clay-rescue":        "Clay Rescue",
    "/workspace/ai-cooking-matic":   "AI Cooking Matic",
    "/workspace/two-am":             "2AM In...",
    "/workspace/thirty-days":        "30 Days",
    "/workspace/cartoon-drive-by":   "Cartoon Drive By",
    "/workspace/behind-the-scenes":  "Behind the Scenes",
    "/workspace/publishv":           "Publish",
    "/workspace/stats":              "Stats",
    "/workspace/connections":        "Connections",
    "/workspace/earn":               "Earn",
    "/workspace/earn/submissions":   "Earn",
    "/workspace/earn/referrals":     "Earn",
    "/workspace/earn/payouts":       "Earn",
    "/workspace/earn/leaderboard":   "Earn",
    "/workspace/earn/rules":         "Earn",
    "/workspace/earnings":           "Earnings Calculator",
    "/affiliate":                    "Affiliate",
    "/rewards":                      "Rewards",
    "/long-form":                    "Long Form",
    "/long-form/new":                "Long Form",
  };

  const title = titleMap[location.pathname] || (location.pathname.startsWith("/long-form/") ? "Long Form" : "Workspace");

  useEffect(() => {
    const notice = noticeRef.current;
    if (!notice) return;

    const syncNoticeHeight = () => {
      document.documentElement.style.setProperty("--zyvo-notice-height", `${notice.getBoundingClientRect().height}px`);
    };

    syncNoticeHeight();
    const observer = new ResizeObserver(syncNoticeHeight);
    observer.observe(notice);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--zyvo-notice-height");
    };
  }, []);

  // How much of the real viewport is consumed above #workspace-scroll (promo
  // banner + top row) — pages nested inside that scroll container need this
  // to size anything against 100dvh (e.g. a sticky sidebar's own height), since
  // 100dvh is the whole browser viewport, not this scroll container's box.
  // Resizes with #workspace-scroll itself, which already shrinks/grows in sync
  // with the notice banner above it (same flex column), so one observer covers both.
  useEffect(() => {
    const scrollEl = document.getElementById("workspace-scroll");
    if (!scrollEl) return;

    const syncContentTop = () => {
      document.documentElement.style.setProperty("--zyvo-content-top", `${scrollEl.getBoundingClientRect().top}px`);
    };

    syncContentTop();
    // On some Windows setups (taskbar auto-hide, per-monitor DPI, external
    // displays) the very first layout pass reports a viewport height that
    // still includes space the taskbar visually covers — it only corrects
    // once a real resize event fires. Re-check a couple of times right after
    // mount so pages don't need the user to resize the window to fix it.
    const settleTimers = [50, 300, 1000].map((ms) => setTimeout(syncContentTop, ms));
    window.addEventListener("resize", syncContentTop);
    window.visualViewport?.addEventListener("resize", syncContentTop);
    const observer = new ResizeObserver(syncContentTop);
    observer.observe(scrollEl);
    return () => {
      settleTimers.forEach(clearTimeout);
      window.removeEventListener("resize", syncContentTop);
      window.visualViewport?.removeEventListener("resize", syncContentTop);
      observer.disconnect();
      document.documentElement.style.removeProperty("--zyvo-content-top");
    };
  }, []);

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#090A0A]">
      <WorkspaceRouteSeo />
      <div ref={noticeRef} className="relative z-[70] w-full shrink-0">
        {/* Home: the +50 bonus offer's news bar replaces the usual announcement while it runs. */}
        {!hidePromo && (location.pathname === "/" && offer.live ? <OfferBar /> : <AnnouncementBar />)}
        <PastDueNotice />
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">

      {/* DESKTOP SIDEBAR */}
      <aside className="hidden h-full w-[220px] flex-shrink-0 lg:block z-50">
        <ToolShell />
      </aside>

      {/* MOBILE SIDEBAR */}
      {sidebarOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />

          <aside className="fixed bottom-0 left-0 z-50 w-[220px] max-w-[88vw] lg:hidden" style={{ top: "var(--zyvo-notice-height, 0px)" }}>
            <ToolShell onClose={() => setSidebarOpen(false)} />
          </aside>
        </>
      )}

      {/* MAIN */}
      <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden">

        {/* HEADER — always sticky */}
        <div className="relative z-[60] w-full shrink-0">
          <TopRow
            onMenuClick={() => setSidebarOpen(prev => !prev)}
            title={title}
          />
        </div>

        {/* 🔥 SCROLL AREA (ONLY THIS SCROLLS) */}
        <div
          id="workspace-scroll"
          className="flex-1 overflow-y-auto overscroll-contain"
        >
          <Outlet />
        </div>


        {/* MOBILE NAV */}
        <MobileBottomNav hidden={isSelectorOpen} />
      </div>
      </div>

   
    </div>
  );
}

// Studio v2, OWNER-ONLY (owner 2026-11-27): the owner's account (asked on the server, src/lib/studioV2.js) gets the
// new version; everyone else, signed out or in, gets the function above exactly as before.
// (2026-12-20) LayoutStudio is lib/splitChunks.js's preloadable copy: the pre-rendered Home is drawn in it for signed-out
// visitors (studioV2.js PRERENDER_GUEST_V2), so main.jsx fetches it before hydrating Home, as it does Home's other pieces
// (LAUNCH 2026-12-10) the email link ?spin=1 for a signed-out visitor: the login page, then back to the same link
// (the UTM tags kept), where the top bar opens their spin (WheelTopBar)
function SpinLinkSignIn() {
  const { user, loading } = useAuth() ?? {};
  const navigate = useNavigate();
  useEffect(() => {
    if (loading || user || !hasSpinLink()) return;
    rememberAfterLogin(`${window.location.pathname}${window.location.search}`);
    navigate("/login", { replace: true });
  }, [loading, user, navigate]);
  return null;
}
export default function WorkspaceLayoutSwitch(props) {
  const { on } = useStudioV2();
  if (on) return <><SpinLinkSignIn /><StudioSuspense fallback={null}><LayoutStudio {...props} /></StudioSuspense></>;
  return <><SpinLinkSignIn /><WorkspaceLayout {...props} /></>;
}

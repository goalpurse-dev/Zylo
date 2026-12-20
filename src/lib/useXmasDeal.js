// The Christmas deal on the website (owner, 2026-12-16): 20% off the first month of any plan, for accounts without an
// active paid plan, until Thu 24 Dec 23:59 Finnish. The window lives in ONE file, supabase/functions/_shared/xmasDeal.js,
// which create-checkout-session also reads (the real limit). After the end everything disappears by itself.
import { useEffect, useState } from "react";
import { XMAS_DEAL, xmasDealForViewer, xmasDealMsLeft, xmasDealPrice } from "../../supabase/functions/_shared/xmasDeal.js";
import { formatCountdown } from "../../supabase/functions/_shared/offer.js";
import usePlanCode from "../hooks/usePlanCode";
import { useAuth } from "../context/AuthContext";

export { XMAS_DEAL, xmasDealForViewer, xmasDealPrice };

// Local preview only (npm run dev): ?xmas=1 shows the deal before it starts, ?xmas=0 hides it. Never in a real build.
function previewOverride() {
  if (!import.meta.env?.DEV || typeof window === "undefined") return null;
  try {
    const q = new URLSearchParams(window.location.search).get("xmas");
    if (q === "1" || q === "0") sessionStorage.setItem("zyvo:xmas-preview", q);
    return sessionStorage.getItem("zyvo:xmas-preview");
  } catch { return null; }
}

/**
 * { live, msLeft, countdown, percentOff } — ticks every second while the deal runs. Starts as NOT live and decides
 * after mount: the prerendered HTML never carries the deal, so a page built before the deadline can't show it after.
 */
export function useXmasDeal() {
  const [msLeft, setMsLeft] = useState(0);
  // (2026-12-20) false until the first tick: "not live yet" and "over" look the same before it, and the top bar closed up
  // for one frame on every load (then opened again: a 37 px jump)
  const [decided, setDecided] = useState(false);
  useEffect(() => {
    const tick = () => {
      const p = previewOverride();
      if (p === "1") return setMsLeft(Math.max(1000, Date.parse(XMAS_DEAL.endsAt) - Date.now()));
      if (p === "0") return setMsLeft(0);
      setMsLeft(xmasDealMsLeft(Date.now()));
    };
    tick();
    setDecided(true);
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return { live: msLeft > 0, decided, msLeft, countdown: formatCountdown(msLeft), percentOff: XMAS_DEAL.percentOff };
}

/** The deal plus whether THIS viewer gets it: live and no active paid plan (guests do). `ready` = the plan is known. */
export function useXmasDealForMe() {
  const deal = useXmasDeal();
  const { user } = useAuth();
  const account = usePlanCode(user?.id ?? "guest"); // read again when someone signs in or out
  return { ...deal, ready: !account.loading && deal.decided, forMe: xmasDealForViewer(deal.live, account), account };
}

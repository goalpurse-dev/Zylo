// THE ONBOARDING SPIN state (owner 2026-12-09): earns the welcome spin once (the server decides who may), then says
// what the onboarding step shows. Split from components/rewards/OnboardingSpin.jsx (fast refresh wants components only).
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { refreshWheel, useWheel, wheelCall } from "./wheel";

/** "loading" | "off" (show the old step) | { spin } | { prize } */
export function useOnboardingSpin() {
  const { user } = useAuth() ?? {};
  const w = useWheel(user?.id ?? null);
  const [earned, setEarned] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!w.ready || !w.allowed || w.onboarding !== "earn" || earned || failed) return;
    wheelCall("earn", { source: "onboarding" }).then((r) => { setEarned(r.spin); refreshWheel(); }).catch(() => setFailed(true));
  }, [w.ready, w.allowed, w.onboarding, earned, failed]);
  if (!user) return "off";
  if (!w.ready) return "loading";
  if (!w.allowed || w.onboarding === "no" || failed) return "off";
  const spin = w.spins.find((s) => s.source === "onboarding") ?? (earned && !earned.spun ? earned : null);
  if (spin) return { spin };
  if (w.onboarding === "earn") return "loading";
  const prize = w.prizes.find((p) => p.status === "ready");
  return prize ? { prize } : "off";
}


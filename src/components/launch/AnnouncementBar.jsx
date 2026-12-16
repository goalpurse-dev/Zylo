import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../context/AuthContext";
import TopPromoBanner from "../workspace/TopPromoBanner.jsx";
import { trackLaunch } from "./launch";
import { BLOCKY_WORLDS_NAME, BLOCKY_WORLDS_PATH, showBlockyWorlds } from "../../data/blockyWorlds";
import useBlockyWorldsAccess from "../viral-tools/blocky-worlds/api/blockyWorldsAccess";
import { useStudioV2 } from "../../lib/studioV2";
import { OFFER_TITLE } from "../create/SignUpOffer";
import { NIGHTMARE_WHEEL_PATH, useNightmareWheelAccess } from "../../lib/nightmareWheelAccess";
import NewsBar from "../NewsBar.jsx";
import { useXmasDealForMe } from "../../lib/useXmasDeal";

// One slim bar at a time: the highest-priority announcement not yet dismissed.
// Dismissals are stored per id on the profile (profiles.seen_announcements,
// key "bar:<id>"), so once the launch bar is closed the Free Credits bar
// comes back. Signed-out visitors keep the dismissal for the session only.
function InThisTownLaunchBar({ onDismiss }) {
  // (owner 2026-11-29) with the new UI every link goes to Maestro; a visitor sees "Make an In This Town video" (2026-11-30: no free-video promise)
  const { user } = useAuth();
  const v2 = useStudioV2();
  if (v2.on) {
    const offer = !user;
    return (
      <div className="relative w-full overflow-hidden border-b border-white/[0.08] bg-[#090A0A]" data-testid="launch-bar" data-offer={offer ? "1" : undefined}>
        <div className="relative mx-auto flex min-h-9 items-center justify-center gap-2.5 px-3 py-1.5 pr-10 sm:gap-3 sm:pr-12">
          <p className="min-w-0 truncate text-[12px] text-white/85 sm:text-[13px]">
            <span className="font-black tracking-wide text-[#ffcf89]">{"NEW"}</span>
            <span className="text-white/35"> — </span>
            <span>{offer ? OFFER_TITLE : BLOCKY_WORLDS_NAME}</span>
            {!offer && <span className="hidden sm:inline"> is here. Turn one strange rule into a blocky story video.</span>}
          </p>
          <Link to="/maestro" onClick={() => trackLaunch("try_in_this_town", { placement: "launch_bar", target: offer ? "free_offer" : "maestro" })}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ffcf89] px-3 py-1 text-[11px] font-bold text-[#241821] transition hover:bg-[#ffdfa9] sm:text-xs" data-testid="launch-bar-cta">
            {offer ? "Start" : "Make a video"} <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
        <button type="button" onClick={onDismiss} aria-label="Dismiss announcement" className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-sm text-white/45 transition hover:bg-white/5 hover:text-white sm:right-3">✕</button>
      </div>
    );
  }
  return (
    <div className="relative w-full overflow-hidden border-b border-white/[0.08] bg-[#090A0A]" data-testid="launch-bar">
      <div className="relative mx-auto flex min-h-9 items-center justify-center gap-2.5 px-3 py-1.5 pr-10 sm:gap-3 sm:pr-12">
        <p className="min-w-0 truncate text-[12px] text-white/85 sm:text-[13px]">
          <span className="font-black tracking-wide text-[#ffcf89]">NEW</span>
          <span className="text-white/35"> — </span>
          <span>{BLOCKY_WORLDS_NAME}</span>
          <span className="hidden sm:inline"> is here. Turn one strange rule into a blocky story video.</span>
        </p>
        <Link
          to={BLOCKY_WORLDS_PATH}
          onClick={() => trackLaunch("try_in_this_town", { placement: "launch_bar" })}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ffcf89] px-3 py-1 text-[11px] font-bold text-[#241821] transition hover:bg-[#ffdfa9] sm:text-xs"
        >
          Make a video <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss announcement"
        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-sm text-white/45 transition hover:bg-white/5 hover:text-white sm:right-3"
      >
        ✕
      </button>
    </div>
  );
}

// (owner 2026-12-06 round 9) Nightmare Wheel's launch bar: only once NIGHTMARE_WHEEL_ACCESS=all (the access answer's
// nightmareWheelOpen); it then takes In This Town's place. Its own dismissal id, so it shows to people who closed that one.
function NightmareWheelLaunchBar({ onDismiss }) {
  return (
    <div className="relative w-full overflow-hidden border-b border-white/[0.08] bg-[#090A0A]" data-testid="launch-bar" data-bar="nightmare-wheel">
      <div className="relative mx-auto flex min-h-9 items-center justify-center gap-2.5 px-3 py-1.5 pr-10 sm:gap-3 sm:pr-12">
        <p className="min-w-0 truncate text-[12px] text-white/85 sm:text-[13px]">
          <span className="font-black tracking-wide text-[#ff8a8a]">NEW:</span>
          <span> Nightmare Wheel.</span>
          <span className="hidden sm:inline"> One wheel picks what hunts you, the other picks what saves you.</span>
        </p>
        <Link to={NIGHTMARE_WHEEL_PATH} onClick={() => trackLaunch("try_nightmare_wheel", { placement: "launch_bar" })}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ff8a8a] px-3 py-1 text-[11px] font-bold text-[#240f12] transition hover:bg-[#ffa3a3] sm:text-xs" data-testid="launch-bar-cta">
          Spin now <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss announcement" className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-sm text-white/45 transition hover:bg-white/5 hover:text-white sm:right-3">✕</button>
    </div>
  );
}

export const ANNOUNCEMENTS = [
  // (owner 2026-12-16) the Christmas deal's bar: first while the deal runs, only for people without an active plan
  { id: "xmas_deal_2026", priority: 40, Bar: NewsBar },
  { id: "nightmare_wheel_launch", priority: 30, Bar: NightmareWheelLaunchBar },
  { id: "in_this_town_launch", priority: 20, Bar: InThisTownLaunchBar },
  { id: "free_credits", priority: 10, Bar: TopPromoBanner },
];

const sessionKey = (id) => `zyvo:bar-dismissed:${id}`;

export default function AnnouncementBar() {
  const { user } = useAuth();
  const townAccess = useBlockyWorldsAccess();
  const nw = useNightmareWheelAccess();
  const xmas = useXmasDealForMe();
  const [seen, setSeen] = useState(null); // null = loading
  useEffect(() => {
    let live = true;
    const local = ANNOUNCEMENTS.filter((a) => { try { return sessionStorage.getItem(sessionKey(a.id)); } catch { return false; } }).map((a) => `bar:${a.id}`);
    if (!user?.id) { setSeen(local); return undefined; }
    supabase.from("profiles").select("seen_announcements").eq("id", user.id).maybeSingle()
      .then(({ data }) => live && setSeen([...local, ...(data?.seen_announcements ?? [])]), () => live && setSeen(local));
    return () => { live = false; };
  }, [user?.id]);

  // while it is still being decided, keep the bar's space (the same height as the bar), so the page doesn't jump down
  // when it appears (owner 2026-11-26: layout shift on Home). It only closes up for people who already dismissed it.
  const nwOpen = nw.allowed && nw.open;
  if (!seen || townAccess === "loading" || !xmas.ready) return <div aria-hidden="true" className="w-full border-b border-white/[0.08] bg-[#090A0A]" data-testid="launch-bar-space"><div className="min-h-9 py-1.5"><div className="h-6" /></div></div>;
  const active = [...ANNOUNCEMENTS].sort((a, b) => b.priority - a.priority)
    .find((a) => !seen.includes(`bar:${a.id}`) && (a.id !== "xmas_deal_2026" || xmas.forMe) && (a.id !== "in_this_town_launch" || (showBlockyWorlds(townAccess) && !nwOpen)) && (a.id !== "nightmare_wheel_launch" || nwOpen));
  if (!active) return null;
  const dismiss = () => {
    trackLaunch("bar_dismiss", { placement: "launch_bar", target: active.id });
    try { sessionStorage.setItem(sessionKey(active.id), "1"); } catch { /* per-session fallback only */ }
    if (user?.id) supabase.rpc("mark_announcement_seen", { p_key: `bar:${active.id}` }).then(() => {}, () => {});
    setSeen((s) => [...s, `bar:${active.id}`]);
  };
  const { Bar } = active;
  return <Bar key={active.id} onDismiss={dismiss} />;
}

// src/components/NewsBar.jsx — the Christmas news bar (owner, 2026-12-16): "🎄 Christmas: 20% off your first month,
// until 24 Dec" + a live countdown + "See plans →" to /pricing. AnnouncementBar shows it in place of the usual bar,
// only to people without an active plan and only while the deal runs (_shared/xmasDeal.js). After 24 Dec 23:59
// Finnish it renders nothing and the normal bar comes back by itself.
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useXmasDeal } from "../lib/useXmasDeal";

export default function NewsBar({ onDismiss }) {
  const { live, decided, countdown, percentOff } = useXmasDeal();
  // (2026-12-20) its own copy of the deal starts undecided: keep the bar's height for that first frame (AnnouncementBar
  // already chose this bar because the deal is live), so the page under it doesn't jump up and back down
  if (!decided) return <div aria-hidden="true" className="w-full border-b border-white/[0.08] bg-[#0B1410]" data-testid="launch-bar-space"><div className="min-h-9 py-1.5"><div className="h-6" /></div></div>;
  if (!live) return null;
  return (
    <div className="relative w-full overflow-hidden border-b border-white/[0.08] bg-[#0B1410]" data-testid="launch-bar" data-bar="xmas">
      {/* a light frost: two soft glows and a few snow dots, no pictures */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-70"
        style={{ backgroundImage: "radial-gradient(circle at 12% 30%, rgba(255,255,255,.18) 0 1px, transparent 1.5px), radial-gradient(circle at 38% 75%, rgba(255,255,255,.14) 0 1px, transparent 1.5px), radial-gradient(circle at 63% 20%, rgba(255,255,255,.16) 0 1px, transparent 1.5px), radial-gradient(circle at 86% 65%, rgba(255,255,255,.14) 0 1px, transparent 1.5px), radial-gradient(ellipse at 0% 50%, rgba(220,38,38,.16), transparent 45%), radial-gradient(ellipse at 100% 50%, rgba(190,242,100,.12), transparent 45%)", backgroundSize: "120px 36px, 150px 36px, 90px 36px, 170px 36px, 100% 100%, 100% 100%" }} />
      <Link to="/pricing" className="group relative mx-auto flex min-h-9 items-center justify-center gap-2 px-3 py-1.5 pr-10 text-white sm:gap-3 sm:pr-12" data-testid="xmas-bar-cta">
        <p className="min-w-0 truncate text-[12px] font-semibold sm:text-[13px]">
          <span aria-hidden="true">🎄 </span>
          <span className="font-black text-[#ff9b9b]">Christmas:</span>
          <span> {percentOff}% off your first month</span>
          <span className="hidden text-white/70 sm:inline">, until 24 Dec</span>
        </p>
        <span className="shrink-0 rounded-full bg-black/40 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-lime-300 ring-1 ring-white/10 sm:text-[12px]" aria-label={`Ends in ${countdown}`} data-testid="xmas-countdown">{countdown}</span>
        <span className="hidden shrink-0 items-center gap-1 rounded-full bg-lime-300 px-3 py-1 text-[11px] font-black text-[#11150D] transition group-hover:bg-lime-200 sm:inline-flex sm:text-xs">
          See plans <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
        </span>
      </Link>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss announcement" className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-sm text-white/45 transition hover:bg-white/5 hover:text-white sm:right-3">✕</button>
      )}
    </div>
  );
}

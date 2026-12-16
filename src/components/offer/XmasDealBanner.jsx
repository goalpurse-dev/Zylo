import { useXmasDeal, xmasDealForViewer } from "../../lib/useXmasDeal";

// /pricing (owner, 2026-12-16): the Christmas deal's banner at the top, for people without an active plan while the
// deal runs (_shared/xmasDeal.js). Renders nothing after Thu 24 Dec 23:59 Finnish. On the yearly view it offers the
// monthly prices, because the deal is the first month of a monthly plan.
export default function XmasDealBanner({ account, billing, setBilling }) {
  const { live, countdown, percentOff } = useXmasDeal();
  if (!xmasDealForViewer(live, account)) return null;
  return (
    <div role="region" aria-label="Christmas deal" data-testid="xmas-deal-banner"
      className="relative overflow-hidden rounded-2xl border border-[#d6ecff]/25 bg-[linear-gradient(120deg,#1a0f12_0%,#10161b_45%,#0d1a12_100%)] px-5 py-4 text-white shadow-[0_12px_40px_-12px_rgba(214,236,255,0.25)] sm:px-7 sm:py-5">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-80"
        style={{ backgroundImage: "radial-gradient(circle at 8% 25%, rgba(255,255,255,.5) 0 1px, transparent 1.6px), radial-gradient(circle at 30% 80%, rgba(255,255,255,.35) 0 1px, transparent 1.6px), radial-gradient(circle at 55% 15%, rgba(255,255,255,.45) 0 1.2px, transparent 1.8px), radial-gradient(circle at 78% 70%, rgba(255,255,255,.35) 0 1px, transparent 1.6px), radial-gradient(circle at 94% 30%, rgba(255,255,255,.45) 0 1px, transparent 1.6px)", backgroundSize: "160px 70px, 200px 80px, 140px 60px, 180px 75px, 220px 70px" }} />
      <div className="relative flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
        <div>
          <p className="text-[17px] font-black leading-tight tracking-[-0.01em] sm:text-[21px]">
            <span aria-hidden="true">🎄 </span>Christmas deal: {percentOff}% off your first month
          </p>
          <p className="mt-1 text-[12.5px] font-semibold text-white/65">Starter, Pro or Generative, monthly. Taken off at checkout, no code needed. Until 24 Dec.</p>
        </div>
        <div className="flex flex-col items-center gap-2 sm:items-end">
          <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em] text-white/70">
            Ends in <span className="rounded-full bg-black/50 px-2.5 py-0.5 font-mono text-[12px] font-bold normal-case tabular-nums tracking-normal text-lime-300 ring-1 ring-white/10 sm:text-[13px]">{countdown}</span>
          </p>
          {billing === "yearly" && setBilling && (
            <button type="button" onClick={() => setBilling("monthly")} className="rounded-full bg-lime-300 px-3 py-1 text-[12px] font-black text-[#11150D] hover:bg-lime-200">Show monthly prices</button>
          )}
        </div>
      </div>
    </div>
  );
}

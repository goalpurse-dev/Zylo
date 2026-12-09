// A WON PRIZE (owner 2026-12-09): the card after the spin, in the inbox and in Maestro. A muted looping example of
// the template, "Free Reddit Story video", and the button that opens the right generate page with the prize applied.
import { useNavigate } from "react-router-dom";
import { Gift, Sparkles } from "lucide-react";
import { prizeById } from "../../../supabase/functions/_shared/wheel/config.js";
import { showcaseVideos } from "../../../supabase/functions/_shared/clipping/showcase.js";
import { openPrize } from "../../lib/wheel";

const FALLBACK = {
  "scary-stories": { src: "/styles/scary-stories/clips/baby-monitor.mp4", poster: "/styles/scary-stories/clips/baby-monitor.webp" },
  "nightmare-wheel": { src: "/styles/nightmare-wheel/examples/bloody-mary-vs-medusa.mp4", poster: "/styles/nightmare-wheel/examples/bloody-mary-vs-medusa.webp" },
  "in-this-town": { src: "/in-this-town/clips/milo-a.mp4", poster: "/in-this-town/clips/milo-a.webp" },
};
/** the template's example loop (Clipping: the showcase's 12 s cut; the others: their example clip) */
function prizeMedia(template) {
  const s = showcaseVideos(template)[0];
  return s ? { src: s.src, poster: s.poster } : FALLBACK[template] ?? null;
}

export default function PrizeCard({ prize, cta = "Create now", compact = false, onGo, testid = "prize-card" }) {
  const navigate = useNavigate();
  const def = prizeById(prize?.prize);
  const media = prizeMedia(prize?.template);
  const grand = def?.grand === true;
  const go = () => { onGo?.(); openPrize(prize, navigate); };
  return (
    <div data-testid={testid} className={`relative overflow-hidden rounded-[22px] border ${grand ? "border-[#F5C542]/60 bg-[linear-gradient(160deg,#3a2a05,#191407)]" : "border-lime-300/30 bg-[linear-gradient(160deg,#1d2614,#121410)]"} ${compact ? "p-3" : "p-4 sm:p-5"}`}>
      <div className={`flex ${compact ? "items-center gap-3" : "flex-col items-center gap-4 text-center sm:flex-row sm:text-left"}`}>
        {media && (
          <video src={media.src} poster={media.poster} muted loop playsInline autoPlay preload="metadata"
            className={`${compact ? "h-[84px] w-[48px] rounded-[10px]" : "h-[190px] w-[107px] rounded-[16px]"} shrink-0 bg-black object-cover shadow-lg`} />
        )}
        <div className="min-w-0 flex-1">
          <p className={`flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[.16em] ${grand ? "justify-center text-[#F5C542] sm:justify-start" : compact ? "text-lime-300" : "justify-center text-lime-300 sm:justify-start"}`}>
            {grand ? <Sparkles className="h-3.5 w-3.5" /> : <Gift className="h-3.5 w-3.5" />}{grand ? "Grand prize" : "You won"}
          </p>
          <p className={`${compact ? "text-[15px]" : "text-[22px] sm:text-[24px]"} mt-1 font-black leading-tight text-white`}>{prize?.label ?? def?.label ?? "Free video"}</p>
          {!compact && <p className="mt-1 text-[14px] text-white/65">One free {def?.name ?? "video"} video, {prize?.length ?? def?.length} s. Nothing is charged. It waits in your inbox (the present at the top) until you use it.</p>}
          <button type="button" onClick={go} data-testid={`${testid}-go`}
            className={`${compact ? "mt-2 px-4 py-2 text-[13px]" : "mt-4 px-6 py-3 text-[15px]"} inline-flex items-center gap-2 rounded-full font-black transition active:scale-95 ${grand ? "bg-[#F5C542] text-[#2a1b00] hover:brightness-110" : "bg-[#BEF25E] text-[#11150D] hover:brightness-105"}`}>
            {cta}
          </button>
        </div>
      </div>
    </div>
  );
}

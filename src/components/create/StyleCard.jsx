import { useEffect, useRef, useState } from "react";
import { Eye } from "lucide-react";
import { viewsLabel } from "./motion";

/** a looping preview that plays only while it is on screen (or hovered on desktop) and never downloads early */
export function LoopVideo({ src, poster, className = "", eager = false }) {
  const ref = useRef(null);
  const [onScreen, setOnScreen] = useState(eager);
  useEffect(() => {
    if (eager || !ref.current || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.4 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [eager]);
  useEffect(() => {
    const v = ref.current;
    if (!v || !src) return;
    if (onScreen) v.play?.().catch(() => {}); else v.pause?.();
  }, [onScreen, src]);
  if (!src) return <img src={poster} alt="" className={className} loading="lazy" />;
  return <video ref={ref} src={onScreen ? src : undefined} poster={poster} muted loop playsInline preload="none" className={className} />;
}

export function Badge({ badge }) {
  if (!badge) return null;
  return <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-black tracking-wide ${badge === "NEW" ? "bg-lime-300 text-[#11150D]" : "bg-white text-black"}`}>{badge}</span>;
}

/** "2.5M views" with an eye: only for real numbers in the registry */
export function ViewsTag({ views, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur ${className}`}>
      <Eye className="h-3 w-3 text-lime-300" aria-hidden="true" />{viewsLabel(views)} views
    </span>
  );
}

/** one template in a studio's grid */
export default function StyleCard({ style, onOpen }) {
  return (
    <button type="button" onClick={() => onOpen(style)} className="group relative block w-full overflow-hidden rounded-[18px] border border-white/[0.08] bg-white/[0.03] text-left transition hover:border-lime-300/40 active:scale-[.98]" data-testid={`style-card-${style.id}`}>
      <div className="relative aspect-[9/14] w-full overflow-hidden bg-black">
        <LoopVideo src={style.preview} poster={style.poster} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        <Badge badge={style.badge} />
        {style.worksInClaude && <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white/85 backdrop-blur">Works with Claude</span>}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-3 pt-10">
          {style.views > 0 && <ViewsTag views={style.views} className="mb-1.5" />}
          <p className="text-[15px] font-bold leading-tight text-white">{style.name}</p>
          <p className="mt-0.5 line-clamp-1 text-[11.5px] text-white/60">{style.hook.replace(/___/g, "…")}</p>
        </div>
      </div>
    </button>
  );
}

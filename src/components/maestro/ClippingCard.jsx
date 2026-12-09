// CLIPPING STUDIO card in Maestro (owner 2026-12-07, OWNER-ONLY: clipping-api 404s everyone else). Maestro's answer
// carries one line `CLIPPING_JOB {json}` (CLIPPING_BRIEF asks for it); the card is the same panel as the studio's
// prompt bar, with Maestro's choices filled in: story templates make the video right here (price on the button),
// streamer templates take the upload here too (or open Clipping Studio).
import { Link } from "react-router-dom";
import { Scissors } from "lucide-react";
import ClippingPanel from "../create/ClippingPanel";
import { clippingTemplate } from "../../data/clipping";
import { studioPath } from "../../data/styles";
import { useClippingAccess } from "../../lib/clippingAccess";
import { showcaseVideos } from "../../../supabase/functions/_shared/clipping/showcase.js";
import { ShowcaseVideo } from "../clipping/ui";

export default function ClippingCard({ params }) {
  const t = clippingTemplate(params?.template);
  const access = useClippingAccess();
  if (!t || !access.allowed) return null;
  // (round 7) streamer templates only on CLIPPING_STREAMER_ACCESS's yes
  if (t.kind !== "story" && !access.streamers) return null;
  // (round 7) this template's examples from the showcase registry (posters first, the 12 s cut plays when on screen)
  const shows = showcaseVideos(t.id).slice(0, 3);
  return (
    <div className="mt-3 rounded-2xl border border-lime-300/25 bg-[#121614] p-3 text-[14px]" data-testid="clipping-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <img src={t.poster} alt="" className="h-9 w-[20px] rounded object-cover" />
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-lime-300">Clipping Studio</div>
            <div className="font-semibold text-white">{t.name}</div>
          </div>
        </div>
        <Link to={studioPath("clipping")} state={{ clipping: params }} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[12px] font-semibold text-white/75 hover:border-white/35"><Scissors className="h-3.5 w-3.5" />Open in the studio</Link>
      </div>
      {shows.length > 0 && (
        <div className="mt-3" data-testid="clipping-card-examples">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">What you'll get</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {shows.map((v) => (
              <a key={v.id} href={v.web} target="_blank" rel="noreferrer" title={v.title} className="block w-[92px] shrink-0 overflow-hidden rounded-[12px] border border-white/10 hover:border-lime-300/50">
                <ShowcaseVideo poster={v.poster} src={v.src} active className="aspect-[9/16] w-full" />
              </a>
            ))}
          </div>
        </div>
      )}
      <ClippingPanel style={t} prefill={params} />
    </div>
  );
}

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

export default function ClippingCard({ params }) {
  const t = clippingTemplate(params?.template);
  const access = useClippingAccess();
  if (!t || !access.allowed) return null;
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
      <ClippingPanel style={t} prefill={params} />
    </div>
  );
}

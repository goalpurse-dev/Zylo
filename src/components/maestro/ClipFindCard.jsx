// CLIP FINDER card in Maestro (owner 2026-12-07, owner-only like the rest of Clipping Studio). Maestro's answer carries
// one line `CLIP_FIND {json}` (CLIPPING_BRIEF asks for it): either the finder with Maestro's choices filled in (the person
// adds the video or link right here, the search opens its folder in Clipping Studio), or { open: "folders" } = their
// clip folders (open one, then edit any clip).
import ClipFinder from "../clipping/ClipFinder";
import { ClipFolders } from "../clipping/ClipFolder";
import { ClipStyles } from "../clipping/ui";
import { useClippingAccess } from "../../lib/clippingAccess";

export default function ClipFindCard({ params }) {
  const access = useClippingAccess();
  // (round 7) the clip finder is a streamer tool: only on CLIPPING_STREAMER_ACCESS's yes
  if (!params || !access.allowed || !access.streamers) return null;
  return (
    <div className="mt-3 text-[14px]" data-testid="clip-find-card">
      <ClipStyles />
      {params.open === "folders" ? <div className="-mt-5"><ClipFolders /></div> : <ClipFinder prefill={params} compact />}
    </div>
  );
}

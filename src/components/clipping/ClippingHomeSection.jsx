// (owner 2026-12-09, round 7) Home: Clipping Studio's own section, built like Scary Stories' and Nightmare Wheel's
// (FeaturedTemplate: name, LIVE, one-line pitch, the way in, tall clips). The clips are the showcase registry's 12 s cuts
// (light, no sound; posters first, each plays only when on screen). Only on the server's yes (CLIPPING_ACCESS).
import { FeaturedTemplate } from "../home-v2/HomeV2Sections.jsx";
import { CLIPPING_STUDIO } from "../../data/clipping";
import { studioPath } from "../../data/styles";
import { useClippingAccess } from "../../lib/clippingAccess";
import { SHOWCASE, showcaseFiles } from "../../../supabase/functions/_shared/clipping/showcase.js";

export default function ClippingHomeSection() {
  const access = useClippingAccess();
  if (!access.allowed) return null;
  const examples = [...SHOWCASE].sort((a, b) => a.sort - b.sort).map((s) => { const f = showcaseFiles(s.id); return { video: f.preview, poster: f.poster }; });
  return (
    <FeaturedTemplate
      testId="home-clipping"
      template={{
        name: CLIPPING_STUDIO.name,
        path: studioPath(CLIPPING_STUDIO.id),
        eyebrow: "New studio",
        pitch: "Reddit stories and documents read out over gameplay, with big pop captions. Paste a story, or let us write one.",
        cta: "Make a story video",
        examples,
      }}
    />
  );
}

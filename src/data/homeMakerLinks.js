// (owner 2026-12-20) "put the 13 lost home-page links back": the signed-out Home linked these pages from its template
// cards until the 17 Dec release (the new landing's cards open the studios instead). They come back as one plain
// list at the bottom of the landing (components/landing-home/LandingHome.jsx), in the first render, so the pre-rendered
// Home carries them for Google. In This Town's page leads: it never had a Home link and brings most search visits.
// New keyword landing pages go in this list too (Part 2).
export const HOME_MAKER_LINKS = [
  { to: "/in-this-town-story-video-maker", label: "In This Town story videos" },
  { to: "/ai-fruit-story-maker", label: "AI Fruit Story maker" },
  { to: "/blocky-story-video-maker", label: "Blocky story videos" },
  { to: "/2am-worlds-ai-generator", label: "2AM Worlds" },
  { to: "/clay-rescue-maker", label: "Clay Rescue videos" },
  { to: "/micro-camera-animal-maker", label: "Micro Camera Animal videos" },
  { to: "/behind-the-scenes-video-maker", label: "Behind the Scenes videos" },
  { to: "/cartoon-drive-by-video-maker", label: "Cartoon Drive-By videos" },
  { to: "/ai-stickman-video-generator", label: "AI stickman videos" },
  { to: "/long-form", label: "Long Form YouTube videos" },
  { to: "/workspace/cutaway-explainer", label: "Cutaway Explainer" },
  { to: "/workspace/ai-cooking-matic", label: "AI Cooking Matic" },
  { to: "/workspace/video-generator", label: "AI video generator" },
  { to: "/workspace/image-generator", label: "AI image generator" },
];

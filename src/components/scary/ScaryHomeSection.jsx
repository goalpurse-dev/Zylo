// (owner 2026-12-03) Home: Scary Stories' own section, built like In This Town's (FeaturedTemplate: name, LIVE, one-line
// pitch, "Make a scary story", tall looping clips of each story's opening). Shown to whoever scary-api lets see it:
// signed-in accounts with access, and logged-out visitors while SCARY_STORIES_ACCESS=all (making one asks to sign in).
// The clips are made by scripts/horror-template/publish-example.mjs (6 s, muted, our own renders).
import { FeaturedTemplate } from "../home-v2/HomeV2Sections.jsx";
import { useScaryAccess } from "../../lib/scaryStories";

const SCARY_TEMPLATE_PATH = "/create/short-form?template=the-witness";
// UNDER first, then every other premade story (all look 2, owner 2026-12-03)
const CLIPS = ["under-the-bed", "window-witness", "voicemail", "doorbell-cam", "baby-monitor", "night-shift", "back-seat", "last-train", "grandmas-rules"];

const SCARY_TEMPLATE = {
  name: "Scary Stories",
  path: SCARY_TEMPLATE_PATH,
  eyebrow: "New template",
  pitch: "Pick a story and a twist. Get a 75-second first-person horror episode, up to 5 episodes, each ending on a cliffhanger.",
  cta: "Make a scary story",
  examples: CLIPS.map((id) => ({ video: `/styles/scary-stories/clips/${id}.mp4`, poster: `/styles/scary-stories/clips/${id}.webp` })),
};

export default function ScaryHomeSection() {
  const access = useScaryAccess();
  if (!access.allowed) return null;
  return <FeaturedTemplate template={SCARY_TEMPLATE} testId="home-scary-stories" />;
}

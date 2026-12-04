// (owner 2026-12-03) Home: Scary Stories' own section, built like In This Town's (FeaturedTemplate: name, LIVE, one-line
// pitch, "Make a scary story", tall looping clips of each story's opening). Shown to whoever scary-api lets see it:
// signed-in accounts with access, and logged-out visitors while SCARY_STORIES_ACCESS=all (making one asks to sign in).
// The clips are made by scripts/horror-template/publish-example.mjs (6 s, muted, our own renders).
// (owner 2026-12-04) a free episode waiting for its episode 2: the "Finish your next episode" popup, once per visit.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FeaturedTemplate } from "../home-v2/HomeV2Sections.jsx";
import { useAuth } from "../../context/AuthContext";
import { scaryPending, scaryRunPath, useScaryAccess } from "../../lib/scaryStories";
import { FinishEpisodePopup } from "./NextEpisodePopup";

const SCARY_TEMPLATE_PATH = "/create/short-form?template=the-witness";
// UNDER first, then every other premade story (all look 2, owner 2026-12-03)
const CLIPS = ["under-the-bed", "window-witness", "voicemail", "doorbell-cam", "baby-monitor", "night-shift", "back-seat", "last-train", "grandmas-rules"];
const SEEN_KEY = "zyvo:scary-finish-popup";

const SCARY_TEMPLATE = {
  name: "Scary Stories",
  path: SCARY_TEMPLATE_PATH,
  eyebrow: "New template",
  pitch: "Pick a story and a twist. Get a 75-second first-person horror episode, up to 5 episodes, each ending on a cliffhanger.",
  cta: "Make a scary story",
  examples: CLIPS.map((id) => ({ video: `/styles/scary-stories/clips/${id}.mp4`, poster: `/styles/scary-stories/clips/${id}.webp` })),
};

function FinishNudge() {
  const navigate = useNavigate();
  const [pending, setPending] = useState(null);
  useEffect(() => {
    let live = true;
    try { if (sessionStorage.getItem(SEEN_KEY)) return undefined; } catch { /* private mode: ask anyway */ }
    scaryPending().then((r) => { if (live && r?.pending) setPending(r.pending); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!pending) return null;
  const close = () => { try { sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* ignore */ } setPending(null); };
  return <FinishEpisodePopup title={pending.title} expiresAt={pending.expiresAt} onClose={close} onWatch={() => { close(); navigate(scaryRunPath(pending.runId)); }} />;
}

export default function ScaryHomeSection() {
  const access = useScaryAccess();
  const { user } = useAuth();
  if (!access.allowed) return null;
  return (
    <>
      <FeaturedTemplate template={SCARY_TEMPLATE} testId="home-scary-stories" />
      {user && <FinishNudge />}
    </>
  );
}

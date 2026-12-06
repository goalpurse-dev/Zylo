// (owner 2026-12-06 round 8) Home: Nightmare Wheel's own section, built like Scary Stories' (FeaturedTemplate: name,
// LIVE, one-line pitch, the way in, tall looping clips of the showcase videos). Only on the one switch's yes
// (useNightmareWheelAccess: NIGHTMARE_WHEEL_ACCESS).
import { FeaturedTemplate } from "../home-v2/HomeV2Sections.jsx";
import { NIGHTMARE_WHEEL } from "../../data/styles";
import { NIGHTMARE_WHEEL_PATH, useNightmareWheelAccess } from "../../lib/nightmareWheelAccess";

const TEMPLATE = {
  name: NIGHTMARE_WHEEL.name,
  path: NIGHTMARE_WHEEL_PATH,
  eyebrow: "New template",
  pitch: `${NIGHTMARE_WHEEL.pitch} From 35 credits.`,
  cta: "Spin the wheel",
  examples: NIGHTMARE_WHEEL.examples.map((x) => ({ video: x.src, poster: x.poster })),
};

export default function NightmareWheelHomeSection() {
  const access = useNightmareWheelAccess();
  if (!access.allowed) return null;
  return <FeaturedTemplate template={TEMPLATE} testId="home-nightmare-wheel" />;
}

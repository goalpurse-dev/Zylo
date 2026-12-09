// Home (the site root, "/").
//   Not signed in: the landing page (components/landing-home): what Zyvo is, the proof, the prompt box (owner 2026-11-26).
//   Signed in: the prompt-first Home: one prompt box (Maestro / Create / Quick), their recent projects, the studios,
//   trending templates, one In This Town section, Made with Zyvo, free credits, tutorials.
// The server render and the first browser render are the landing page (crawlers, and no hydration mismatch); a
// browser with a saved session switches to the signed-in Home straight after.
// The previous Home is home.jsx, behind USE_LEGACY_HOME (src/data/homeContent.js).
import { useEffect, useState } from "react";
import MadeWithZyvo from "../../components/home-v2/madeWithZyvo/MadeWithZyvo.jsx";
import useBlockyWorldsAccess from "../../components/viral-tools/blocky-worlds/api/blockyWorldsAccess";
import { showBlockyWorlds } from "../../data/blockyWorlds";
import { FeaturedTemplate, HOME_MAX_W, JumpBackInV2, TutorialsRow } from "../../components/home-v2/HomeV2Sections.jsx";
import { HomeHero, RewardsStrip, TrendingTemplates } from "../../components/home-v2/HomeHero.jsx";
import LandingHome from "../../components/landing-home/LandingHome.jsx";
import StudioCards from "../../components/create/StudioCards.jsx";
import { fetchShowcase } from "../../components/launch/launch";
import { TOWN_TEMPLATE } from "../../data/homeContent";
import { BLOCKY_STORIES_FLAG, BLOCKY_STORIES_LAUNCHED } from "../../data/blockyStories";
import { useFeatureFlag } from "../../lib/featureFlags";
import { useAuth } from "../../context/AuthContext";
import FirstVideoHomeCard from "../../components/onboarding/FirstVideoHomeCard.jsx";
import SpamNote from "../../components/onboarding/SpamNote.jsx";
import ScaryHomeSection from "../../components/scary/ScaryHomeSection.jsx";
import NightmareWheelHomeSection from "../../components/nightmare-wheel/NightmareWheelHomeSection.jsx";
import ClippingHomeSection from "../../components/clipping/ClippingHomeSection.jsx";

// a saved Supabase session on this device (read before the login check answers, so a signed-in person never waits)
const hasSavedSession = () => { try { return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)); } catch { return false; } };

export default function HomeV2() {
  const { user, loading } = useAuth() ?? {};
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const signedIn = mounted && (Boolean(user) || (loading && hasSavedSession()));
  return signedIn ? <SignedInHome /> : <LandingHome />;
}

function SignedInHome() {
  const [longFormCreations, setLongFormCreations] = useState([]);
  // Blocky Stories is on Home only once it is switched on for EVERYONE (the global blocky_v1 switch). No
  // user is passed on purpose: an account's own switch doesn't count here, so nothing shows before launch.
  // Until the switch has been read (the build's HTML, and a first visit's first paint) Home shows what is
  // launched, so the server HTML and the first browser render are the same and crawlers get the links.
  const blockySwitch = useFeatureFlag(BLOCKY_STORIES_FLAG, null);
  const blockyLive = blockySwitch.loading ? BLOCKY_STORIES_LAUNCHED : blockySwitch.enabled;

  useEffect(() => {
    fetchShowcase("home").then(setLongFormCreations);
  }, []);

  // In This Town: only for visitors the server lets see it (the same answer as its menu entry and Home block)
  const townVisible = showBlockyWorlds(useBlockyWorldsAccess());

  return (
    <div className="flex-1 pb-24 lg:pb-12">
      <div className="relative isolate flex flex-col overflow-hidden bg-[#090A0A] pb-2">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[120px] bg-[radial-gradient(ellipse_75%_100%_at_50%_0%,rgba(190,242,100,0.10),rgba(255,255,255,0.03)_50%,transparent_100%)] md:h-[200px] md:bg-[radial-gradient(ellipse_40%_100%_at_50%_0%,rgba(190,242,100,0.10),rgba(255,255,255,0.03)_50%,transparent_100%)]" data-testid="hero-spotlight" />
        <SpamNote where="home" />
        <FirstVideoHomeCard />
        {/* 1. one prompt box: Maestro (default) / Create / Quick */}
        <HomeHero />
      </div>

      <div className={`mx-auto w-full ${HOME_MAX_W}`}>
        {/* their recent projects (hidden for users without projects) */}
        <JumpBackInV2 />

        {/* 2. the studios (the same cards as the Create hub) */}
        <section className="mt-10 px-4 md:px-[50px]">
          <h2 className="text-[20px] font-bold tracking-tight text-white md:text-[28px]">Studios</h2>
          <div className="mt-4"><StudioCards placement="home" /></div>
        </section>

        {/* 3. trending templates */}
        <div className="mt-12"><TrendingTemplates /></div>

        {/* Scary Stories (owner 2026-12-03): its videos, "Up to 5 episodes", the way in; only for accounts with access */}
        <ScaryHomeSection />

        {/* Nightmare Wheel (owner 2026-12-06): the same section style; only on NIGHTMARE_WHEEL_ACCESS's yes */}
        <NightmareWheelHomeSection />

        {/* Clipping Studio (owner 2026-12-09): its showcase videos; only on CLIPPING_ACCESS's yes */}
        <ClippingHomeSection />

        {/* In This Town's own section */}
        {townVisible && <FeaturedTemplate template={TOWN_TEMPLATE} testId="featured-in-this-town" />}

        {/* 4. Made with Zyvo: real posted videos, each with "Make one like this" */}
        <div className="mt-12">
          <MadeWithZyvo blocky={blockyLive} longFormItems={longFormCreations} arrivals={false} />
        </div>

        {/* 5. free credits + earning, then tutorials */}
        <div className="mt-12"><RewardsStrip /></div>
        <TutorialsRow />

        {/* The brand as people search for it ("zyvoai"), once, in the page's own text. */}
        <p className="mt-12 px-4 text-center text-[12px] text-white/50 md:px-[50px]" data-testid="home-brand-line">Zyvo (ZyvoAI) · AI video generator for YouTube, TikTok and Reels</p>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useStudioV2 } from "../../lib/studioV2";
import { clearTownTopic, peekTownTopic } from "../../lib/promptHandoff";
import AuthModal from "../../components/AuthModal";
import BlockyWorldsStudio from "../../components/viral-tools/blocky-worlds/BlockyWorldsStudio";
import FaceAsmrPaywall from "../../components/viral-tools/face-asmr/FaceAsmrPaywall";
import NoCreditsModal from "../../components/viral-tools/shared/NoCreditsModal";
import { LaunchDealBar } from "../../components/offer/LaunchDealBanners.jsx";
import { accessFor } from "../../../supabase/functions/_shared/blockyWorlds/access.js";
import { DEV_MOCK } from "../../components/viral-tools/blocky-worlds/api/blockyWorldsApi";
import { BLOCKY_WORLDS_PATH } from "../../data/blockyWorlds";
import { useAuth } from "../../context/AuthContext";
import { useProfileCredits } from "../../hooks/useProfileCredits";
import { supabase } from "../../lib/supabaseClient";

// Local dev (npm run dev) talks to the real server by default. ?mock=1 runs the free mock (dev/devApi.js); only then
// ?as=guest|free|starter|pro picks who is looking (starter if not given) and ?renderer=0 shows "video making is off".
const DEV_AS = DEV_MOCK ? new URLSearchParams(window.location.search).get("as") ?? "starter" : null;

/**
 * Blocky Worlds: "In this world..." story videos. Everyone the page is open to can browse ideas; writing scripts and
 * making videos need a paid plan (the server enforces the same rule: _shared/blockyWorlds/access.js). The page is
 * behind the server's switch until launch (BLOCKY_WORLDS_ACCESS, data/blockyWorlds.js): the route's BlockyWorldsGate and
 * the studio send visitors away when the server says the template isn't open to them.
 */
/**
 * (owner 2026-11-29, the release) an account with the new UI: the old page leads into the new flow, Maestro (the free
 * In This Town video, the director review). A rule typed on the public page comes along as the first message.
 * ?old=1 keeps the old page (the owner's look at it).
 */
export default function BlockyWorlds() {
  const v2 = useStudioV2();
  const location = useLocation();
  const keepOld = new URLSearchParams(location.search).get("old") === "1";
  const [topic] = useState(() => peekTownTopic().trim());   // read once (pure); cleared after the move
  const leave = v2.on && !keepOld;
  useEffect(() => { if (leave) clearTownTopic(); }, [leave]);
  if (!v2.ready && !keepOld) return null;   // a moment while the server answers (no flash of the old page)
  if (leave) {
    return <Navigate replace to="/maestro" state={topic ? { text: `Make an In This Town video: ${topic}` } : undefined} />;
  }
  return <BlockyWorldsOld />;
}

function BlockyWorldsOld() {
  const { user, loading: authLoading } = useAuth();
  const [planCode, setPlanCode] = useState(null);
  const [gate, setGate] = useState(null); // "signup" | "upgrade" | null
  const [noCredits, setNoCredits] = useState(null); // { needed } | null
  const balance = useProfileCredits();

  useEffect(() => {
    if (authLoading || !user || DEV_AS) return undefined;
    let mounted = true;
    supabase.from("profiles").select("plan_code").eq("id", user.id).single().then(({ data, error }) => {
      if (mounted) setPlanCode(error ? null : String(data?.plan_code || "free").toLowerCase());
    });
    return () => { mounted = false; };
  }, [authLoading, user]);

  const signedIn = DEV_AS ? DEV_AS !== "guest" : Boolean(user);
  const plan = DEV_AS ? (DEV_AS === "guest" ? null : DEV_AS) : planCode;
  const access = authLoading && !DEV_AS ? "unknown" : accessFor({ signedIn, planCode: plan });

  return (
    <>
      {/* The launch deal bar (until Sunday 23:59 Finnish) for visitors without a paid plan; nothing after the end. */}
      <div className="flex h-full w-full flex-col">
        {(access === "guest" || access === "free") && <LaunchDealBar onClick={() => setGate(access === "guest" ? "signup" : "upgrade")} />}
        <div className="min-h-0 w-full flex-1">
          <BlockyWorldsStudio
            access={access}
            balance={DEV_AS ? 500 : balance}
            onSignUp={() => setGate("signup")}
            onUpgrade={() => setGate("upgrade")}
            onNoCredits={(needed) => setNoCredits({ needed })}
          />
        </div>
      </div>
      {gate === "signup" && (
        <AuthModal mode="signup" title="Sign up to start" subtitle="Free to join. Get story ideas and make your own blocky world videos." returnTo={BLOCKY_WORLDS_PATH} onClose={() => setGate(null)} />
      )}
      <FaceAsmrPaywall
        open={gate === "upgrade"}
        onClose={() => setGate(null)}
        isGuest={false}
        toolName="In This Town"
        previewSrc="/media/how-its-built/in-this-town-card-9x16-clean.webp"
        title="In This Town videos are for paid plans"
        subtitle="Upgrade to write the full story and make the video."
        planLines={{ starter: "In This Town, with the Zyvo end card", pro: "In This Town, end card can be removed", generative: "In This Town, end card can be removed" }}
        dropFeatures={["Watermark-free exports"]}
      />
      <NoCreditsModal open={Boolean(noCredits)} onClose={() => setNoCredits(null)} creditsNeeded={noCredits?.needed ?? 0} creditBalance={balance} />
    </>
  );
}

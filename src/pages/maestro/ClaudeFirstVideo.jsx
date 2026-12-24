import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowDown, Check, Copy, Download, ExternalLink, Loader2 } from "lucide-react";
import { ConnectPanel } from "../../components/create/ClaudeOption";
import { useKitDownload } from "../../components/studio-kit/useKitDownload";
import { useAuth } from "../../context/AuthContext";
import { STUDIO_PROJECTS_PATH } from "../../data/studioKit";
import { MAESTRO_PATH } from "../../data/styles";
import { claudeFirstVideoPrompt, ELEVENLABS_TTS, TOWN_FINISH_ESTIMATE, TOWN_KIT_PATH } from "../../lib/claudeFirstVideo";
import { peekPendingPrompt } from "../../lib/pendingPrompt";
import { CONNECTOR_MOCK, connector } from "../../lib/zyvoConnector";
import OnboardingSpin from "../../components/rewards/OnboardingSpin";
import { useOnboardingSpin } from "../../lib/onboardingSpin";
import FirstVideoChoice from "../../components/onboarding/FirstVideoChoice";
import { useScaryAccess } from "../../lib/scaryStories";
import { HUB_PATH, hubStatus } from "../../lib/creatorHub";

const VIDEO_SCOPES = ["videos", "spend"];

function SetupStep({ number, title, highlighted = false, children }) {
  return (
    <li className={`flex gap-3 rounded-2xl border p-3.5 sm:gap-4 sm:p-4 ${highlighted ? "border-lime-300/35 bg-lime-300/[0.07]" : "border-white/10 bg-white/[0.03]"}`}>
      <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${highlighted ? "bg-lime-300 text-[#11150D]" : "bg-white/10 text-white/75"}`}>{number}</span>
      <div className="min-w-0 flex-1">
        <h2 className="pt-0.5 text-[16px] font-bold text-white">{title}</h2>
        {children}
      </div>
    </li>
  );
}

// (owner 2026-12-24, step 13) an account made after the creator hub was switched on goes there instead; asked BEFORE the
// page below, which earns the welcome spin the moment it opens. No answer within 4 seconds = today's page.
export default function ClaudeFirstVideo() {
  const { user } = useAuth();
  const [hub, setHub] = useState(null);
  useEffect(() => { let live = true; hubStatus(user?.id).then((s) => live && setHub(Boolean(s.open))); return () => { live = false; }; }, [user?.id]);
  if (hub === null) return <div className="grid place-items-center py-16"><Loader2 className="h-5 w-5 animate-spin text-white/60" aria-label="Loading" /></div>;
  return hub ? <Navigate to={HUB_PATH} replace /> : <FirstVideoToday />;
}

function FirstVideoToday() {
  const { user } = useAuth();
  const navigate = useNavigate();
  // (owner 2026-12-09) the onboarding step after the survey: while REWARDS_ACCESS lets the account in, the welcome spin
  // ("You have earned a spin!") comes first, then its prize. Everyone else (and while the answer loads) sees this page as before.
  const spin = useOnboardingSpin();
  // (owner 2026-12-03) then: "What video would you like to make first?" while Scary Stories is open for this account.
  // In This Town goes on here (the kit); a Scary Story opens Maestro with its card (the first episode free for new accounts).
  const scary = useScaryAccess();
  const [choice, setChoice] = useState(null);
  if (spin !== "off" && spin !== "loading") return <OnboardingSpin state={spin} />;
  if (scary.loading) return <div className="grid place-items-center py-16"><Loader2 className="h-5 w-5 animate-spin text-white/60" aria-label="Loading" /></div>;
  if (scary.allowed && !choice) {
    return <FirstVideoChoice freeScary={scary.freeFirst} onPick={(id) => (id === "scary" ? navigate(MAESTRO_PATH, { state: { scaryStart: true } }) : setChoice(id))} />;
  }
  return <FirstVideoStep key={user.id} />;
}

function FirstVideoStep() {
  const kit = useKitDownload();
  const [connected, setConnected] = useState(false);
  const [availability, setAvailability] = useState("loading");
  const [idea, setIdea] = useState(() => peekPendingPrompt("maestro"));
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const prompt = claudeFirstVideoPrompt(idea);

  const checkFinish = useCallback(async () => {
    setAvailability("loading");
    try {
      const result = await connector("/account/studio");
      setAvailability(!result.open ? "closed" : result.freeFinish ? "free" : "local");
    } catch {
      setAvailability("error");
    }
  }, []);

  useEffect(() => {
    document.title = "Your first video with Claude | Zyvo";
    checkFinish();
  }, [checkFinish]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }

  const setupAvailable = availability === "free" || availability === "local";
  return (
    <main className="mx-auto w-full max-w-[680px] px-4 pb-12 pt-7 sm:px-6 sm:pt-10" data-testid="claude-first-video">
      <header>
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-[#D97757]/30 bg-[#D97757]/10">
            <img src="/brand/claude.svg" alt="Claude logo" width="28" height="28" />
          </span>
          {CONNECTOR_MOCK && <span className="text-xs font-semibold text-amber-200">Test mode</span>}
        </div>
        <h1 className="mt-3 text-[29px] font-black leading-tight tracking-tight text-white sm:text-[36px]">Make your first video with Claude</h1>
        {availability === "free" && <p className="mt-2 text-sm font-semibold text-lime-200">Free first Zyvo finish with voice, captions, and music.</p>}
        {availability === "local" && <p className="mt-2 text-sm text-white/70">You can build and export locally with the free kit.</p>}
        <p className="mt-1 text-sm text-white/60">You’ll use Claude Code and Roblox Studio on your computer.</p>
      </header>

      {availability === "loading" && <p role="status" className="mt-5 text-sm text-white/65">Checking your first-video offer…</p>}
      {availability === "closed" && <p className="mt-5 text-sm text-white/75">The Zyvo connector is currently unavailable for this account.</p>}
      {availability === "error" && <p className="mt-5 text-sm text-white/75">Couldn’t check your first-video offer. <button type="button" onClick={checkFinish} className="font-semibold text-lime-200 underline">Try again</button></p>}

      {setupAvailable && (
        <ol className="mt-5 space-y-2.5" aria-label="First video setup">
          <SetupStep number={1} title="Download the free Studio Kit">
            <p className="mt-1 text-sm text-white/65">Leave the ZIP in Downloads. Claude will install it.</p>
            <button type="button" onClick={kit.download} disabled={kit.busy} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg bg-white/10 px-3.5 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-60" data-testid="first-video-kit-download">
              {kit.busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}Download Studio Kit
            </button>
            {kit.notice && <p role="status" className="mt-2 text-sm text-amber-200">{kit.notice}</p>}
          </SetupStep>

          <SetupStep number={2} title="Connect Claude">
            <ConnectPanel onConnected={setConnected} requiredScopes={VIDEO_SCOPES} compact />
          </SetupStep>

          <SetupStep number={3} title="Copy and paste Maestro’s prompt" highlighted={connected}>
            <p className="mt-1 text-sm text-white/70">Paste it into Claude’s <strong className="text-white">Code</strong> tab. Claude installs the kit and connects Roblox Studio.</p>
            <button type="button" onClick={copyPrompt} disabled={!connected} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-lime-300 px-4 py-2 text-sm font-black text-[#11150D] hover:bg-lime-200 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/55 sm:w-auto" data-testid="first-video-copy">
              {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}{copied ? "Prompt copied" : "Copy Maestro’s prompt"}
            </button>
            <p role="status" className="mt-2 text-[13px] text-white/65">{copyError ? "Select and copy the prompt below." : copied ? "Now paste it into Claude’s Code tab, or into Claude Code in your terminal." : !connected ? "Connect Claude to copy the prompt." : ""}</p>
            {copyError && <textarea aria-label="Maestro’s prompt for Claude" readOnly value={prompt} rows={6} onFocus={(event) => event.target.select()} className="mt-2 w-full rounded-xl border border-white/15 bg-black/25 p-3 text-sm text-white" />}
            {connected && (
              <details className="mt-2 text-[13px] text-white/65">
                <summary className="cursor-pointer hover:text-white">{idea ? "Edit your story idea" : "Add a story idea (optional)"}</summary>
                <textarea aria-label="Your story idea" rows={2} maxLength={2000} value={idea} onChange={(event) => { setIdea(event.target.value); setCopied(false); setCopyError(false); }} placeholder="In this town, every time someone laughs, they grow taller…" className="mt-2 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-sm text-white placeholder:text-white/45 focus:border-lime-300/60 focus:outline-none" />
              </details>
            )}
          </SetupStep>
        </ol>
      )}

      {setupAvailable && (
        <details className="mt-4 text-sm text-white/65">
          <summary className="cursor-pointer font-semibold hover:text-white">What does it cost?</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Building and reshoots use your Claude allowance.</li>
            <li>Zyvo voice and finishing after the free offer usually cost {TOWN_FINISH_ESTIMATE}. Claude shows the exact quote for approval.</li>
            <li>You can make the full video in Zyvo or export locally with your own audio. <a href={ELEVENLABS_TTS} target="_blank" rel="noreferrer" className="font-semibold text-lime-200 underline">ElevenLabs Free</a> supports non-commercial use with attribution.</li>
          </ul>
        </details>
      )}

      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
        <Link to={MAESTRO_PATH} className="text-white/65 hover:text-white">Continue to Maestro</Link>
        {setupAvailable && <a href={TOWN_KIT_PATH} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-white/65 hover:text-white">Setup guide <ExternalLink className="h-3 w-3" aria-hidden="true" /></a>}
        {connected && <Link to={STUDIO_PROJECTS_PATH} className="text-lime-200 hover:underline">Open MCP Studio</Link>}
      </div>
    </main>
  );
}

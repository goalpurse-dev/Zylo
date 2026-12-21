// The first question after onboarding (owner 2026-12-03): "What video would you like to make first?"
//   In This Town  -> the kit flow on the same page (build it in your own Roblox Studio with Claude)
//   Scary Story   -> Maestro, with the Scary Stories card open (pick a story, make episode 1; free for a new account)
// Shown only while Scary Stories is open for the account (scary-api access); otherwise the page goes straight to the kit.
import OnboardingSpin from "../rewards/OnboardingSpin";
import { useOnboardingSpin } from "../../lib/onboardingSpin";
import { saveFirstVideoChoice } from "../../lib/onboarding";

const OPTIONS = [
  {
    id: "town", title: "In This Town", line: "A narrated story in a blocky 3D town with one strange rule. You build it with Claude in your own Roblox Studio.",
    video: "/in-this-town/clips/plane-a.mp4", poster: "/in-this-town/stories/plane.webp", accent: "border-lime-300/35 hover:border-lime-300/70", tag: "text-lime-200",
  },
  {
    id: "scary", title: "Scary Story", line: "A 75-second first-person horror episode. Pick a story and a twist, Maestro helps you make it.",
    video: "/styles/scary-stories/clips/under-the-bed.mp4", poster: "/styles/scary-stories/clips/under-the-bed.webp", accent: "border-rose-400/35 hover:border-rose-400/70", tag: "text-rose-300",
  },
];

// (owner 2026-12-09) while REWARDS_ACCESS lets the account in, this step is the wheel: "You have earned a spin!"
// (components/rewards/OnboardingSpin.jsx); everyone else keeps the choice below
export default function FirstVideoChoice(props) {
  const spin = useOnboardingSpin();
  if (spin !== "off") return <OnboardingSpin state={spin} />;
  return <FirstVideoPick {...props} />;
}

function FirstVideoPick({ freeScary = false, onPick }) {
  return (
    <main className="mx-auto w-full max-w-[680px] px-4 pb-12 pt-7 sm:px-6 sm:pt-10" data-testid="first-video-choice">
      <h1 className="text-[29px] font-black leading-tight tracking-tight text-white sm:text-[36px]">What video would you like to make first?</h1>
      <p className="mt-2 text-[15px] text-white/70">Pick one. You can make the other any time.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <button key={o.id} type="button" onClick={() => { saveFirstVideoChoice(o.id); onPick(o.id); }} data-testid={`first-video-${o.id}`}
            className={`group overflow-hidden rounded-2xl border bg-white/[0.03] text-left transition ${o.accent}`}>
            <video src={o.video} poster={o.poster} autoPlay muted loop playsInline preload="metadata" className="aspect-[9/12] w-full bg-black object-cover" />
            <div className="p-4">
              <p className="flex items-center gap-2 text-[18px] font-black text-white">
                {o.title}
                {o.id === "scary" && freeScary && <span className={`rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-black tracking-wider ${o.tag}`}>FIRST EPISODE FREE</span>}
              </p>
              <p className="mt-1 text-[14px] leading-snug text-white/70">{o.line}</p>
            </div>
          </button>
        ))}
      </div>
    </main>
  );
}

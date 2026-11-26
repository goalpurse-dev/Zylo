import { Eye } from "lucide-react";
import { PromptTabs } from "../home-v2/HomeHero.jsx";
import { LoopVideo } from "../create/StyleCard";
import { useVisibleStyles } from "../create/useCatalog";
import { viewsLabel } from "../create/motion";
import { isWide } from "../../data/styles";
import { useCreatorCount } from "../../lib/creatorCount";
import { useCountUp, useCycle, useOnScreen, useSettled } from "./hooks";

const WORDS = ["Roblox story", "3D explainer", "YouTube video"];
// where the side clips sit (wide screens only, in the space beside the 760 px column; never over the prompt box): left and right columns, each a little tilted, drifting at its own pace
const SPOTS = [
  { side: "left", top: "7%", x: "20px", w: 132, r: -6, d: 9, delay: 0 },
  { side: "left", top: "52%", x: "64px", w: 108, r: 4, d: 11, delay: -3 },
  { side: "right", top: "5%", x: "24px", w: 128, r: 5, d: 10, delay: -1.5 },
  { side: "right", top: "50%", x: "68px", w: 108, r: -4, d: 12, delay: -5 },
];

function SideClip({ style, spot }) {
  return (
    <div className="lh-float lh-side pointer-events-none absolute" style={{ top: spot.top, [spot.side]: spot.x, width: spot.w, "--r": `${spot.r}deg`, "--d": `${spot.d}s`, "--delay": `${spot.delay}s` }} aria-hidden="true">
      <div className="relative aspect-[9/16] overflow-hidden rounded-[18px] border border-white/10 shadow-[0_24px_60px_rgba(0,0,0,.6)]">
        <LoopVideo src={style.preview} poster={style.poster} className="h-full w-full" />
        {style.views > 0 && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur"><Eye className="h-3 w-3 text-lime-300" />{viewsLabel(style.views)}</span>
        )}
      </div>
      <p className="mt-1.5 text-center text-[11px] font-bold text-white/70">{style.name}</p>
    </div>
  );
}

/** 1. HERO: what Zyvo is in one line, the real number of creators, the prompt box, real template clips at the sides */
export default function LandingHero() {
  // nothing moves until the page has loaded and gone idle (start-up stays light)
  const settled = useSettled();
  const word = useCycle(WORDS.length, 2200, settled);
  const creators = useCreatorCount();
  const [ref, onScreen] = useOnScreen(0.3);
  const [countRef, countText] = useCountUp(creators, onScreen && settled);
  const clips = useVisibleStyles().filter((s) => !isWide(s) && s.preview).slice(0, SPOTS.length);
  return (
    <section ref={ref} className="lh-hero relative isolate overflow-hidden px-4 pb-10 pt-10 md:pb-16 md:pt-16" data-testid="landing-hero">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(190,242,100,0.13),rgba(255,255,255,0.03)_55%,transparent_100%)]" />
      {clips.map((s, i) => <SideClip key={s.id} style={s} spot={SPOTS[i]} />)}
      <div className="relative mx-auto max-w-[760px] text-center">
        <p className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[12.5px] font-semibold text-white/85" data-testid="creator-count">
          <span className="h-2 w-2 rounded-full bg-lime-300 shadow-[0_0_10px_rgba(190,242,100,.9)]" />
          Join <b className="tabular-nums text-white"><span ref={countRef}>{countText}</span>+</b> creators
        </p>
        <h1 className="lh-title font-black leading-[1.04] tracking-[-0.035em] text-white [text-wrap:balance]">
          Type an idea. <br className="lh-br" />Get{" "}a{" "}viral
          <span className="lh-word mt-1 text-lime-300" aria-live="polite">
            {WORDS.map((w, i) => <span key={w} data-on={i === word} aria-hidden={i !== word}>{w}.</span>)}
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-[560px] text-[16px] leading-snug text-white/80 md:text-[18px]">
          Zyvo writes the script, builds the scenes, adds the voice and captions, and hands you a finished video, ready to post.
        </p>
        <div className="mt-7"><PromptTabs typing={settled} placement="landing" /></div>
      </div>
    </section>
  );
}

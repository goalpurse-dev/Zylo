import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { TOWN_STORIES, GENRE } from "../../data/inThisTownLanding";
import { studioPath } from "../../data/styles";
import { trackCreate } from "../create/useCatalog";
import { TOWN_SECONDS, planOutputs } from "../../data/planEquivalents";
import { PRICING_PLANS } from "../../lib/pricingOutputs";
import { FOCUS, cx } from "../ui/zyvo/styles";
import { DISPLAY_FONT } from "./PlanCards";

// In This Town leads the pricing page (owner 2026-12-19): one of our own finished videos, "Make one like this" (opens
// the template in Short Form, like the landing page's cards) and the Starter count from the same shared calculation as
// the plan cards (_shared/planEquivalents.js).
const STORY = TOWN_STORIES[0];
const MAKE = `${studioPath("short-form")}?template=in-this-town`;

export default function TownLead() {
  const starter = planOutputs(PRICING_PLANS.starter.credits);
  return (
    <section aria-labelledby="town-lead-title" data-testid="town-lead"
      className="mx-auto flex w-full max-w-[760px] items-center gap-4 rounded-[24px] border border-lime-300/25 bg-[linear-gradient(160deg,rgba(190,242,100,0.08),rgba(190,242,100,0.02)_55%,#0E110D)] p-3 sm:gap-6 sm:p-4">
      <video src={STORY.video} poster={STORY.poster} controls playsInline preload="none" aria-label={`${STORY.title}, made with Zyvo`}
        className="aspect-[9/16] w-[118px] shrink-0 rounded-2xl bg-black object-cover sm:w-[168px]" />
      <div className="min-w-0 text-left">
        <span className="inline-block rounded-full bg-lime-300 px-2.5 py-1 text-[9.5px] font-black uppercase tracking-wide text-[#11150D]">Most popular template</span>
        <h2 id="town-lead-title" style={DISPLAY_FONT} className="mt-2 text-[26px] font-extrabold uppercase leading-none text-white sm:text-[34px]">In This Town</h2>
        <p className="mt-1.5 text-[12.5px] leading-snug text-white/55 sm:text-[13.5px]">
          {GENRE ? `${GENRE.style} story shorts` : "Blocky story shorts"}, voiced and rendered in 3D. This one: “{STORY.title}”.
        </p>
        <p className="mt-2 text-[12.5px] leading-snug text-white/80 sm:text-[13.5px]">
          Starter makes about <b className="text-lime-300">{starter.town}</b> a month on Zyvo, or about <b className="text-lime-300">{starter.townClaude}</b> with the Claude connection ({TOWN_SECONDS} s each).
        </p>
        <Link to={MAKE} onClick={() => trackCreate("style_selected", { style: "in-this-town", placement: "pricing_lead" })}
          className={cx("mt-3 inline-flex items-center gap-1.5 rounded-xl bg-lime-300 px-4 py-2 text-[13px] font-black text-[#11150D] hover:bg-lime-200", FOCUS)}>
          Make one like this <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

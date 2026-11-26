import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Copy } from "lucide-react";
import { TOWN_STORIES } from "../../data/inThisTownLanding";
import { studioPath } from "../../data/styles";
import { trackCreate } from "../create/useCatalog";
import { LoopVideo } from "../create/StyleCard";

// 5. Real videos made with Zyvo. None of them has a saved prompt, so each shows a prompt that would make it, marked
// "Example prompt". `stats` only when we have real numbers for that post (none yet: then nothing is shown).
const VIDEOS = [
  ...TOWN_STORIES.map((s) => ({
    id: s.id, title: s.title, video: s.video, poster: s.poster, loop: s.loop, template: "In This Town", to: `${studioPath("short-form")}?template=in-this-town`,
    prompt: { milo: "In this town, every time you laugh, you grow. Milo is the most ticklish kid in town.", tower: "In this town, the higher you live, the richer you are. Every time a kid rides the lift up, a warm coin falls from the sky.", plane: "In this town, we all live inside a plane, and unbuckling early lets the Sky Wind in." }[s.id],
  })),
  { id: "landfill", title: "How a landfill works", video: "/cutaway-explainer/demo-landfill-clean.mp4", poster: "/onboarding/demo/landfill.jpg", template: "Cutaway Explainer", to: `${studioPath("explainer")}?template=cutaway-explainer`, prompt: "How a landfill works, from the garbage truck to the layers underground." },
  { id: "french-drain", title: "How a French drain works", video: "/cutaway-explainer/example-french-drain-clean.mp4", poster: "/onboarding/demo/french_drain.jpg", template: "Cutaway Explainer", to: `${studioPath("explainer")}?template=cutaway-explainer`, prompt: "How a French drain works and why it keeps a basement dry." },
];

export default function SeeItMakeYours() {
  const [pick, setPick] = useState(VIDEOS[0].id);
  const [copied, setCopied] = useState(false);
  const v = VIDEOS.find((x) => x.id === pick);
  const copy = async () => {
    try { await navigator.clipboard.writeText(v.prompt); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* no clipboard */ }
    trackCreate("landing_copy_prompt", { target: v.id });
  };
  return (
    <section className="px-4 md:px-[50px]" aria-labelledby="see-it" data-testid="see-it">
      <h2 id="see-it" className="text-center text-[28px] font-black leading-tight tracking-[-0.03em] text-white md:text-[42px]">See it. Then make yours.</h2>
      <p className="mt-2 text-center text-[15px] text-white/75">Real videos made with Zyvo.</p>
      <div className="mx-auto mt-8 grid max-w-[980px] items-center gap-6 md:grid-cols-[minmax(0,300px)_1fr] md:gap-10">
        <div className="relative mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-[22px] border border-white/10 bg-black shadow-[0_30px_80px_rgba(0,0,0,.6)]">
          <video key={v.video} src={v.video} poster={v.poster} controls muted playsInline preload="none" className="h-full w-full object-contain" />
        </div>
        <div>
          <p className="text-[12px] font-black uppercase tracking-[0.16em] text-lime-300">{v.template}</p>
          <h3 className="mt-1 text-[24px] font-black leading-tight text-white md:text-[30px]">{v.title}</h3>
          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">Example prompt</p>
              <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[12px] font-bold text-white hover:border-white/30">
                {copied ? <Check className="h-3.5 w-3.5 text-lime-300" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="mt-2 text-[15.5px] leading-snug text-white">“{v.prompt}”</p>
          </div>
          <Link to={v.to} onClick={() => trackCreate("landing_make_like", { target: v.id })} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-lime-300 px-5 py-3 text-[15px] font-black text-[#11150D] hover:bg-lime-200">
            Make one like this <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
      {/* the strip: more real videos; a tap shows it above */}
      <div className="mx-auto mt-8 flex max-w-[980px] gap-3 overflow-x-auto pb-2 [scrollbar-width:none] md:justify-center [&::-webkit-scrollbar]:hidden">
        {VIDEOS.map((x) => (
          <button key={x.id} type="button" onClick={() => setPick(x.id)} aria-pressed={x.id === pick} className={`w-[104px] shrink-0 overflow-hidden rounded-[14px] border text-left transition md:w-[120px] ${x.id === pick ? "border-lime-300" : "border-white/10 hover:border-white/30"}`}>
            <div className="aspect-[9/16]"><LoopVideo src={x.loop ?? null} poster={x.poster} hoverOnly className="h-full w-full" /></div>
            <p className="line-clamp-2 px-2 py-1.5 text-[11px] font-semibold leading-tight text-white/85">{x.title}</p>
          </button>
        ))}
      </div>
    </section>
  );
}

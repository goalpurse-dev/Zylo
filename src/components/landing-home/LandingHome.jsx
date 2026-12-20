// HOME FOR VISITORS WHO AREN'T SIGNED IN (owner 2026-11-26): a real landing page, what Zyvo is and the proof, top to
// bottom. The hero comes with the page; every section below it is its own lazy chunk (the server render still has all
// of it: entry-server waits for everything). Signed-in people get the prompt-first Home (pages/workspace/HomeV2.jsx).
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import "./landingHome.css";
import { isHydratingFirstRender } from "../../lib/splitChunks.js";
import LandingHero from "./LandingHero";
import Reveal from "../create/Reveal";
import StudioCards from "../create/StudioCards.jsx";
import { HOME_MAX_W, TutorialsRow } from "../home-v2/HomeV2Sections.jsx";
import { Link } from "react-router-dom";
import { HOME_MAKER_LINKS } from "../../data/homeMakerLinks.js";

const BuildScroll = lazy(() => import("./BuildScroll"));
const OldWayNewWay = lazy(() => import("./OldWayNewWay"));
const SeeItMakeYours = lazy(() => import("./SeeItMakeYours"));
const TrendingTemplates = lazy(() => import("../home-v2/HomeHero.jsx").then((m) => ({ default: m.TrendingTemplates })));
const RewardsStrip = lazy(() => import("../home-v2/HomeHero.jsx").then((m) => ({ default: m.RewardsStrip })));
const ClaudeCards = lazy(() => import("./LandingExtras").then((m) => ({ default: m.ClaudeCards })));
const ToolBento = lazy(() => import("./LandingExtras").then((m) => ({ default: m.ToolBento })));
const FinalCta = lazy(() => import("./LandingExtras").then((m) => ({ default: m.FinalCta })));

// A section below the hero: the server render has it in full (crawlers); in the browser its code is fetched and it is
// drawn only once it comes within ~1.5 screens of view, so the first screen starts light. Its place is kept (no jump).
function Part({ children, h = 400, reveal = true, className = "mt-20 md:mt-28" }) {
  const ref = useRef(null);
  // the server render, and the browser's first (hydrating) render of it, have every section; later visits wait
  const [near, setNear] = useState(() => Boolean(import.meta.env?.SSR) || isHydratingFirstRender() || typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "150% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  const hold = <div style={{ minHeight: h }} aria-hidden="true" />;
  return (
    <div ref={ref} className={className}>
      {near ? <Suspense fallback={hold}>{reveal ? <Reveal>{children}</Reveal> : children}</Suspense> : hold}
    </div>
  );
}

export default function LandingHome() {
  return (
    <div className="flex-1 pb-24 lg:pb-12" data-testid="landing-home">
      <LandingHero />
      <div className={`mx-auto w-full ${HOME_MAX_W}`}>
        {/* 2. the studios */}
        <section className="mt-4 px-4 md:px-[50px]" aria-labelledby="landing-studios">
          <h2 id="landing-studios" className="text-[26px] font-black tracking-[-0.02em] text-white md:text-[34px]">Pick a studio</h2>
          <p className="mt-1 text-[14.5px] text-white/75">Every kind of video, each with ready templates.</p>
          <div className="mt-5"><StudioCards placement="landing" /></div>
        </section>
      </div>
      {/* 3. the world building itself as you scroll (full width, no reveal: it animates itself) */}
      <Part h={900} reveal={false} className="mt-16"><BuildScroll /></Part>
      <div className={`mx-auto w-full ${HOME_MAX_W}`}>
        <Part h={520}><OldWayNewWay /></Part>
        <Part h={640}><SeeItMakeYours /></Part>
        <Part h={700}><TrendingTemplates /></Part>
        <Part h={260}><ClaudeCards /></Part>
        <Part h={620}><ToolBento /></Part>
        <Part h={120}><RewardsStrip /></Part>
        <Part h={320} reveal={false} className=""><TutorialsRow /></Part>
        <Part h={320}><FinalCta /></Part>
        {/* Every video maker, as plain links (data/homeMakerLinks.js): not in a Part, so the pre-rendered Home has them */}
        <nav className="mt-14 px-4 md:px-[50px]" aria-labelledby="landing-makers" data-testid="home-maker-links">
          <h2 id="landing-makers" className="text-[15px] font-black uppercase tracking-[0.12em] text-white/70">Video makers</h2>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2.5 text-[14px]">
            {HOME_MAKER_LINKS.map((l) => (
              <li key={l.to}><Link to={l.to} className="text-white/75 underline-offset-4 hover:text-white hover:underline">{l.label}</Link></li>
            ))}
          </ul>
        </nav>
        {/* The brand as people search for it ("zyvoai"), once, in the page's own text. */}
        <p className="mt-12 px-4 text-center text-[12px] text-white/50 md:px-[50px]" data-testid="home-brand-line">Zyvo (ZyvoAI) · AI video generator for YouTube, TikTok and Reels</p>
      </div>
    </div>
  );
}

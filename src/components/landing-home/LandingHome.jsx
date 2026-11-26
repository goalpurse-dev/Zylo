// HOME FOR VISITORS WHO AREN'T SIGNED IN (owner 2026-11-26): a real landing page, what Zyvo is and the proof, top to
// bottom. The hero comes with the page; every section below it is its own lazy chunk (the server render still has all
// of it: entry-server waits for everything). Signed-in people get the prompt-first Home (pages/workspace/HomeV2.jsx).
import { lazy, Suspense } from "react";
import "./landingHome.css";
import LandingHero from "./LandingHero";
import Reveal from "../create/Reveal";
import StudioCards from "../create/StudioCards.jsx";
import { HOME_MAX_W, TutorialsRow } from "../home-v2/HomeV2Sections.jsx";

const BuildScroll = lazy(() => import("./BuildScroll"));
const OldWayNewWay = lazy(() => import("./OldWayNewWay"));
const SeeItMakeYours = lazy(() => import("./SeeItMakeYours"));
const TrendingTemplates = lazy(() => import("../home-v2/HomeHero.jsx").then((m) => ({ default: m.TrendingTemplates })));
const RewardsStrip = lazy(() => import("../home-v2/HomeHero.jsx").then((m) => ({ default: m.RewardsStrip })));
const ClaudeCards = lazy(() => import("./LandingExtras").then((m) => ({ default: m.ClaudeCards })));
const ToolBento = lazy(() => import("./LandingExtras").then((m) => ({ default: m.ToolBento })));
const FinalCta = lazy(() => import("./LandingExtras").then((m) => ({ default: m.FinalCta })));

// a lazy section keeps its place while its code loads (no jump)
const Part = ({ children, h = 400, reveal = true, className = "mt-20 md:mt-28" }) => (
  <div className={className}>
    <Suspense fallback={<div style={{ minHeight: h }} aria-hidden="true" />}>{reveal ? <Reveal>{children}</Reveal> : children}</Suspense>
  </div>
);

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
        <TutorialsRow />
        <Part h={320}><FinalCta /></Part>
        {/* The brand as people search for it ("zyvoai"), once, in the page's own text. */}
        <p className="mt-12 px-4 text-center text-[12px] text-white/50 md:px-[50px]" data-testid="home-brand-line">Zyvo (ZyvoAI) · AI video generator for YouTube, TikTok and Reels</p>
      </div>
    </div>
  );
}

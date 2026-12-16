import { useEffect, useRef, useState } from "react";
import { Check, MousePointer2, Sparkles } from "lucide-react";
import { MAESTRO_AVATAR } from "../maestro/avatar";
import { useReducedMotion } from "../create/motion";
import { BLENDER_FLAT } from "../../../supabase/functions/_shared/blockyWorlds/blenderPricing.js";
import { useOnScreen } from "./hooks";

const ASK = "make me an In This Town story";
const PLAN = ["Hook: \"I just caught the whole bank with one hand.\"", "The rule: every time you laugh, you grow", "Milo tries not to laugh at school", "The town panics", "The twist"];

/** the left side: a made-up 3D app and an editor timeline, clips being dragged around (no real product shown) */
function OldWay() {
  const tracks = [
    [{ w: 26, x: 2, c: "bg-sky-400/70", dx: 18 }, { w: 30, x: 34, c: "bg-sky-400/50", dx: -12 }, { w: 22, x: 70, c: "bg-sky-400/60", dx: 10 }],
    [{ w: 40, x: 6, c: "bg-violet-400/60", dx: 22 }, { w: 28, x: 56, c: "bg-violet-400/45", dx: -16 }],
    [{ w: 70, x: 2, c: "bg-emerald-400/50", dx: 8 }],
    [{ w: 18, x: 10, c: "bg-amber-300/60", dx: 26 }, { w: 18, x: 44, c: "bg-amber-300/50", dx: -20 }, { w: 14, x: 78, c: "bg-amber-300/60", dx: 12 }],
  ];
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[20px] border border-white/10 bg-[#121314]" aria-hidden="true">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
        {["bg-rose-400/70", "bg-amber-300/70", "bg-emerald-400/70"].map((c) => <span key={c} className={`h-2.5 w-2.5 rounded-full ${c}`} />)}
        <span className="ml-2 text-[11px] font-semibold text-white/50">untitled_scene_final_v7.3d</span>
      </div>
      <div className="grid flex-1 grid-cols-[1fr_96px]">
        {/* the 3D viewport: a grid floor and a spinning box */}
        <div className="relative overflow-hidden bg-[linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] bg-[size:22px_22px]">
          <div className="lh-spin absolute left-1/2 top-1/2 -ml-8 -mt-8 h-16 w-16 rounded-md border-2 border-sky-300/60 bg-sky-300/10" />
          <span className="absolute left-2 top-2 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white/60">Perspective</span>
        </div>
        <ul className="space-y-1 border-l border-white/10 p-2 text-[10px] text-white/55">
          {["Camera", "Sun", "Street", "Bank", "Milo_rig", "Crowd_01", "Crowd_02"].map((x) => <li key={x} className="truncate rounded bg-white/[0.04] px-1.5 py-0.5">{x}</li>)}
        </ul>
      </div>
      {/* the editor timeline */}
      <div className="relative space-y-1.5 border-t border-white/10 bg-[#0e0f10] p-3">
        {tracks.map((t, i) => (
          <div key={i} className="relative h-4 rounded bg-white/[0.04]">
            {t.map((c, j) => <span key={j} className={`lh-clip absolute top-0 h-4 rounded ${c.c}`} style={{ left: `${c.x}%`, width: `${c.w}%`, "--dx": `${c.dx}px`, "--d": `${3 + j * 0.6}s`, "--delay": `${-i * 0.4}s` }} />)}
          </div>
        ))}
        <MousePointer2 className="lh-cursor absolute left-[40%] top-3 h-5 w-5 fill-white text-black" style={{ "--dx": "18px" }} />
      </div>
    </div>
  );
}

/**
 * The right side: a Maestro chat, in four steps that loop while it is on screen: ask (typed) -> plan -> generate ->
 * video. EVERY element is mounted from the start in its final place (the card never grows, nothing is cut off) and only
 * fades / slides in and out; the clip is one small real file (193 KB), loaded once and replayed every loop.
 */
const STEPS = ["ask", "plan", "generate", "video"];
const fade = (on, from = "translate-y-2") => `transition-all duration-500 ${on ? "opacity-100 translate-y-0 scale-100" : `opacity-0 ${from} pointer-events-none`}`;

function NewWay({ active }) {
  const reduced = useReducedMotion();
  const [typed, setTyped] = useState(reduced ? ASK.length : 0);
  const [step, setStep] = useState(reduced ? 3 : 0);
  const video = useRef(null);
  useEffect(() => {
    if (!active || reduced) return undefined;
    const t = [];
    const run = () => {
      setTyped(0); setStep(0);
      for (let i = 1; i <= ASK.length; i++) t.push(setTimeout(() => setTyped(i), 500 + i * 50));
      const end = 500 + ASK.length * 50;
      t.push(setTimeout(() => setStep(1), end + 500));
      t.push(setTimeout(() => setStep(2), end + 2600));
      t.push(setTimeout(() => setStep(3), end + 4400));
      t.push(setTimeout(run, end + 12000));
    };
    run();
    return () => t.forEach(clearTimeout);
  }, [active, reduced]);
  // the clip plays only on the video step while the section is on screen; rewinds for the next loop
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active && step === 3) { try { v.currentTime = 0; } catch { /* not ready */ } v.play?.().catch(() => {}); }
    else v.pause?.();
  }, [active, step]);
  const sent = step >= 1;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[20px] border border-lime-300/25 bg-[#121314]" data-demo-step={STEPS[step]} data-testid="chat-demo">
      <div className="flex shrink-0 items-center gap-2 border-b border-white/10 px-3 py-2">
        <img src={MAESTRO_AVATAR} alt="" width="22" height="22" className="h-[22px] w-[22px] rounded-full" loading="lazy" />
        <span className="text-[12px] font-bold text-white">Maestro</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
        {/* your message (its place is kept while it is still being typed below) */}
        <div className={`ml-auto max-w-[85%] shrink-0 rounded-[16px] rounded-br-md bg-white/[0.1] px-3 py-2 text-[13px] text-white ${fade(sent)}`}>{ASK}</div>
        {/* the plan and the video side by side: both have their final size from the start */}
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-2.5">
          <div className={`flex min-h-0 gap-2 ${fade(step >= 1 && step < 4, "translate-y-3")}`} style={{ transitionDelay: step === 1 ? "350ms" : "0ms" }}>
            <img src={MAESTRO_AVATAR} alt="" width="24" height="24" className="h-6 w-6 shrink-0 rounded-full" loading="lazy" />
            <div className="min-w-0 flex-1 overflow-hidden rounded-[14px] border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[12px] font-bold text-white">Here's the plan: 5 scenes, {BLENDER_FLAT.priceRowSec} seconds</p>
              <ul className="mt-1.5 space-y-0.5">{PLAN.map((x) => <li key={x} className="flex gap-1.5 text-[11.5px] leading-snug text-white/80"><Check className="mt-0.5 h-3 w-3 shrink-0 text-lime-300" />{x}</li>)}</ul>
              {/* one button, three looks: offer -> making -> done (same size every step) */}
              <div className="relative mt-2 h-7 w-full max-w-[220px] overflow-hidden rounded-lg">
                <span className={`absolute inset-0 inline-flex items-center justify-center gap-1 bg-lime-300 text-[11.5px] font-black text-[#11150D] transition-opacity duration-300 ${step <= 1 ? "opacity-100" : "opacity-0"}`}><Sparkles className="h-3 w-3" />Generate now ({BLENDER_FLAT.credits} credits)</span>
                <span className={`absolute inset-0 inline-flex items-center justify-center gap-1.5 bg-white/[0.08] text-[11.5px] font-bold text-white transition-opacity duration-300 ${step === 2 ? "opacity-100" : "opacity-0"}`}>
                  <span className={`absolute inset-y-0 left-0 bg-lime-300/25 ${step === 2 ? "w-full transition-[width] duration-[1700ms] ease-linear" : "w-0"}`} aria-hidden="true" />
                  <span className="relative">Making your video…</span>
                </span>
                <span className={`absolute inset-0 inline-flex items-center justify-center gap-1 bg-white/[0.08] text-[11.5px] font-bold text-lime-300 transition-opacity duration-300 ${step === 3 ? "opacity-100" : "opacity-0"}`}><Check className="h-3 w-3" />Ready</span>
              </div>
            </div>
          </div>
          {/* the finished video: a real clip, in a box that is always there */}
          <div className="relative aspect-[9/16] h-[200px] self-start overflow-hidden sm:h-[250px] rounded-[14px] border border-white/10 bg-black/40">
            <span className={`absolute inset-0 grid place-items-center text-center text-[10.5px] font-semibold text-white/40 transition-opacity duration-300 ${step === 3 ? "opacity-0" : "opacity-100"}`}>{step === 2 ? "Building…" : "Your video"}</span>
            <video ref={video} src="/in-this-town/clips/milo-a.mp4" poster="/in-this-town/clips/milo-a.webp" muted loop playsInline preload={active ? "auto" : "none"}
              className={`absolute inset-0 h-full w-full object-cover ${fade(step === 3, "scale-95")}`} />
          </div>
        </div>
        {/* the box you type in: always there; empties once sent */}
        <div className="shrink-0 rounded-[14px] border border-white/12 bg-black/30 px-3 py-2.5 text-[13px] text-white">
          {step === 0 ? <>{ASK.slice(0, typed)}<span className="lh-caret" /></> : <span className="text-white/40">Ask Maestro anything</span>}
        </div>
      </div>
    </div>
  );
}

/** 4. THE OLD WAY vs WITH ZYVO */
export default function OldWayNewWay() {
  const [ref, on] = useOnScreen(0.3);
  return (
    <section ref={ref} className={`px-4 md:px-[50px] ${on ? "lh-live" : ""}`} aria-labelledby="old-new" data-testid="old-way-new-way">
      <h2 id="old-new" className="text-center text-[28px] font-black leading-tight tracking-[-0.03em] text-white md:text-[42px]">Days of work, or one sentence.</h2>
      <div className="mx-auto mt-8 grid max-w-[1100px] gap-4 md:grid-cols-2">
        <div>
          <p className="mb-2 text-[13px] font-bold text-white/70">The old way: <span className="text-rose-300">days of work</span></p>
          <div className="h-[440px]"><OldWay /></div>
          <p className="mt-2 text-[12.5px] text-white/65">Build the set, rig the characters, record the voice, then edit for hours.</p>
        </div>
        <div>
          <p className="mb-2 text-[13px] font-bold text-white/70">With Zyvo: <span className="text-lime-300">one sentence</span></p>
          <div className="h-[440px]"><NewWay active={on} /></div>
          <p className="mt-2 text-[12.5px] text-white/65">Tell Maestro the idea, check the plan, press Generate.</p>
        </div>
      </div>
    </section>
  );
}

import { useEffect, useState } from "react";
import { Check, MousePointer2, Sparkles } from "lucide-react";
import { MAESTRO_AVATAR } from "../maestro/avatar";
import { useReducedMotion } from "../create/motion";
import { LoopVideo } from "../create/StyleCard";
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

/** the right side: a Maestro chat. The ask is typed, the plan appears, then the finished video plays (once on screen). */
function NewWay({ active }) {
  const reduced = useReducedMotion();
  const [typed, setTyped] = useState(reduced ? ASK.length : 0);
  const [stage, setStage] = useState(reduced ? 3 : 0); // 0 typing, 1 sent, 2 plan, 3 video
  useEffect(() => {
    if (!active || reduced) return undefined;
    let t = [];
    const run = () => {
      setTyped(0); setStage(0);
      for (let i = 1; i <= ASK.length; i++) t.push(setTimeout(() => setTyped(i), 400 + i * 55));
      const end = 400 + ASK.length * 55;
      t.push(setTimeout(() => setStage(1), end + 300));
      t.push(setTimeout(() => setStage(2), end + 1300));
      t.push(setTimeout(() => setStage(3), end + 3300));
      t.push(setTimeout(run, end + 11000));
    };
    run();
    return () => t.forEach(clearTimeout);
  }, [active, reduced]);
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[20px] border border-lime-300/25 bg-[#121314]">
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <img src={MAESTRO_AVATAR} alt="" width="22" height="22" className="h-[22px] w-[22px] rounded-full" loading="lazy" />
        <span className="text-[12px] font-bold text-white">Maestro</span>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-3">
        {stage >= 1 && <div className="ml-auto max-w-[85%] rounded-[16px] rounded-br-md bg-white/[0.1] px-3 py-2 text-[13px] text-white">{ASK}</div>}
        {stage >= 2 && (
          <div className="flex gap-2">
            <img src={MAESTRO_AVATAR} alt="" width="24" height="24" className="h-6 w-6 shrink-0 rounded-full" loading="lazy" />
            <div className="min-w-0 flex-1 rounded-[14px] border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[12px] font-bold text-white">Here's the plan: 5 scenes, 30 seconds</p>
              <ul className="mt-1.5 space-y-0.5">{PLAN.map((x) => <li key={x} className="flex gap-1.5 text-[11.5px] text-white/80"><Check className="mt-0.5 h-3 w-3 shrink-0 text-lime-300" />{x}</li>)}</ul>
              {stage === 2 && <span className="mt-2 inline-flex items-center gap-1 rounded-lg bg-lime-300 px-2.5 py-1 text-[11.5px] font-black text-[#11150D]"><Sparkles className="h-3 w-3" />Generate now ({BLENDER_FLAT.credits} credits)</span>}
            </div>
          </div>
        )}
        {stage >= 3 && (
          <div className="mx-auto aspect-[9/16] w-[46%] max-w-[150px] overflow-hidden rounded-[14px] border border-white/10">
            <LoopVideo src="/in-this-town/clips/milo-a.mp4" poster="/in-this-town/clips/milo-a.webp" className="h-full w-full" />
          </div>
        )}
        {stage === 0 && (
          <div className="mt-auto rounded-[14px] border border-white/12 bg-black/30 px-3 py-2.5 text-[13px] text-white">{ASK.slice(0, typed)}<span className="lh-caret" /></div>
        )}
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
          <div className="h-[380px]"><OldWay /></div>
          <p className="mt-2 text-[12.5px] text-white/65">Build the set, rig the characters, record the voice, then edit for hours.</p>
        </div>
        <div>
          <p className="mb-2 text-[13px] font-bold text-white/70">With Zyvo: <span className="text-lime-300">one sentence</span></p>
          <div className="h-[380px]"><NewWay active={on} /></div>
          <p className="mt-2 text-[12.5px] text-white/65">Tell Maestro the idea, check the plan, press Generate.</p>
        </div>
      </div>
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../create/motion";

// 3. "Not AI slop. Real 3D worlds." One In This Town shot builds up as you scroll: one still per stage, cut from our
// own build clip (public/media/how-its-built/steps, 16:9 on computers, 9:16 on phones). The copy stays true whatever
// renders it: real 3D worlds, our own characters, an AI director that plans and checks. No tool name, no time.
const STEPS = [
  { name: "Layout", line: "The street is laid out first: where everything goes." },
  { name: "Buildings", line: "Real 3D buildings go up, block by block." },
  { name: "Materials", line: "Colours, windows, signs and shop fronts." },
  { name: "Lighting", line: "Sun, shadows and sky for the mood of the story." },
  { name: "Characters", line: "Our own blocky cast walks in and acts the line." },
  { name: "Final frame", line: "Captions on, every frame checked against the script." },
];
const src = (shape, i) => `/media/how-its-built/steps/${shape}-${i + 1}.webp`;

export default function BuildScroll() {
  const reduced = useReducedMotion();
  const wrap = useRef(null);
  const [step, setStep] = useState(reduced ? STEPS.length - 1 : 0);
  const [p, setP] = useState(0);
  useEffect(() => {
    if (reduced) { setStep(STEPS.length - 1); return undefined; }
    const scroller = document.getElementById("workspace-scroll") ?? window;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = wrap.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const travel = Math.max(1, r.height - window.innerHeight);
        const prog = Math.min(1, Math.max(0, -r.top / travel));
        setP(prog);
        setStep(Math.min(STEPS.length - 1, Math.floor(prog * STEPS.length)));
      });
    };
    on();
    scroller.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); scroller.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, [reduced]);

  return (
    <section ref={wrap} className={reduced ? "relative" : "relative h-[320vh]"} aria-labelledby="real-3d" data-testid="build-scroll">
      <div className={`${reduced ? "" : "sticky top-0 h-[100svh]"} flex flex-col justify-center px-4 py-10 md:px-[50px]`}>
        <div className="mx-auto grid w-full max-w-[1200px] items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-10">
          <div>
            <p className="text-[12px] font-black uppercase tracking-[0.18em] text-lime-300">How it's built</p>
            <h2 id="real-3d" className="mt-2 text-[30px] font-black leading-[1.02] tracking-[-0.03em] text-white md:text-[46px]">Not AI slop.<br />Real 3D worlds.</h2>
            <p className="mt-3 max-w-[440px] text-[15px] leading-snug text-white/80 md:text-[16.5px]">
              Every story is shot in a real 3D world with our own characters. An AI director plans every shot and checks every frame before the video is yours.
            </p>
            <ol className="mt-5 hidden space-y-1.5 md:block">
              {STEPS.map((s, i) => (
                <li key={s.name} className={`flex items-start gap-3 rounded-xl px-3 py-2 transition ${i === step ? "bg-white/[0.07]" : ""}`}>
                  <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-black transition ${i <= step ? "bg-lime-300 text-[#11150D]" : "bg-white/10 text-white/60"}`}>{i + 1}</span>
                  <span><span className={`block text-[14.5px] font-bold ${i <= step ? "text-white" : "text-white/55"}`}>{s.name}</span>{i === step && <span className="block text-[13px] text-white/75">{s.line}</span>}</span>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <div className="relative mx-auto aspect-[9/16] max-h-[62svh] overflow-hidden rounded-[22px] border border-white/10 bg-[#0d0f10] shadow-[0_30px_80px_rgba(0,0,0,.6)] md:aspect-video md:max-h-none">
              {STEPS.map((s, i) => (
                <picture key={s.name}>
                  <source media="(max-width: 767px)" srcSet={src("9x16", i)} />
                  <img src={src("16x9", i)} alt={i === STEPS.length - 1 ? "A finished In This Town frame: a blocky 3D street with shops, cars and a giant kid" : ""} loading="lazy" decoding="async" width={1280} height={720}
                    className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500" style={{ opacity: i === step ? 1 : 0 }} />
                </picture>
              ))}
            </div>
            {/* phones: the stage under the picture */}
            <div className="mt-3 md:hidden">
              <p className="text-center text-[14px] font-bold text-white">{step + 1}. {STEPS[step].name}</p>
              <p className="text-center text-[13px] text-white/75">{STEPS[step].line}</p>
            </div>
            {!reduced && <div className="mx-auto mt-3 h-1 max-w-[360px] overflow-hidden rounded-full bg-white/10" aria-hidden="true"><div className="h-full rounded-full bg-lime-300" style={{ width: `${Math.round(p * 100)}%` }} /></div>}
          </div>
        </div>
      </div>
    </section>
  );
}

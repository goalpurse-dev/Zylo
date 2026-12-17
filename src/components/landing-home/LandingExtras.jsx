import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Captions, Clapperboard, Image as ImageIcon, Link2, MessageCircle, Mic, Send } from "lucide-react";
import { CONNECT_CLAUDE_PATH } from "../../data/studioKit";
import { MAESTRO_AVATAR } from "../maestro/avatar";
import { QUICK_INSPIRATION } from "../create/quickInspiration";
import { useStudios } from "../create/useCatalog";
import { useReducedMotion, useTypewriter } from "../create/motion";
import { PRICING_PLANS } from "../../lib/pricingOutputs";
import { CLAUDE_TOWN_SECONDS, claudeTownVideos, planEquivalents } from "../../data/planEquivalents";
import AuthModal from "../AuthModal";
import { useCycle, useOnScreen } from "./hooks";

/* ─── 7. USE IT IN YOUR CLAUDE ─────────────────────────────────────────── */
const CLAUDE_STEPS = [
  { icon: Link2, title: "Connect", text: "Add Zyvo to your Claude in about a minute." },
  { icon: MessageCircle, title: "Ask", text: "\"Make me an In This Town story about a kid who can't stop sneezing.\"" },
  { icon: Send, title: "Post", text: "Get the finished video back, ready for TikTok, Reels and Shorts." },
];
export function ClaudeCards() {
  return (
    <section className="px-4 md:px-[50px]" aria-labelledby="in-claude" data-testid="use-in-claude">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="in-claude" className="text-[26px] font-black tracking-[-0.02em] text-white md:text-[34px]">Use it in your Claude</h2>
          <p className="mt-1 text-[14.5px] text-white/75">Already chatting with Claude? Make Zyvo videos right there.</p>
        </div>
        <Link to={CONNECT_CLAUDE_PATH} className="inline-flex items-center gap-1 text-[14px] font-bold text-lime-300 hover:underline">How to connect <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {CLAUDE_STEPS.map((s, i) => (
          <Link key={s.title} to={CONNECT_CLAUDE_PATH} className="group rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-lime-300/40">
            <span className="flex items-center gap-2 text-[12px] font-black text-lime-300"><span className="grid h-6 w-6 place-items-center rounded-full bg-lime-300 text-[#11150D]">{i + 1}</span>{s.title}</span>
            <s.icon className="mt-3 h-6 w-6 text-white/85" />
            <p className="mt-2 text-[14px] leading-snug text-white/85">{s.text}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ─── 8. EVERY TOOL, SHOWN WORKING ─────────────────────────────────────── */
const CHAT = ["Make me a 3D explainer about how a submarine dives", "Turn this into a spooky In This Town story", "Make the hook stronger"];
const CAPTION = ["In", "this", "town,", "every", "time", "you", "laugh,", "you", "grow."];

function Tile({ title, text, icon, className = "", children }) {
  return (
    <div className={`flex flex-col overflow-hidden rounded-[20px] border border-white/10 bg-[#111314] ${className}`}>
      <div className="relative min-h-[150px] flex-1 overflow-hidden bg-black/30">{children}</div>
      <div className="p-4">
        <p className="flex items-center gap-2 text-[15px] font-black text-white">{icon}{title}</p>
        <p className="mt-1 text-[13px] leading-snug text-white/70">{text}</p>
      </div>
    </div>
  );
}

export function ToolBento() {
  const [ref, on] = useOnScreen(0.2);
  const reduced = useReducedMotion();
  const typed = useTypewriter(CHAT, { active: on, fallback: CHAT[0] });
  const word = useCycle(CAPTION.length + 3, 380, on);
  const studios = useStudios();
  const shot = useCycle(Math.max(1, studios.length), 2000, on);
  const images = QUICK_INSPIRATION.slice(0, 6);
  return (
    <section ref={ref} className={`px-4 md:px-[50px] ${on ? "lh-live" : ""}`} aria-labelledby="every-tool" data-testid="tool-bento">
      <h2 id="every-tool" className="text-center text-[28px] font-black leading-tight tracking-[-0.03em] text-white md:text-[42px]">Every tool, shown working</h2>
      <div className="mx-auto mt-8 grid max-w-[1100px] gap-3 md:grid-cols-3 md:grid-rows-2">
        <Tile title="Maestro" text="Your AI director. Ask for any video, change anything in plain words." icon={<MessageCircle className="h-4 w-4 text-lime-300" />} className="md:col-span-2">
          <div className="flex h-full flex-col justify-end gap-2 p-4">
            <div className="ml-auto max-w-[80%] rounded-[16px] rounded-br-md bg-white/[0.1] px-3 py-2 text-[13.5px] text-white">{reduced ? CHAT[0] : typed}<span className="lh-caret" /></div>
            <div className="flex items-center gap-2"><img src={MAESTRO_AVATAR} alt="" width="26" height="26" loading="lazy" className="h-[26px] w-[26px] rounded-full" /><span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-lime-300 motion-reduce:animate-none" style={{ animationDelay: `${i * 120}ms` }} />)}</span></div>
          </div>
        </Tile>
        <Tile title="Quick Generate" text="Images and short clips from one line." icon={<ImageIcon className="h-4 w-4 text-lime-300" />}>
          <div className="grid h-full grid-cols-3 gap-1 p-2">
            {images.map((x, i) => <img key={i} src={x.src} alt="" loading="lazy" className="lh-pop h-full w-full rounded-md object-cover" style={{ "--delay": `${i * 0.35}s` }} />)}
          </div>
        </Tile>
        <Tile title="Captions" text="Word-by-word captions, timed to the voice." icon={<Captions className="h-4 w-4 text-lime-300" />}>
          <div className="grid h-full place-items-center p-4">
            <p className="text-center text-[20px] font-black uppercase leading-tight tracking-tight [text-shadow:0_2px_0_#000]">
              {CAPTION.map((w, i) => <span key={i} className={`mx-1 inline-block transition ${reduced || i < word ? "text-white" : "text-white/15"} ${!reduced && i === word - 1 ? "scale-110 text-lime-300" : ""}`}>{w}</span>)}
            </p>
          </div>
        </Tile>
        <Tile title="Voice" text="Natural voices that tell the story for you." icon={<Mic className="h-4 w-4 text-lime-300" />}>
          <div className="flex h-full items-center justify-center gap-[3px] px-6" aria-hidden="true">
            {Array.from({ length: 34 }, (_, i) => <span key={i} className="lh-bar h-16 w-[5px] rounded-full bg-lime-300/80" style={{ "--d": `${0.7 + ((i * 37) % 9) / 10}s`, "--delay": `${-((i * 13) % 10) / 10}s` }} />)}
          </div>
        </Tile>
        <Tile title="Studios" text="Short Form, Long Form, 3D and Explainer, each with ready templates." icon={<Clapperboard className="h-4 w-4 text-lime-300" />}>
          <div className="relative h-full">
            {studios.map((s, i) => (
              <img key={s.id} src={s.covers?.find((c) => c.poster)?.poster ?? s.poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-opacity duration-700" style={{ opacity: i === shot ? 1 : 0 }} />
            ))}
            {studios[shot] && <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-0.5 text-[12px] font-bold text-white backdrop-blur">{studios[shot].name}</span>}
          </div>
        </Tile>
      </div>
    </section>
  );
}

/* ─── 9. THE LAST CALL ─────────────────────────────────────────────────── */
export function FinalCta() {
  const [signUp, setSignUp] = useState(false);
  const starter = planEquivalents(PRICING_PLANS.starter.credits);
  return (
    <section className="px-4 md:px-[50px]" data-testid="final-cta">
      <div className="mx-auto max-w-[900px] overflow-hidden rounded-[28px] border border-lime-300/25 bg-[radial-gradient(ellipse_80%_120%_at_50%_0%,rgba(190,242,100,0.16),transparent_70%)] px-6 py-10 text-center md:py-14">
        <h2 className="text-[30px] font-black leading-tight tracking-[-0.03em] text-white md:text-[44px]">Your next video starts with one idea.</h2>
        <p className="mx-auto mt-3 max-w-[560px] text-[15.5px] text-white/80">
          Start free. Plans from <b className="text-white">€18/month</b>: {PRICING_PLANS.starter.credits.toLocaleString("en-US")} credits, that's about <b className="text-lime-300">{starter.town} In This Town videos made on Zyvo, or about {claudeTownVideos(PRICING_PLANS.starter.credits)} with the Claude connection</b> ({CLAUDE_TOWN_SECONDS} s each), or <b className="text-lime-300">{starter.images} quick images</b> every month.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => setSignUp(true)} className="rounded-xl bg-lime-300 px-6 py-3 text-[15px] font-black text-[#11150D] shadow-[0_0_30px_rgba(190,242,100,.35)] hover:bg-lime-200">Start for free</button>
          <Link to="/pricing" className="rounded-xl border border-white/20 px-6 py-3 text-[15px] font-bold text-white hover:border-white/40">See plans</Link>
        </div>
      </div>
      {signUp && <AuthModal mode="signup" title="Make your first video" subtitle="A free Zyvo account is all you need." onClose={() => setSignUp(false)} />}
    </section>
  );
}

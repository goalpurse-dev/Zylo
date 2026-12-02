// (owner 2026-12-03) Home: the Scary Stories section. The finished episodes play (muted, looping), "Up to 5 episodes",
// and the way in (the template page, or Maestro). Shown only to accounts scary-api lets in (owner-only until opened).
import { Link } from "react-router-dom";
import { MAESTRO_PATH, styleById } from "../../data/styles";
import { useScaryAccess } from "../../lib/scaryStories";

const TEMPLATE_PATH = "/create/short-form?template=the-witness";

export default function ScaryHomeSection() {
  const access = useScaryAccess();
  const style = styleById("the-witness");
  if (!access.allowed || !style) return null;
  // the five newest stories first, then The Witness
  const videos = [...style.examples.slice(3), ...style.examples.slice(0, 3)].slice(0, 8);
  return (
    <section className="mt-12 px-4 md:px-[50px]" data-testid="home-scary-stories">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-black tracking-wider text-rose-300">NEW TEMPLATE</p>
          <h2 className="text-[20px] font-bold tracking-tight text-white md:text-[28px]">Scary Stories</h2>
          <p className="mt-1 text-[14px] text-white/70">First-person horror shorts. Pick a story and a twist; every video gets a fresh script. <b className="text-white">Up to 5 episodes</b>, each ending on a cliffhanger.</p>
        </div>
        <div className="flex gap-2">
          <Link to={TEMPLATE_PATH} className="rounded-xl bg-rose-500 px-4 py-2.5 text-[14px] font-black text-white hover:bg-rose-400" data-testid="home-scary-make">Make a scary story</Link>
          <Link to={MAESTRO_PATH} state={{ text: "I want to make a Scary Stories video" }} className="rounded-xl border border-white/15 px-4 py-2.5 text-[14px] font-bold text-white hover:border-white/30">Ask Maestro</Link>
        </div>
      </div>
      <div className="-mx-1 mt-4 flex snap-x gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
        {videos.map((v) => (
          <Link key={v.src} to={TEMPLATE_PATH} className="relative w-[150px] shrink-0 snap-start overflow-hidden rounded-xl border border-white/10 md:w-[180px]">
            <video src={v.src} muted loop autoPlay playsInline preload="metadata" className="aspect-[9/16] w-full bg-black object-cover" />
            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/90 to-transparent px-2 pb-1.5 pt-6 text-[12px] font-black text-white">{v.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

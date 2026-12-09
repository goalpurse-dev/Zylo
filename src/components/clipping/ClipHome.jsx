// CLIPPING STUDIO HOME (owner 2026-12-07, UI round 2), laid out like the best clip dashboards (docs/opus-ui-notes.md):
// one big input on top (link or upload + Start), the template chip + "Try a sample project", a row of templates
// ("recipes"), your projects, ready-made demo projects (free editor) and a short tutorials row. The input is visible
// without scrolling at 1366x768.
// Round 7: when the streamer templates are off for this account (CLIPPING_STREAMER_ACCESS, the launch), the hero shows
// the two story templates as big playing examples instead of the link bar; examples come from the showcase registry.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, CircleHelp, FolderOpen, Palette, Plus, Scissors, Sparkles, Wand2 } from "lucide-react";
import { CLIP_UPLOAD } from "../../data/clipping";
import { linkKind } from "../../data/clippingRequests";
import { checkFile, friendly } from "../../lib/clippingApi";
import { busy, STAGES, useFinds } from "../../lib/clippingFinds";
import { emptyKit, recipeById, setPendingSource, useDemos, useRecipes, useTour, useTourReplay } from "../../lib/clipStudio";
import { showcaseFiles } from "../../../supabase/functions/_shared/clipping/showcase.js";
import { BrandKitModal } from "./BrandKit";
import { NotifyButton, SoonBadge, SoonPopup } from "./ComingSoon";
import { ErrorLine, Glow, MenuOption, PillButton, Popover, ShowcaseVideo, TipCard, usePopover } from "./ui";
import { ExampleVideo, TipAnim } from "./media";

const PROJECT_KINDS = ["find", "render"];
/** where a project opens: a story video in the editor (or its page while it is being made), a search in its folder */
const projectPath = (j) => (j.kind !== "render" ? `?find=${j.id}`
  : j.status === "done" && j.result?.clips?.[0] ? `?find=${j.id}&edit=${j.result.clips[0].id}` : `?new=1&t=${encodeURIComponent(j.params?.template ?? "clipping-reddit")}`);

export default function ClipHome() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const all = useRecipes();
  // (owner 2026-12-09) the streamer templates come back with soon: true for accounts the streamer switch says no to:
  // shown greyed in a "Coming soon" row, a click opens the popup, never the page
  const recipes = useMemo(() => all.filter((x) => !x.soon), [all]);
  const soon = useMemo(() => all.filter((x) => x.soon), [all]);
  const [soonOpen, setSoonOpen] = useState(null);
  const streamers = recipes.some((x) => x.kind !== "story");
  // (r8) the default template: Reddit Story for normal accounts (the streamer ones are hidden for them); the owner keeps
  // the finder first
  const [recipe, setRecipe] = useState(() => (streamers ? recipes[0]?.id : recipes.find((x) => x.id === "clipping-reddit")?.id ?? recipes[0]?.id) ?? "clipping-reddit");
  const [menu, setMenu, toggleMenu] = usePopover();
  const tplBtn = useRef(null);
  const inputRef = useRef(null);
  const [error, setError] = useState(null);
  const [kitOpen, setKitOpen] = useState(false);
  const fileIn = useRef(null);
  const barRef = useRef(null);
  const rowRef = useRef(null);
  const tourLink = useTour("link");
  const tourTemplate = useTour("template", ["link"]);
  const replay = useTourReplay();
  const demos = useDemos();
  // (owner 2026-12-09) Your projects = every Clipping video: searches AND story videos, newest first
  const { jobs } = useFinds(true, PROJECT_KINDS);
  const r = recipeById(recipe, recipes);
  useEffect(() => { document.title = "Clipping Studio | Zyvo"; }, []);

  const go = (id = recipe) => navigate(`?new=1&t=${encodeURIComponent(id)}`);
  const start = () => {
    setError(null);
    const u = url.trim();
    if (!u) { go(); return; }
    const kind = linkKind(u);
    if (!kind) { setError(friendly("BAD_LINK")); return; }
    setPendingSource({ url: u });
    go("find");
  };
  const onFile = (f) => {
    if (!f) return;
    setError(null);
    try { checkFile(f, "video"); } catch (e) { setError(e.message); return; }
    setPendingSource({ file: f });
    go(r.kind === "story" ? "find" : recipe);
  };
  const sample = demos?.[0];

  return (
    <div className="min-h-full bg-[#0E1015] px-3 pb-16 pt-3 sm:px-5" data-testid="clip-home">
      {/* THE HERO: scrolls with the page (nothing on this page covers content) */}
      <section className="mx-auto w-full max-w-[1240px] pt-1">
        <div className="relative isolate overflow-visible rounded-[40px] bg-[#1A1A1A] px-4 pb-5 pt-6 shadow-[0_-2px_12px_rgba(110,110,110,.08),0_0_12px_rgba(62,62,62,.12)] sm:rounded-[48px] sm:px-8 sm:pt-8">
          <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]" style={{ background: "radial-gradient(60% 85% at 50% 15%, #1C1C1C, rgba(28,28,28,.7) 45%, rgba(28,28,28,.25) 80%, transparent)" }}><Glow strength={0.9} /></div>
          <button type="button" onClick={replay} aria-label="Show the tips again" title="Show the tips again" className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full text-white/45 hover:bg-white/[0.08] hover:text-white"><CircleHelp className="h-5 w-5" /></button>

          <h1 className="px-8 text-center text-[22px] font-semibold tracking-[-0.02em] text-white sm:text-[28px]">{streamers ? "Turn long videos into clips people " : "Turn stories into videos people "}<span className="text-[#BEF25E]">actually watch</span></h1>

          {!streamers && (
            <>
              <p className="mx-auto mt-2 max-w-[520px] text-center text-[14px] text-white/55">Paste a story, type an idea or drop a document. We read it out over gameplay with big captions.</p>
              <div ref={rowRef} className="relative mx-auto mt-5 grid max-w-[620px] grid-cols-2 gap-3 sm:gap-5" data-testid="clip-recipes">
                {recipes.map((x) => <StoryPick key={x.id} r={x} onClick={() => go(x.id)} />)}
                {tourTemplate.show && <TipCard anchor={rowRef} title={tourTemplate.title} step={tourTemplate.step} of={tourTemplate.of} onDone={tourTemplate.finish} side="bottom" media={<TipAnim id="template" />}>{tourTemplate.text}</TipCard>}
              </div>
              {soon.length > 0 && (
                <div className="mx-auto mt-6 max-w-[820px]" data-testid="clip-soon-row">
                  <h2 className="px-1 pb-3 text-[14px] font-medium text-white/50">Coming soon</h2>
                  <ScrollRow testid="clip-soon-recipes" className="gap-3 px-1 pb-1">
                    {soon.map((x) => <RecipeCard key={x.id} r={x} onClick={() => setSoonOpen(x)} />)}
                  </ScrollRow>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                <button type="button" onClick={() => sample && navigate(`?demo=${sample.id}`)} disabled={!sample} className="text-[14px] font-medium text-white/70 hover:text-white disabled:opacity-40" data-testid="clip-home-sample">Try a sample project</button>
                <button type="button" onClick={() => setKitOpen(true)} className="inline-flex items-center gap-1.5 text-[14px] font-medium text-white/70 hover:text-white"><Palette className="h-4 w-4" />Brand kit</button>
              </div>
            </>
          )}

          {/* the input bar */}
          {streamers && <>
          <div className="relative mx-auto mt-5 max-w-[760px]">
            {/* (r8) the text wraps and the box grows to 4 lines (then scrolls inside); it never runs under the button */}
            <div ref={barRef} className="flex min-h-16 items-end gap-2 rounded-[20px] bg-white/[0.08] py-1 pl-2 pr-1 transition focus-within:bg-white/[0.11] focus-within:ring-1 focus-within:ring-white/25">
              <button type="button" onClick={() => fileIn.current?.click()} aria-label="Upload a video" title="Upload a video" className="mb-1 grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-white/70 hover:bg-white/[0.08] hover:text-white"><Plus className="h-5 w-5" /></button>
              <GrowInput inputRef={inputRef} value={url} onChange={setUrl} onEnter={start} onFile={onFile} placeholder="Drop a YouTube, Twitch, Kick or Drive link, or upload" />
              <button type="button" onClick={start} className="inline-flex h-14 shrink-0 items-center gap-2 rounded-[18px] bg-white px-5 text-[16px] font-medium text-black shadow-[0_1px_3px_rgba(0,0,0,.1)] transition hover:bg-white/90 hover:shadow-[0_0_28px_rgba(190,242,94,.3)] active:scale-[.98] sm:px-6" data-testid="clip-home-start">
                <span className="hidden sm:inline">Start creating</span><span className="sm:hidden">Start</span>
              </button>
            </div>
            <input ref={fileIn} type="file" accept={CLIP_UPLOAD.exts.map((e) => `.${e}`).join(",")} className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
            {tourLink.show && <TipCard anchor={barRef} title={tourLink.title} step={tourLink.step} of={tourLink.of} onDone={tourLink.finish} side="bottom" media={<TipAnim id="link" />}>{tourLink.text}</TipCard>}

            {/* template chip + sample */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
              <PillButton ref={tplBtn} label="Template" value={r.name} open={menu} onClick={toggleMenu} className="!h-9" data-testid="clip-home-template" />
              <Popover anchor={tplBtn} open={menu} onClose={() => setMenu(false)} width={320} testid="clip-home-template-menu">
                {recipes.map((x) => (
                  <MenuOption key={x.id} active={x.id === recipe} onClick={() => { setRecipe(x.id); setMenu(false); }} className="!py-1.5 !pl-1.5">
                    <span className="flex items-center gap-3"><RecipeArt r={x} size={48} auto /><span className="min-w-0"><span className="block text-[14px] font-medium text-white">{x.name}</span><span className="block text-[12px] text-white/45">{x.line}</span></span></span>
                  </MenuOption>
                ))}
              </Popover>
              <button type="button" onClick={() => sample && navigate(`?demo=${sample.id}`)} disabled={!sample} className="text-[14px] font-medium text-white/70 hover:text-white disabled:opacity-40" data-testid="clip-home-sample">Try a sample project</button>
              <button type="button" onClick={() => setKitOpen(true)} className="inline-flex items-center gap-1.5 text-[14px] font-medium text-white/70 hover:text-white"><Palette className="h-4 w-4" />Brand kit</button>
            </div>
            <ErrorLine>{error}</ErrorLine>
          </div>

          {/* templates */}
          <div className="relative mt-5">
            <h2 className="px-1 pb-3 text-[14px] font-medium text-white/50 sm:px-3">Start with a template</h2>
            {tourTemplate.show && <TipCard anchor={rowRef} title={tourTemplate.title} step={tourTemplate.step} of={tourTemplate.of} onDone={tourTemplate.finish} side="bottom" media={<TipAnim id="template" />}>{tourTemplate.text}</TipCard>}
            <ScrollRow rowRef={rowRef} testid="clip-recipes" className="gap-3 px-1 pb-1 sm:px-3">
              {recipes.map((x) => <RecipeCard key={x.id} r={x} onClick={() => { setRecipe(x.id); go(x.id); }} />)}
            </ScrollRow>
          </div>
          </>}
        </div>
      </section>

      <div className="mx-auto mt-8 w-full max-w-[1240px] space-y-9 px-1 sm:px-4">
        {jobs?.length > 0 ? (
          <Row title="Your projects">
            {jobs.slice(0, 8).map((j) => <ProjectCard key={j.id} job={j} onOpen={() => navigate(projectPath(j))} />)}
          </Row>
        ) : jobs && (
          <EmptyProjects template={streamers ? "clipping-reddit" : recipe} onMake={() => go(streamers ? recipe : "clipping-reddit")} streamers={streamers} />
        )}
        <Row title="Start from a demo project" sub="Free: open a clip in the editor and play with it before you upload anything.">
          {demos === null ? [0, 1, 2].map((i) => <div key={i} className="clip-shimmer h-[180px] w-[300px] shrink-0 rounded-[24px] sm:w-[340px]" />)
            : demos.length ? demos.map((d) => <DemoTile key={d.id} job={d} onOpen={() => navigate(`?demo=${d.id}`)} />)
            : <p className="text-[14px] text-white/45">Demo projects are on their way.</p>}
        </Row>
        <Row title="Learn Clipping Studio">
          {streamers
            ? <LearnCard icon={Wand2} title="Find the best moments" text="Paste a stream link, say what to look for, get ranked clips." onClick={() => go("find")} />
            : <LearnCard icon={Wand2} title="Let us write the story" text="Type a one-line idea: we write the post, then read it over gameplay." onClick={() => go("clipping-reddit")} />}
          <LearnCard icon={Scissors} title="Edit a clip in 2 minutes" text="Cut words in the transcript, switch layouts, restyle captions." onClick={() => sample && navigate(`?demo=${sample.id}&edit=${sample.result?.clips?.[0]?.id ?? "c1"}`)} />
          <LearnCard icon={Palette} title="Set up your brand kit" text="Logo, intro, outro and caption style on every clip." onClick={() => setKitOpen(true)} />
          <LearnCard icon={CircleHelp} title="Show me around again" text={streamers ? "Replay the quick tips: link, template, Create, edit, export." : "Replay the quick tips: template, Create, edit, export."} onClick={replay} />
        </Row>
      </div>
      {soonOpen && <SoonPopup recipe={soonOpen} onClose={() => setSoonOpen(null)} />}
      {kitOpen && <BrandKitModal kit={emptyKit()} onClose={() => setKitOpen(false)} onSaved={() => setKitOpen(false)} />}
    </div>
  );
}

const Row = ({ title, sub, children }) => (
  <section>
    <div className="mb-3 flex items-baseline gap-3"><h2 className="text-[16px] font-medium text-white">{title}</h2>{sub && <p className="hidden text-[13px] text-white/45 sm:block">{sub}</p>}</div>
    <ScrollRow className="gap-4 px-1 pb-2">{children}</ScrollRow>
  </section>
);

/** "Your projects" with nothing in it yet: an example of what they'll make, and "Make your first one" */
function EmptyProjects({ template, onMake, streamers }) {
  return (
    <section data-testid="clip-projects-empty">
      <h2 className="mb-3 text-[16px] font-medium text-white">Your projects</h2>
      <div className="flex items-center gap-4 rounded-[24px] border border-dashed border-white/[0.14] bg-white/[0.03] p-3 pr-5 sm:gap-6 sm:p-4">
        <ExampleVideo template={template} opts={{}} compact className="min-w-0 flex-1 sm:flex-none" />
        <div className="hidden min-w-0 flex-1 sm:block">
          <p className="text-[16px] font-medium text-white">Nothing here yet</p>
          <p className="mt-1 text-[14px] leading-[20px] text-white/50">{streamers ? "Drop a stream link above, or make a story video like this one." : "Make a video like this one: paste a story or type an idea, we do the rest."}</p>
        </div>
        <button type="button" onClick={onMake} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[14px] bg-white px-4 text-[14px] font-medium text-black transition hover:bg-white/90 active:scale-[.98]" data-testid="clip-projects-make">Make your first one<ArrowRight className="h-4 w-4" /></button>
      </div>
    </section>
  );
}

/**
 * (r8) a sideways row of cards: snaps to cards, smooth; a mouse wheel moves it one card at a time while it can still move
 * (then the page scrolls again); small left / right arrows on a computer; swipe on a phone.
 */
function ScrollRow({ children, className = "", rowRef = null, testid }) {
  const own = useRef(null);
  const ref = rowRef ?? own;
  const [edge, setEdge] = useState({ l: false, r: false });
  const update = useCallback(() => { const e = ref.current; if (e) setEdge({ l: e.scrollLeft > 4, r: e.scrollLeft + e.clientWidth < e.scrollWidth - 4 }); }, [ref]);
  const step = useCallback(() => { const e = ref.current, c = e?.firstElementChild; return c ? c.getBoundingClientRect().width + parseFloat(getComputedStyle(e).columnGap || "12") : 280; }, [ref]);
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return undefined;
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(e);
    let lock = 0;
    const wheel = (ev) => {
      if (Math.abs(ev.deltaX) >= Math.abs(ev.deltaY) || ev.ctrlKey) return; // a trackpad's sideways swipe: the browser does it
      if (e.scrollWidth <= e.clientWidth + 2) return;
      const dir = Math.sign(ev.deltaY);
      if ((dir < 0 && e.scrollLeft <= 2) || (dir > 0 && e.scrollLeft + e.clientWidth >= e.scrollWidth - 2)) return; // at the end: the page scrolls
      ev.preventDefault();
      const now = Date.now();
      if (now < lock) return;
      lock = now + 280;
      e.scrollBy({ left: dir * step(), behavior: "smooth" });
    };
    e.addEventListener("wheel", wheel, { passive: false });
    e.addEventListener("scroll", update, { passive: true });
    return () => { ro?.disconnect(); e.removeEventListener("wheel", wheel); e.removeEventListener("scroll", update); };
  }, [ref, update, step]);
  const go = (d) => ref.current?.scrollBy({ left: d * Math.max(step(), ref.current.clientWidth * 0.75), behavior: "smooth" });
  return (
    <div className="group/row relative">
      <div ref={ref} className={`clip-noscroll -mx-1 flex snap-x snap-mandatory scroll-px-1 overflow-x-auto scroll-smooth overscroll-x-contain ${className}`} data-testid={testid}>{children}</div>
      {[["l", -1, "left-0 -translate-x-1/3"], ["r", 1, "right-0 translate-x-1/3"]].map(([k, d, pos]) => (
        <button key={k} type="button" onClick={() => go(d)} aria-label={d < 0 ? "Scroll left" : "Scroll right"} tabIndex={edge[k] ? 0 : -1}
          className={`absolute top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-[#1F1F1F]/95 text-white shadow-[0_4px_16px_rgba(0,0,0,.5)] backdrop-blur transition hover:bg-[#2A2A2A] active:scale-95 [@media(hover:hover)]:grid ${pos} ${edge[k] ? "opacity-100" : "pointer-events-none opacity-0"}`} data-testid={`clip-row-${k}`}>{d < 0 ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</button>
      ))}
    </div>
  );
}

/** (r8) the link box: wraps and grows up to 4 lines, then scrolls inside; Enter starts, Shift+Enter is a new line */
function GrowInput({ inputRef, value, onChange, onEnter, onFile, placeholder }) {
  useLayoutEffect(() => {
    const t = inputRef.current;
    if (!t) return;
    t.style.height = "auto";
    const line = parseFloat(getComputedStyle(t).lineHeight) || 24;
    t.style.height = `${Math.min(t.scrollHeight, line * 4 + 16)}px`;
    t.style.overflowY = t.scrollHeight > line * 4 + 16 ? "auto" : "hidden";
  }, [value, inputRef]);
  return (
    <textarea ref={inputRef} rows={1} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label="Video link"
      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onEnter(); } }}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
      className="clip-scroll mb-1 min-w-0 flex-1 resize-none self-center break-all bg-transparent py-2 text-[16px] leading-6 text-white placeholder:text-white/40 focus:outline-none" data-testid="clip-home-input" />
  );
}

/** a template card: art left, name + one line, "Try it" on hover; a soon one (owner 2026-12-09) is greyed with a
 *  "Coming soon" badge and "Notify me" instead of "Try it" */
function RecipeCard({ r, onClick }) {
  const [hover, setHover] = useState(false);
  if (r.soon) return (
    <div role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => { if (e.key === "Enter") onClick(); }} className="relative flex h-[100px] w-[260px] shrink-0 cursor-pointer snap-start items-center gap-4 rounded-[24px] bg-white/[0.03] p-1 pr-4 text-left" data-testid={`clip-recipe-${r.id}`} data-soon="1">
      <span className="opacity-40 grayscale"><RecipeArt r={r} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium text-white/50">{r.name}</span>
        <span className="mt-0.5 line-clamp-1 block text-[13px] leading-[18px] text-white/35">{r.line}</span>
        <NotifyButton template={r.id} className="mt-1.5" />
      </span>
      <SoonBadge className="absolute right-3 top-2" />
    </div>
  );
  return (
    <button type="button" onClick={onClick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} className="group relative flex h-[100px] w-[260px] shrink-0 snap-start items-center gap-4 rounded-[24px] bg-white/[0.05] p-1 pr-4 text-left shadow-[inset_0_2px_20px_rgba(68,68,68,.3)] transition-colors hover:bg-white/[0.1]" data-testid={`clip-recipe-${r.id}`}>
      <RecipeArt r={r} active={hover} auto />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium text-white">{r.name}</span>
        <span className="mt-0.5 line-clamp-2 block text-[13px] leading-[18px] text-white/50">{r.line}</span>
      </span>
      {r.badge && <span className="absolute right-3 top-2 text-[11px] font-bold text-[#BEF25E]">{r.badge}</span>}
      <span className="absolute bottom-2.5 right-3 hidden items-center gap-0.5 rounded-full bg-white px-2.5 py-1 text-[12px] font-medium text-black group-hover:inline-flex">Try it<ArrowRight className="h-3 w-3" /></span>
    </button>
  );
}
/** the template's little picture (the finder gets a drawn one: a long strip turning into scored clips) */
export function RecipeArt({ r, size = 92, active = false, auto = false }) {
  if (r.preview) return <span style={{ width: size, height: size }} className="shrink-0"><ShowcaseVideo poster={r.art ?? r.thumb} src={r.preview} active={active} auto={auto} className={`h-full w-full ${size < 60 ? "rounded-[12px]" : "rounded-[20px]"}`} /></span>;
  if (r.art) return <img src={r.art} alt="" className="shrink-0 rounded-[20px] object-cover" style={{ width: size, height: size }} />;
  return (
    <span className="relative grid shrink-0 place-items-center overflow-hidden rounded-[20px] bg-[radial-gradient(circle_at_50%_120%,rgba(190,242,94,.35),transparent_60%),#151515]" style={{ width: size, height: size }} aria-hidden>
      <span className="absolute left-2 right-2 top-3 h-2 rounded-full bg-white/15" />
      <span className="absolute left-2 top-3 h-2 w-1/3 rounded-full bg-[#BEF25E]/70" />
      <span className="mt-4 flex items-end gap-1">
        {[86, 74, 92].map((s, i) => (
          <span key={i} className="relative h-[46px] w-[22px] rounded-[6px] bg-gradient-to-b from-white/25 to-white/5 ring-1 ring-white/10">
            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-[4px] bg-black px-0.5 text-[8px] font-bold leading-3 text-[#BEF25E]">{s}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

/** a story template as a big example (the launch hero): the example plays on hover / when on screen, then "Make one" */
function StoryPick({ r, onClick }) {
  const [hover, setHover] = useState(false);
  return (
    <button type="button" onClick={onClick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} className="group flex min-w-0 flex-col overflow-hidden rounded-[24px] bg-white/[0.05] p-1.5 text-left shadow-[inset_0_2px_20px_rgba(68,68,68,.3)] transition-colors hover:bg-white/[0.1]" data-testid={`clip-recipe-${r.id}`}>
      <ShowcaseVideo poster={r.art} src={r.preview} active={hover} auto className="aspect-[9/16] max-h-[340px] w-full rounded-[18px]" />
      <span className="flex min-w-0 flex-1 flex-col px-2 pb-2 pt-3">
        <span className="text-[15px] font-semibold text-white sm:text-[17px]">{r.name}</span>
        <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-[17px] text-white/55 sm:text-[13px]">{r.line}</span>
        <span className="mt-3 inline-flex w-fit items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-black transition group-hover:shadow-[0_0_24px_rgba(190,242,94,.35)]">Make one<ArrowRight className="h-3.5 w-3.5" /></span>
      </span>
    </button>
  );
}

/** a demo project as a 9:16 tile: its showcase example plays on hover / when on screen; opens the free editor */
function DemoTile({ job, onOpen }) {
  const [hover, setHover] = useState(false);
  const f = job.showcase ? showcaseFiles(job.showcase) : null;
  const clip = job.result?.clips?.[0];
  return (
    <button type="button" onClick={onOpen} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} className="group relative block aspect-[9/16] w-[150px] shrink-0 snap-start overflow-hidden rounded-[20px] border border-white/10 bg-[#151515] text-left transition-[border-color] duration-200 hover:border-white sm:w-[190px]" data-testid="clip-demo-card">
      <ShowcaseVideo poster={f?.poster ?? clip?.thumb_url} src={f?.preview} active={hover} className="absolute inset-0 h-full w-full" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
      <span className="absolute left-2.5 top-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white/85 backdrop-blur">Demo · free</span>
      <span className="absolute inset-x-0 bottom-0 p-3">
        <span className="line-clamp-2 block text-[13.5px] font-medium leading-[18px] text-white">{job.result?.title ?? "Demo"}</span>
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] font-medium text-black">Try it<ArrowRight className="h-3 w-3" /></span>
      </span>
    </button>
  );
}

/** a project (or demo) card: thumbnail, title, clip count, "Try it" / status */
function ProjectCard({ job, demo = false, onOpen }) {
  const clips = useMemo(() => [...(job.result?.clips ?? [])].sort((a, b) => b.score - a.score), [job]);
  const story = job.kind === "render";
  const name = job.result?.title || job.params?.source?.title || job.params?.source?.name || (story ? String(job.params?.story?.text ?? "").split(/\r?\n/)[0].slice(0, 90) : "") || "Your video";
  const running = busy(job.status);
  const tplName = story ? recipeById(job.params?.template)?.name ?? "Story video" : null;
  return (
    <button type="button" onClick={onOpen} className="group relative block h-[180px] w-[300px] shrink-0 snap-start overflow-hidden rounded-[24px] border border-white/10 bg-[#151515] text-left transition-[border-color] duration-200 hover:border-white sm:w-[340px]" data-testid={demo ? "clip-demo-card" : "clip-project-card"}>
      {clips[0]?.thumb_url ? (
        <div className="absolute inset-0 flex">
          {clips.slice(0, 3).map((c) => <img key={c.id} src={c.thumb_url} alt="" className="h-full min-w-0 flex-1 object-cover" />)}
        </div>
      ) : story && job.status === "done" && job.video_url ? <video src={job.video_url} muted playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
        : <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_110%,rgba(190,242,94,.18),transparent_60%)]"><FolderOpen className="h-7 w-7 text-white/40" /></div>}
      {story && <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white/85 backdrop-blur" data-testid="clip-project-kind">{tplName}</span>}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
      {demo && <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white/85 backdrop-blur">Demo · free</span>}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="line-clamp-2 text-[15px] font-medium leading-5 text-white">{name}</p>
          <p className="mt-1 text-[13px] text-white/60">
            {running ? <span className="clip-pulse text-[#BEF25E]">{STAGES[job.step] ?? "Working"} · {job.progress ?? 0}%</span>
              : job.status === "failed" ? <span className="text-red-300">Didn't finish (refunded)</span>
              : story ? `${job.params?.options?.length ?? ""} s video · ready`
              : `${clips.length} ${clips.length === 1 ? "clip" : "clips"}${clips[0] ? ` · best ${clips[0].score}` : ""}`}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-black">{demo ? "Try it" : story && job.status === "done" ? "Edit" : "Open"}</span>
      </div>
    </button>
  );
}

function LearnCard({ icon, title, text, onClick }) {
  const Icon = icon;
  return (
    <button type="button" onClick={onClick} className="group relative flex h-[150px] w-[260px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[24px] border border-white/[0.07] bg-[#151515] p-4 text-left transition hover:border-white/30 sm:w-[300px]">
      <span className="pointer-events-none absolute -bottom-16 -right-10 h-40 w-40 rounded-full bg-[#BEF25E]/10 blur-2xl transition group-hover:bg-[#BEF25E]/20" />
      <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-white/[0.07] text-[#BEF25E]"><Icon className="h-5 w-5" /></span>
      <span>
        <span className="flex items-center gap-1 text-[15px] font-medium text-white">{title}<Sparkles className="h-3.5 w-3.5 text-white/0 transition group-hover:text-[#BEF25E]" /></span>
        <span className="mt-1 block text-[13px] leading-[18px] text-white/50">{text}</span>
      </span>
    </button>
  );
}

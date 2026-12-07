// CLIPPING STUDIO HOME (owner 2026-12-07, UI round 2), laid out like the best clip dashboards (docs/opus-ui-notes.md):
// one big input on top (link or upload + Start), the template chip + "Try a sample project", a row of templates
// ("recipes"), your projects, ready-made demo projects (free editor) and a short tutorials row. The input is visible
// without scrolling at 1366x768.
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, CircleHelp, FolderOpen, Palette, Plus, Scissors, Sparkles, Wand2 } from "lucide-react";
import { CLIP_UPLOAD } from "../../data/clipping";
import { linkKind } from "../../data/clippingRequests";
import { checkFile, friendly } from "../../lib/clippingApi";
import { busy, STAGES, useFinds } from "../../lib/clippingFinds";
import { RECIPES, emptyKit, recipeById, setPendingSource, useDemos, useTour, useTourReplay } from "../../lib/clipStudio";
import { BrandKitModal } from "./BrandKit";
import { ErrorLine, Glow, TipCard } from "./ui";

export default function ClipHome() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const [recipe, setRecipe] = useState("find");
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState(null);
  const [kitOpen, setKitOpen] = useState(false);
  const fileIn = useRef(null);
  const barRef = useRef(null);
  const rowRef = useRef(null);
  const tourLink = useTour("link");
  const tourTemplate = useTour("template", ["link"]);
  const replay = useTourReplay();
  const demos = useDemos();
  const { jobs } = useFinds(true);
  const r = recipeById(recipe);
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

          <h1 className="text-center text-[22px] font-semibold tracking-[-0.02em] text-white sm:text-[28px]">Turn long videos into clips people <span className="text-[#BEF25E]">actually watch</span></h1>

          {/* the input bar */}
          <div className="relative mx-auto mt-5 max-w-[760px]">
            <div ref={barRef} className="flex h-16 items-center gap-2 rounded-[20px] bg-white/[0.08] pl-2 pr-1 transition focus-within:bg-white/[0.11] focus-within:ring-1 focus-within:ring-white/25">
              <button type="button" onClick={() => fileIn.current?.click()} aria-label="Upload a video" title="Upload a video" className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-white/70 hover:bg-white/[0.08] hover:text-white"><Plus className="h-5 w-5" /></button>
              <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && start()} placeholder="Drop a YouTube, Twitch, Kick or Drive link, or upload" aria-label="Video link"
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
                className="min-w-0 flex-1 bg-transparent text-[16px] text-white placeholder:text-white/40 focus:outline-none" data-testid="clip-home-input" />
              <button type="button" onClick={start} className="inline-flex h-14 shrink-0 items-center gap-2 rounded-[18px] bg-white px-5 text-[16px] font-medium text-black shadow-[0_1px_3px_rgba(0,0,0,.1)] transition hover:bg-white/90 hover:shadow-[0_0_28px_rgba(190,242,94,.3)] active:scale-[.98] sm:px-6" data-testid="clip-home-start">
                <span className="hidden sm:inline">Start creating</span><span className="sm:hidden">Start</span>
              </button>
            </div>
            <input ref={fileIn} type="file" accept={CLIP_UPLOAD.exts.map((e) => `.${e}`).join(",")} className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
            {tourLink.show && <TipCard anchor={barRef} title={tourLink.title} step={tourLink.step} of={tourLink.of} onDone={tourLink.finish} side="bottom">{tourLink.text}</TipCard>}

            {/* template chip + sample */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
              <div className="relative">
                <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} className="inline-flex h-8 items-center gap-1 rounded-[10px] bg-white/[0.08] pl-3 pr-2 text-[14px] font-medium text-white/55 hover:bg-white/[0.12]" data-testid="clip-home-template">
                  Template <span className="text-white">{r.name}</span><ChevronDown className="h-4 w-4" />
                </button>
                {menu && (
                  <div className="clip-pop absolute left-0 top-10 z-30 w-[280px] rounded-[16px] border border-white/10 bg-[#1F1F1F] p-1.5 shadow-2xl" role="menu">
                    {RECIPES.map((x) => (
                      <button key={x.id} type="button" role="menuitemradio" aria-checked={x.id === recipe} onClick={() => { setRecipe(x.id); setMenu(false); }} className="flex w-full items-center justify-between gap-2 rounded-[10px] px-3 py-2.5 text-left hover:bg-white/[0.06]">
                        <span><span className="block text-[14px] font-medium text-white">{x.name}</span><span className="block text-[12px] text-white/45">{x.line}</span></span>
                        {x.id === recipe && <Check className="h-4 w-4 shrink-0 text-[#BEF25E]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" onClick={() => sample && navigate(`?demo=${sample.id}`)} disabled={!sample} className="text-[14px] font-medium text-white/70 hover:text-white disabled:opacity-40" data-testid="clip-home-sample">Try a sample project</button>
              <button type="button" onClick={() => setKitOpen(true)} className="inline-flex items-center gap-1.5 text-[14px] font-medium text-white/70 hover:text-white"><Palette className="h-4 w-4" />Brand kit</button>
            </div>
            <ErrorLine>{error}</ErrorLine>
          </div>

          {/* templates */}
          <div className="relative mt-5">
            <h2 className="px-1 pb-3 text-[14px] font-medium text-white/50 sm:px-3">Start with a template</h2>
            {tourTemplate.show && <TipCard anchor={rowRef} title={tourTemplate.title} step={tourTemplate.step} of={tourTemplate.of} onDone={tourTemplate.finish} side="bottom">{tourTemplate.text}</TipCard>}
            <div ref={rowRef} className="clip-noscroll -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 sm:px-3" data-testid="clip-recipes">
              {RECIPES.map((x) => <RecipeCard key={x.id} r={x} onClick={() => { setRecipe(x.id); go(x.id); }} />)}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-8 w-full max-w-[1240px] space-y-9 px-1 sm:px-4">
        {jobs?.length > 0 && (
          <Row title="Your projects">
            {jobs.slice(0, 8).map((j) => <ProjectCard key={j.id} job={j} onOpen={() => navigate(`?find=${j.id}`)} />)}
          </Row>
        )}
        <Row title="Start from a demo project" sub="Free: open a clip in the editor and play with it before you upload anything.">
          {demos === null ? [0, 1, 2].map((i) => <div key={i} className="clip-shimmer h-[180px] w-[300px] shrink-0 rounded-[24px] sm:w-[340px]" />)
            : demos.length ? demos.map((d) => <ProjectCard key={d.id} job={d} demo onOpen={() => navigate(`?demo=${d.id}`)} />)
            : <p className="text-[14px] text-white/45">Demo projects are on their way.</p>}
        </Row>
        <Row title="Learn Clipping Studio">
          <LearnCard icon={Wand2} title="Find the best moments" text="Paste a stream link, say what to look for, get ranked clips." onClick={() => go("find")} />
          <LearnCard icon={Scissors} title="Edit a clip in 2 minutes" text="Cut words in the transcript, switch layouts, restyle captions." onClick={() => sample && navigate(`?demo=${sample.id}&edit=${sample.result?.clips?.[0]?.id ?? "c1"}`)} />
          <LearnCard icon={Palette} title="Set up your brand kit" text="Logo, intro, outro and caption style on every clip." onClick={() => setKitOpen(true)} />
          <LearnCard icon={CircleHelp} title="Show me around again" text="Replay the quick tips: link, template, Create, edit, export." onClick={replay} />
        </Row>
      </div>
      {kitOpen && <BrandKitModal kit={emptyKit()} onClose={() => setKitOpen(false)} onSaved={() => setKitOpen(false)} />}
    </div>
  );
}

const Row = ({ title, sub, children }) => (
  <section>
    <div className="mb-3 flex items-baseline gap-3"><h2 className="text-[16px] font-medium text-white">{title}</h2>{sub && <p className="hidden text-[13px] text-white/45 sm:block">{sub}</p>}</div>
    <div className="clip-noscroll -mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2">{children}</div>
  </section>
);

/** a template card: art left, name + one line, "Try it" on hover */
function RecipeCard({ r, onClick }) {
  return (
    <button type="button" onClick={onClick} className="group relative flex h-[100px] w-[260px] shrink-0 snap-start items-center gap-4 rounded-[24px] bg-white/[0.05] p-1 pr-4 text-left shadow-[inset_0_2px_20px_rgba(68,68,68,.3)] transition-colors hover:bg-white/[0.1]" data-testid={`clip-recipe-${r.id}`}>
      <RecipeArt r={r} />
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
export function RecipeArt({ r, size = 92 }) {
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

/** a project (or demo) card: thumbnail, title, clip count, "Try it" / status */
function ProjectCard({ job, demo = false, onOpen }) {
  const clips = useMemo(() => [...(job.result?.clips ?? [])].sort((a, b) => b.score - a.score), [job]);
  const name = job.result?.title || job.params?.source?.title || job.params?.source?.name || "Your video";
  const running = busy(job.status);
  return (
    <button type="button" onClick={onOpen} className="group relative block h-[180px] w-[300px] shrink-0 snap-start overflow-hidden rounded-[24px] border border-white/10 bg-[#151515] text-left transition-[border-color] duration-200 hover:border-white sm:w-[340px]" data-testid={demo ? "clip-demo-card" : "clip-project-card"}>
      {clips[0]?.thumb_url ? (
        <div className="absolute inset-0 flex">
          {clips.slice(0, 3).map((c) => <img key={c.id} src={c.thumb_url} alt="" className="h-full min-w-0 flex-1 object-cover" />)}
        </div>
      ) : <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_110%,rgba(190,242,94,.18),transparent_60%)]"><FolderOpen className="h-7 w-7 text-white/40" /></div>}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
      {demo && <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white/85 backdrop-blur">Demo · free</span>}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="line-clamp-2 text-[15px] font-medium leading-5 text-white">{name}</p>
          <p className="mt-1 text-[13px] text-white/60">
            {running ? <span className="clip-pulse text-[#BEF25E]">{STAGES[job.step] ?? "Working"} · {job.progress ?? 0}%</span>
              : job.status === "failed" ? <span className="text-red-300">Didn't finish (refunded)</span>
              : `${clips.length} ${clips.length === 1 ? "clip" : "clips"}${clips[0] ? ` · best ${clips[0].score}` : ""}`}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-black">{demo ? "Try it" : "Open"}</span>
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

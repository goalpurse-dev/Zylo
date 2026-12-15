import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, ChevronLeft, CircleHelp, Download, Home, LayoutGrid, Loader2, MessageCircle, Pause, Play, Redo2, Scissors, Sparkles, Undo2, Upload, Volume2, VolumeX, X } from "lucide-react";
import { LAYOUTS, cleanSections, cleanSpec, cutWords, outLength, priceBucket, maxExportSeconds } from "../../../data/clippingRequests";
import { GAMEPLAY } from "../../../data/clipping";
import { clipCall, friendly, LOCAL } from "../../../lib/clippingApi";
import { useFind, waitJob, STAGES } from "../../../lib/clippingFinds";
import { applyKit, kitForFind, kitMedia, useBrandKits, useTour, useTourReplay } from "../../../lib/clipStudio";
import { ClipStyles, ErrorLine, Glow, Panel, Popover, Primary, ScoreNum, TipCard, fmt, usePopover } from "../ui";
import { TipAnim } from "../media";
import { KEEP_LINE } from "../../../lib/storageKeep";
import Preview from "./Preview";
import Transcript from "./Transcript";
import Timeline from "./Timeline";
import Tools, { TOOLS } from "./Tools";

const HISTORY = 60;
const trimOf = (keep, duration) => ({ s: keep[0]?.s ?? 0, e: keep.at(-1)?.e ?? duration });
const RAIL_TOOLS = TOOLS.filter((t) => t.id !== "layout");

/**
 * THE CLIP EDITOR (UI round 2, 2026-12-07; layout from docs/opus-ui-notes.md): one screen, no scrolling. A slim app rail
 * left, the top bar (back, title, 9:16 · Layout ▾ · Track, undo/redo, Export), the transcript left, the 9:16 preview in
 * the middle, a pop-out tool card + icon rail right, and the timeline always at the bottom.
 * Everything edits ONE spec (supabase/functions/_shared/clipping/spec.js); the worker renders that same spec.
 * /create/clipping?find=<id>&edit=<clipId>   ·   demo (free, no export): ?demo=<id>&edit=<clipId> with demoJob
 */
export default function ClipEditor({ findId, clipId, demoJob = null }) {
  if (demoJob) return <Loaded findId={findId} clipId={clipId} job={demoJob} demo />;
  return <Live findId={findId} clipId={clipId} />;
}
function Live({ findId, clipId }) {
  const { job, error } = useFind(findId);
  return <Loaded findId={findId} clipId={clipId} job={job} error={error} />;
}
function Loaded({ findId, clipId, job, error, demo = false }) {
  const clip = useMemo(() => job?.result?.clips?.find((c) => c.id === clipId) ?? null, [job, clipId]);
  if (error || !clip) {
    return (
      <Frame back={demo ? `?demo=${findId}` : `?find=${findId}`}>
        <div className="grid flex-1 place-items-center">{error ? <ErrorLine>{error}</ErrorLine> : <Loader2 className="h-7 w-7 animate-spin text-[#BEF25E]" />}</div>
      </Frame>
    );
  }
  // (owner 2026-12-16) the editor's copy of a clip is temporary (3 days): after that, a clear message, never a broken editor
  if (!demo && (clip.editing_expired || clip.expired)) {
    const newClip = `?new=1&t=${job?.params?.template ?? job?.template ?? "find"}`;
    return (
      <Frame back={`?find=${findId}`}>
        <div className="grid flex-1 place-items-center px-6 text-center" data-testid="clip-editing-expired">
          <div className="max-w-[420px]">
            <p className="text-[22px] font-semibold text-white">{clip.expired ? "Expired" : "Editing expired – make a new clip"}</p>
            <p className="mt-2 text-[14px] text-white/65">{clip.expired ? "This clip's files are gone." : "Clips can be edited for 3 days after they're made."} {KEEP_LINE}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {!clip.expired && clip.video_url && <a href={clip.video_url} download className="inline-flex h-10 items-center gap-2 rounded-[12px] bg-white/[0.1] px-4 text-[14px] font-medium text-white hover:bg-white/[0.16]"><Download className="h-4 w-4" />Download</a>}
              <Link to={newClip} className="inline-flex h-10 items-center gap-2 rounded-[12px] bg-white px-4 text-[14px] font-medium text-black hover:bg-white/90"><Scissors className="h-4 w-4" />Make a new clip</Link>
            </div>
          </div>
        </div>
      </Frame>
    );
  }
  return <Editor key={clip.id} findId={findId} clip={clip} demo={demo} template={job?.template ?? job?.params?.template ?? null} back={job?.kind === "render" ? `?new=1&t=${job.params?.template ?? "clipping-reddit"}` : null} />;
}

/** the full-screen frame: covers the site's banner and sidebar; a slim icon rail keeps the main places one click away */
function Frame({ back, children, top = null }) {
  useEffect(() => { const b = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = b; }; }, []);
  // a portal: the page wrapper is its own stacking layer, so a plain fixed box would sit under the site sidebar
  return createPortal(
    <div className="fixed inset-0 z-[300] flex bg-[#0E1015] text-white" data-testid="clip-editor">
      <ClipStyles />
      <nav className="hidden w-[60px] shrink-0 flex-col items-center gap-1 border-r border-white/[0.06] py-3 sm:flex" aria-label="Zyvo">
        <Link to="/" className="mb-2 grid h-10 w-10 place-items-center rounded-[12px] bg-[#BEF25E] text-[15px] font-black text-black" aria-label="Zyvo home">Z</Link>
        {[{ to: "/", icon: Home, label: "Home" }, { to: "/create", icon: LayoutGrid, label: "Create" }, { to: "/create/clipping", icon: Scissors, label: "Clipping Studio" }, { to: "/maestro", icon: MessageCircle, label: "Maestro" }, { to: "/ai-studio", icon: Sparkles, label: "AI Studio" }].map((n) => (
          <Link key={n.to} to={n.to} title={n.label} aria-label={n.label} className={`grid h-10 w-10 place-items-center rounded-[12px] transition ${n.to === "/create/clipping" ? "bg-white/[0.1] text-white" : "text-white/50 hover:bg-white/[0.06] hover:text-white"}`}><n.icon className="h-[18px] w-[18px]" /></Link>
        ))}
      </nav>
      <div className="relative flex min-w-0 flex-1 flex-col">
        <Glow strength={0.7} at="bottom" />
        <header className="relative z-20 flex h-14 shrink-0 items-center gap-2 px-3 lg:px-4">
          <Link to={back} aria-label="Back to the clips" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/75 hover:bg-white/[0.08] hover:text-white"><ChevronLeft className="h-5 w-5" /></Link>
          {top}
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Editor({ findId, clip, demo, template, back: backTo = null }) {
  const navigate = useNavigate();
  const { kit } = useBrandKits();
  const brand = demo ? null : kit(kitForFind(findId));
  const start = useMemo(() => applyKit(cleanSpec(clip.spec, { source: clip.spec?.source, watermark: clip.spec?.watermark === true }), brand), [clip]); // eslint-disable-line react-hooks/exhaustive-deps
  const [spec, setSpecRaw] = useState(start);
  const [trim, setTrimRaw] = useState(() => trimOf(start.keep, start.source.duration));
  const hist = useRef({ past: [], future: [] });
  const [, bump] = useState(0);
  const [now, setNow] = useState(0);
  const [tool, setTool] = useState(() => (typeof window !== "undefined" && window.innerWidth >= 1280 ? "captions" : null));
  const [layoutOpen, setLayoutOpen, toggleLayout] = usePopover();
  const layoutBtn = useRef(null);
  const [picked, setPicked] = useState(null); // a section the person chose (else: the one under the playhead)
  const [media, setMedia] = useState(() => kitMedia(brand));
  const [prices, setPrices] = useState(null);
  const [exp, setExp] = useState(null); // { status, progress, step, url, error }
  const [play, setPlay] = useState({ on: false, muted: false });
  const preview = useRef(null);
  const exportRef = useRef(null);
  const replay = useTourReplay();
  const tourEdit = useTour("edit");
  const tourExport = useTour("export");
  const src = spec.source;
  const len = outLength(spec.keep);
  const sections = useMemo(() => cleanSections(spec.sections, len).map((s, i, all) => ({ ...s, i, end: all[i + 1]?.at ?? len })), [spec.sections, len]);
  const under = sections.findLast((s) => now >= s.at - 1e-6)?.i ?? 0;
  const selected = picked != null && picked < sections.length ? picked : under;
  const section = sections[selected];

  useEffect(() => { if (!demo) clipCall("price").then(setPrices).catch(() => {}); }, [demo]);
  // (round 7 fix) is this clip's next export free? (the first export of each clip is)
  const [quote, setQuote] = useState(null);
  const loadQuote = useCallback(() => { if (!demo) clipCall("export_quote", { findId, clipId: clip.id }).then(setQuote).catch(() => setQuote(null)); }, [demo, findId, clip.id]);
  useEffect(() => { loadQuote(); }, [loadQuote]);
  useEffect(() => { document.title = `Edit · ${clip.title || "Clip"} | Zyvo`; }, [clip.title]);
  // arriving here finishes the "open a clip" tip
  useEffect(() => { if (tourEdit.show) tourEdit.finish(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // every change goes through here (undo keeps the spec + trim together)
  const commit = useCallback((nextSpec, nextTrim) => {
    hist.current.past.push({ spec, trim });
    if (hist.current.past.length > HISTORY) hist.current.past.shift();
    hist.current.future = [];
    setSpecRaw(nextSpec);
    if (nextTrim) setTrimRaw(nextTrim);
    bump((n) => n + 1);
  }, [spec, trim]);
  const set = useCallback((patch) => commit({ ...spec, ...patch }), [commit, spec]);
  const withKeep = (words, tr) => ({ ...spec, words, keep: cutWords([tr], words) });
  const undo = useCallback(() => {
    const h = hist.current, p = h.past.pop();
    if (!p) return;
    h.future.push({ spec, trim }); setSpecRaw(p.spec); setTrimRaw(p.trim); bump((n) => n + 1);
  }, [spec, trim]);
  const redo = useCallback(() => {
    const h = hist.current, f = h.future.pop();
    if (!f) return;
    h.past.push({ spec, trim }); setSpecRaw(f.spec); setTrimRaw(f.trim); bump((n) => n + 1);
  }, [spec, trim]);

  useEffect(() => {
    const key = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); (e.shiftKey ? redo : undo)(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (e.key === " ") { e.preventDefault(); preview.current?.toggle(); }
      else if (e.key === "Escape") { setLayoutOpen(false); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, redo, setLayoutOpen]);

  const seek = (t) => preview.current?.seek(t);
  const onTrim = (tr) => { const t2 = { s: +tr.s.toFixed(2), e: +tr.e.toFixed(2) }; commit(withKeep(spec.words, t2), t2); };
  const onDelete = ([a, b]) => commit(withKeep(spec.words.map((w, i) => (i >= a && i <= b ? { ...w, del: true } : w)), trim));
  const onRestore = ([a, b]) => commit(withKeep(spec.words.map((w, i) => (i >= a && i <= b ? (({ del, ...x }) => x)(w) : w)), trim)); // eslint-disable-line no-unused-vars
  const onKeywords = (list) => set({ captions: { ...spec.captions, keywords: list.slice(0, 40) } });
  const setSectionLayout = (id) => set({ sections: sections.map((s) => ({ at: s.at, layout: s.i === selected ? id : s.layout })) });
  const onSplit = () => {
    if (sections.some((s) => Math.abs(s.at - now) < 0.5) || now < 0.5 || now > len - 0.5) return;
    const next = [...sections.map(({ at, layout }) => ({ at, layout })), { at: +now.toFixed(2), layout: section?.layout ?? "fill" }].sort((a, b) => a.at - b.at);
    commit({ ...spec, sections: next });
    setPicked(next.findIndex((s) => Math.abs(s.at - now) < 0.01));
  };
  const onRemove = (i) => { if (i <= 0) return; commit({ ...spec, sections: sections.filter((s) => s.i !== i).map(({ at, layout }) => ({ at, layout })) }); setPicked(null); };
  const addMedia = (path, url) => setMedia((m) => ({ ...m, [path]: url }));

  const outSeconds = len + (spec.hook.on ? spec.hook.seconds : 0);
  const tooLong = outSeconds > maxExportSeconds(clip.story === true);
  // (owner 2026-12-09) a story video's export costs the price of the video's length (the server says it in the quote)
  const fullCost = quote?.price ?? prices?.prices?.[priceBucket(outSeconds, clip.story === true)];
  // nothing changed (no edits, no brand kit) and the finished video exists: downloading it is free (it was paid for when made)
  const edited = hist.current.past.length > 0 || Boolean(brand);
  const plainDownload = !edited && Boolean(clip.video_url);
  const cost = plainDownload || quote?.nextFree ? 0 : fullCost;
  const short = !LOCAL && prices?.balance != null && cost != null && prices.balance < cost;
  const doExport = async () => {
    tourExport.finish();
    setExp({ status: "running", progress: 2, step: "queued" });
    try {
      const r = await clipCall("export", { findId, clipId: clip.id, spec });
      const done = await waitJob(r.job.id, (j) => setExp((e) => ({ ...e, progress: j.progress ?? e.progress, step: j.step ?? e.step })));
      setExp({ status: "done", progress: 100, url: done.video_url, charged: r.charged });
      loadQuote();
      // (owner 2026-12-11) Continue: the edited video goes straight on to "Ready to post"
      navigate(`?find=${findId}&post=${clip.id}&x=${r.job.id}`);
    } catch (e) {
      setExp({ status: "failed", error: friendly(e.code ?? e.message, e.message) });
    }
  };
  const gameplayThumb = spec.gameplay?.id ? GAMEPLAY.find((g) => g.id === spec.gameplay.id)?.thumb : GAMEPLAY[0]?.thumb;
  const h = hist.current;
  const toolProps = { spec, set, section, setSectionLayout, now, len, src, sourceFrame: clip.source_url ? `${clip.source_url}#t=${Math.max(0.1, trim.s + 1)}` : null, media, addMedia, clipTitle: clip.title };
  const layoutLabel = LAYOUTS.find((l) => l.id === section?.layout)?.label ?? "Fill";

  const top = (
    <>
      <div className="flex min-w-0 items-center gap-2">
        <ScoreNum score={clip.score} className="!text-[18px]" />
        <p className="truncate text-[15px] font-medium text-white">{clip.title}</p>
        {demo && <span className="shrink-0 rounded-full bg-[#BEF25E]/15 px-2 py-0.5 text-[12px] font-medium text-[#BEF25E]">Demo · free</span>}
        {brand && <span className="hidden shrink-0 rounded-full bg-white/[0.08] px-2 py-0.5 text-[12px] text-white/70 xl:inline">Brand kit: {brand.name}</span>}
      </div>
      {/* centre: format · layout · tracking */}
      <div className="mx-auto hidden items-center gap-1 rounded-[12px] bg-white/[0.06] p-1 text-[13px] md:flex" data-testid="clip-editor-topbar">
        <span className="px-2.5 py-1 font-medium text-white/85">9:16</span>
        <span className="h-4 w-px bg-white/15" />
        <div className="relative">
          <button ref={layoutBtn} type="button" onClick={toggleLayout} aria-expanded={layoutOpen} className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1 transition ${layoutOpen ? "bg-white/[0.12] text-white" : "text-white/70 hover:bg-white/[0.08] hover:text-white"}`} data-testid="clip-editor-layout">
            Layout: <span className="font-medium text-white">{layoutLabel}</span><ChevronDown className="h-3.5 w-3.5" />
          </button>
          <Popover anchor={layoutBtn} open={layoutOpen} onClose={() => setLayoutOpen(false)} width={360} className="!rounded-[20px] !p-4" testid="clip-editor-layout-menu">
            <Tools tool="layout" {...toolProps} />
          </Popover>
        </div>
        <span className="h-4 w-px bg-white/15" />
        <button type="button" onClick={() => set({ track: !spec.track })} aria-pressed={spec.track} className="rounded-[9px] px-2.5 py-1 text-white/70 hover:bg-white/[0.08] hover:text-white" title="Keep the person centred in Fill">
          Track: <span className={`font-medium ${spec.track ? "text-[#BEF25E]" : "text-white"}`}>{spec.track ? "ON" : "OFF"}</span>
        </button>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1.5 md:ml-0">
        <button type="button" onClick={replay} aria-label="Show the tips again" title="Show the tips again" className="grid h-9 w-9 place-items-center rounded-full text-white/45 hover:bg-white/[0.08] hover:text-white"><CircleHelp className="h-[18px] w-[18px]" /></button>
        <button type="button" onClick={undo} disabled={!h.past.length} aria-label="Undo" className="grid h-9 w-9 place-items-center rounded-full text-white/80 hover:bg-white/[0.08] disabled:opacity-30"><Undo2 className="h-4 w-4" /></button>
        <button type="button" onClick={redo} disabled={!h.future.length} aria-label="Redo" className="grid h-9 w-9 place-items-center rounded-full text-white/80 hover:bg-white/[0.08] disabled:opacity-30"><Redo2 className="h-4 w-4" /></button>
        <div ref={exportRef} className="relative ml-1 rounded-[12px]">
          {demo ? (
            <Primary onClick={() => navigate(`?new=1&t=${template ?? "find"}`)} icon={Upload} className="!h-10 !rounded-[12px] !px-4 !text-[14px]" data-testid="clip-editor-export">{template ? "Make your own" : "Use your own video"}</Primary>
          ) : (
            // (owner 2026-12-11) "Continue" -> the "Ready to post" page. Nothing changed: straight there (the finished video,
            // free). Edited: the export first, at the usual price (first export after editing free, then by length).
            plainDownload ? (
              <Primary onClick={() => navigate(`?find=${findId}&post=${clip.id}`)} icon={ArrowRight} className="!h-10 !rounded-[12px] !px-4 !text-[14px]" data-testid="clip-editor-export" data-free="true" title="Your finished video: add the texts and download it. Free.">
                Continue
              </Primary>
            ) : (
            <Primary onClick={doExport} disabled={tooLong || short || exp?.status === "running"} busy={exp?.status === "running"} icon={ArrowRight} className="!h-10 !rounded-[12px] !px-4 !text-[14px]" data-testid="clip-editor-export" data-free={cost === 0 ? "true" : "false"} title={cost === 0 ? "Your first export after editing is free" : undefined}>
              Continue{cost === 0 ? " · Free" : cost != null ? ` · ${cost} credits` : ""}
            </Primary>
            )
          )}
          {tourExport.show && !tourEdit.show && <TipCard anchor={exportRef} side="bottom" title={demo ? (template ? "Like it? Make your own" : "Like it? Try your own video") : tourExport.title} step={tourExport.step} of={tourExport.of} onDone={tourExport.finish} media={<TipAnim id="export" />}>{demo ? (template ? "Demo clips are free to edit. Make your own story like this and export it in 1080p." : "Demo clips are free to edit. Upload your own video to export clips like this in 1080p.") : tourExport.text}</TipCard>}
        </div>
      </div>
    </>
  );

  return (
    <Frame back={backTo ?? (demo ? `?demo=${findId}` : `?find=${findId}`)} top={top}>
      {(tooLong || short) && <div className="relative z-10 px-4"><ErrorLine>{tooLong ? `This clip is ${Math.round(outSeconds)} s. Trim it to ${clip.story ? "5 min" : "90 s"} or less to export.` : <>This export costs {cost} credits and you have {prices.balance}. <a href="/billing" className="underline">Get credits</a></>}</ErrorLine></div>}
      {/* MIDDLE ROW: transcript · preview · tool card + rail */}
      <div className="relative z-10 flex min-h-0 flex-1 gap-3 px-3 pb-3 lg:px-4">
        <Panel className="hidden w-[clamp(250px,24vw,380px)] shrink-0 flex-col !rounded-[24px] p-4 md:flex">
          <Transcript words={spec.words} trim={trim} keep={spec.keep} keywords={spec.captions.keywords} now={now} onSeek={seek} onDelete={onDelete} onRestore={onRestore} onKeywords={onKeywords} />
        </Panel>
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-2 py-1">
          <div className="min-h-0 w-full flex-1">
            <Preview ref={preview} bare spec={spec} src={src} sourceUrl={clip.source_url} trackPoints={clip.trackPoints} gameplayThumb={gameplayThumb} onTime={setNow} media={media} onPlaying={(on, muted) => setPlay((p) => ({ on, muted: muted ?? p.muted }))} />
          </div>
          <p className="shrink-0 text-[12px] text-white/40">{fmt(len)} · 1080×1920{spec.watermark ? " · free clips keep the small watermark" : ""}</p>
        </div>
        {tool && (
          <Panel className="clip-rise hidden w-[320px] shrink-0 flex-col !rounded-[24px] p-0 lg:flex" data-testid="clip-editor-toolcard">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] pl-4 pr-2">
              <p className="text-[15px] font-medium text-white">{TOOLS.find((t) => t.id === tool)?.label}</p>
              <button type="button" onClick={() => setTool(null)} aria-label="Close the tool" className="grid h-8 w-8 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <div className="clip-scroll min-h-0 flex-1 overflow-y-auto p-4"><Tools tool={tool} {...toolProps} /></div>
          </Panel>
        )}
        <nav className="flex w-[68px] shrink-0 flex-col items-center gap-1 rounded-[24px] bg-[#252525] py-2" aria-label="Editing tools" data-testid="clip-editor-rail">
          {RAIL_TOOLS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTool((x) => (x === t.id ? null : t.id))} aria-pressed={tool === t.id}
              className={`flex w-[56px] flex-col items-center gap-1 rounded-[14px] py-2 text-[11px] font-medium transition ${tool === t.id ? "bg-white/[0.1] text-white" : "text-white/55 hover:bg-white/[0.06] hover:text-white"}`}>
              <t.icon className={`h-[18px] w-[18px] ${tool === t.id ? "text-[#BEF25E]" : ""}`} />{t.label}
            </button>
          ))}
        </nav>
      </div>
      {/* BOTTOM: controls + timeline, always on screen */}
      <div className="relative z-10 shrink-0 px-3 pb-3 lg:px-4">
        <Panel className="!rounded-[24px] px-4 pb-3 pt-2">
          <div className="mb-1 flex items-center justify-center gap-3">
            <button type="button" onClick={() => preview.current?.setMuted(!play.muted)} aria-label={play.muted ? "Sound on" : "Mute"} className="grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">{play.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
            <button type="button" onClick={() => preview.current?.toggle()} aria-label={play.on ? "Pause" : "Play"} className="grid h-9 w-9 place-items-center rounded-full bg-white text-black hover:bg-white/90" data-testid="clip-editor-play">{play.on ? <Pause className="h-4 w-4 fill-black" /> : <Play className="ml-0.5 h-4 w-4 fill-black" />}</button>
            <span className="w-[92px] text-[13px] tabular-nums text-white/60"><span className="text-white">{fmt(now)}</span> / {fmt(len)}</span>
          </div>
          <Timeline compact duration={src.duration} sourceUrl={clip.source_url} trim={trim} keep={spec.keep} sections={spec.sections} selected={selected} now={now} onTrim={onTrim} onSeek={seek} onSelect={setPicked} onSplit={onSplit} onRemove={onRemove} />
        </Panel>
      </div>
      {exp && exp.status !== "idle" && <ExportSheet exp={exp} onClose={() => setExp(null)} local={LOCAL} />}
    </Frame>
  );
}

function ExportSheet({ exp, onClose, local }) {
  return (
    <div className="fixed inset-0 z-[310] grid place-items-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Export">
      <div className="clip-pop w-full max-w-[400px] rounded-[24px] border border-[#27272A] bg-[#262626] p-6 text-center">
        {exp.status === "running" && (
          <>
            <div className="relative mx-auto h-20 w-20">
              <svg viewBox="0 0 40 40" className="h-20 w-20 -rotate-90"><circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="3" /><circle cx="20" cy="20" r="17" fill="none" stroke="#BEF25E" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(exp.progress / 100) * 106.8} 106.8`} style={{ transition: "stroke-dasharray .6s" }} /></svg>
              <span className="absolute inset-0 grid place-items-center text-[18px] font-semibold tabular-nums">{exp.progress}%</span>
            </div>
            <p className="mt-4 text-[17px] font-medium">Making your clip</p>
            <p className="mt-1 text-[13px] text-white/50">{STAGES[exp.step] ?? "Rendering in 1080p"}</p>
            <button type="button" onClick={onClose} className="mt-5 text-[13px] text-white/50 hover:text-white">Keep editing (it keeps going)</button>
          </>
        )}
        {exp.status === "done" && (
          <>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#BEF25E] text-black"><Check className="h-7 w-7" /></div>
            <p className="mt-4 text-[17px] font-medium">Your clip is ready</p>
            {exp.url && <video src={exp.url} controls playsInline className="mx-auto mt-4 max-h-[46vh] rounded-[16px]" />}
            <div className="mt-4 flex justify-center gap-2">
              {exp.url && <a href={exp.url} download className="inline-flex h-11 items-center gap-2 rounded-[14px] bg-white px-5 text-[14px] font-medium text-black"><Download className="h-4 w-4" />Download</a>}
              <button type="button" onClick={onClose} className="h-11 rounded-[14px] bg-white/[0.08] px-5 text-[14px] font-medium">Close</button>
            </div>
            {exp.charged > 0 ? <p className="mt-3 text-[12px] text-white/40">{exp.charged} credits used.</p>
              : exp.charged === 0 ? <p className="mt-3 text-[12px] text-white/40">Free: your first export after editing. The next one costs the normal price.</p>
              : local && <p className="mt-3 text-[12px] text-white/40">Local test: nothing was charged.</p>}
          </>
        )}
        {exp.status === "failed" && (
          <>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-500/15 text-red-300"><X className="h-7 w-7" /></div>
            <p className="mt-4 text-[17px] font-medium">That export didn't finish</p>
            <p className="mt-1 text-[13px] text-white/55">{exp.error} Any credits it took are back in your balance.</p>
            <button type="button" onClick={onClose} className="mt-5 h-11 rounded-[14px] bg-white px-5 text-[14px] font-medium text-black">OK</button>
          </>
        )}
      </div>
    </div>
  );
}

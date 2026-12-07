import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronLeft, Download, Loader2, Redo2, Undo2, X } from "lucide-react";
import { cleanSections, cleanSpec, cutWords, outLength, priceBucket, MAX_EXPORT_SECONDS } from "../../../data/clippingRequests";
import { GAMEPLAY } from "../../../data/clipping";
import { clipCall, friendly, LOCAL } from "../../../lib/clippingApi";
import { useFind, waitJob, STAGES } from "../../../lib/clippingFinds";
import { Aurora, ErrorLine, Panel, Primary, ScoreRing, fmt } from "../ui";
import Preview from "./Preview";
import Transcript from "./Transcript";
import Timeline from "./Timeline";
import Tools, { TOOLS } from "./Tools";

const HISTORY = 60;
const trimOf = (keep, duration) => ({ s: keep[0]?.s ?? 0, e: keep.at(-1)?.e ?? duration });

/**
 * THE CLIP EDITOR (Opus-style): transcript left, the 9:16 preview in the middle, tools right, the timeline below.
 * Everything edits ONE spec (supabase/functions/_shared/clipping/spec.js); the worker renders that same spec, so the
 * export matches the preview. Opened from any clip in a folder: /create/clipping?find=<id>&edit=<clipId>.
 */
export default function ClipEditor({ findId, clipId }) {
  const { job, error: loadError } = useFind(findId);
  const clip = useMemo(() => job?.result?.clips?.find((c) => c.id === clipId) ?? null, [job, clipId]);
  if (loadError) return <Shell findId={findId}><ErrorLine>{loadError}</ErrorLine></Shell>;
  if (!clip) return <Shell findId={findId}><div className="grid h-[60vh] place-items-center"><Loader2 className="h-7 w-7 animate-spin text-[#BEF25E]" /></div></Shell>;
  return <Editor key={clip.id} findId={findId} clip={clip} />;
}

function Shell({ findId, children, right = null, title = null }) {
  return (
    <div className="relative min-h-screen bg-black text-white" data-testid="clip-editor">
      <Aurora className="opacity-40" />
      <header className="relative z-10 flex items-center gap-3 px-4 pt-4 lg:px-6">
        <Link to={`?find=${findId}`} className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-3 py-1.5 text-[13px] font-semibold text-white/70 hover:bg-white/15 hover:text-white"><ChevronLeft className="h-4 w-4" />Clips</Link>
        {title}
        <div className="ml-auto flex items-center gap-2">{right}</div>
      </header>
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function Editor({ findId, clip }) {
  const start = useMemo(() => cleanSpec(clip.spec, { source: clip.spec?.source, watermark: clip.spec?.watermark === true }), [clip]);
  const [spec, setSpecRaw] = useState(start);
  const [trim, setTrimRaw] = useState(() => trimOf(start.keep, start.source.duration));
  const hist = useRef({ past: [], future: [] });
  const [, bump] = useState(0);
  const [now, setNow] = useState(0);
  const [tool, setTool] = useState("layout");
  const [picked, setPicked] = useState(null); // a section the person chose (else: the one under the playhead)
  const [media, setMedia] = useState({});
  const [prices, setPrices] = useState(null);
  const [exp, setExp] = useState(null); // { status, progress, step, url, error }
  const preview = useRef(null);
  const src = spec.source;
  const len = outLength(spec.keep);
  const sections = useMemo(() => cleanSections(spec.sections, len).map((s, i, all) => ({ ...s, i, end: all[i + 1]?.at ?? len })), [spec.sections, len]);
  const under = sections.findLast((s) => now >= s.at - 1e-6)?.i ?? 0;
  const selected = picked != null && picked < sections.length ? picked : under;
  const section = sections[selected];

  useEffect(() => { clipCall("price").then(setPrices).catch(() => {}); }, []);
  useEffect(() => { document.title = `Edit · ${clip.title || "Clip"} | Zyvo`; }, [clip.title]);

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
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, redo]);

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
  const tooLong = outSeconds > MAX_EXPORT_SECONDS;
  const cost = prices?.prices?.[priceBucket(outSeconds)];
  const short = !LOCAL && prices?.balance != null && cost != null && prices.balance < cost;
  const doExport = async () => {
    setExp({ status: "running", progress: 2, step: "queued" });
    try {
      const r = await clipCall("export", { findId, clipId: clip.id, spec });
      const done = await waitJob(r.job.id, (j) => setExp((e) => ({ ...e, progress: j.progress ?? e.progress, step: j.step ?? e.step })));
      setExp({ status: "done", progress: 100, url: done.video_url, charged: r.charged });
    } catch (e) {
      setExp({ status: "failed", error: friendly(e.code ?? e.message, e.message) });
    }
  };
  const gameplayThumb = spec.gameplay?.id ? GAMEPLAY.find((g) => g.id === spec.gameplay.id)?.thumb : GAMEPLAY[0]?.thumb;
  const h = hist.current;

  return (
    <Shell findId={findId}
      title={<div className="hidden min-w-0 items-center gap-2.5 sm:flex"><ScoreRing score={clip.score} size={34} /><p className="truncate text-[15px] font-bold">{clip.title}</p></div>}
      right={<>
        <button type="button" onClick={undo} disabled={!h.past.length} aria-label="Undo" className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.06] text-white/80 hover:bg-white/15 disabled:opacity-30"><Undo2 className="h-4 w-4" /></button>
        <button type="button" onClick={redo} disabled={!h.future.length} aria-label="Redo" className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.06] text-white/80 hover:bg-white/15 disabled:opacity-30"><Redo2 className="h-4 w-4" /></button>
        <Primary onClick={doExport} disabled={tooLong || short || exp?.status === "running"} busy={exp?.status === "running"} className="!px-5 !py-2.5 !text-[14px]">
          Export{cost != null ? ` · ${cost} credits` : ""}
        </Primary>
      </>}>
      {(tooLong || short) && <div className="mx-auto max-w-[1500px] px-4 lg:px-6"><ErrorLine>{tooLong ? `This clip is ${Math.round(outSeconds)} s. Trim it to 90 s or less to export.` : <>This export costs {cost} credits and you have {prices.balance}. <a href="/billing" className="underline">Get credits</a></>}</ErrorLine></div>}
      <div className="mx-auto grid max-w-[1500px] gap-4 px-4 pb-10 pt-4 lg:grid-cols-[minmax(240px,1fr)_minmax(300px,420px)_minmax(300px,1fr)] lg:px-6">
        {/* LEFT: transcript */}
        <Panel className="order-2 flex max-h-[420px] min-h-0 flex-col p-4 lg:order-1 lg:max-h-[calc(100vh-290px)]">
          <Transcript words={spec.words} trim={trim} keep={spec.keep} keywords={spec.captions.keywords} now={now} onSeek={seek} onDelete={onDelete} onRestore={onRestore} onKeywords={onKeywords} />
        </Panel>
        {/* MIDDLE: preview */}
        <div className="order-1 mx-auto w-full lg:order-2" style={{ maxWidth: "max(240px, min(420px, calc((100vh - 300px) * 9 / 16)))" }}>
          <Preview ref={preview} spec={spec} src={src} sourceUrl={clip.source_url} trackPoints={clip.trackPoints} gameplayThumb={gameplayThumb} onTime={setNow} media={media} />
          <p className="mt-2 text-center text-[12px] text-white/40">{fmt(len)} long · 1080×1920{spec.watermark ? " · free clips keep the small watermark" : " · no watermark"}</p>
        </div>
        {/* RIGHT: tools */}
        <Panel className="order-3 flex min-h-0 flex-col p-0 lg:max-h-[calc(100vh-290px)]">
          <nav className="clip-scroll flex gap-1 overflow-x-auto border-b border-white/[0.06] p-2" aria-label="Editing tools">
            {TOOLS.map((t) => (
              <button key={t.id} type="button" onClick={() => setTool(t.id)} aria-pressed={tool === t.id} className={`flex shrink-0 flex-col items-center gap-1 rounded-[14px] px-3 py-2 text-[11px] font-bold transition ${tool === t.id ? "bg-[#BEF25E] text-black" : "text-white/60 hover:bg-white/[0.07] hover:text-white"}`}>
                <t.icon className="h-[18px] w-[18px]" />{t.label}
              </button>
            ))}
          </nav>
          <div className="clip-scroll min-h-0 flex-1 overflow-y-auto p-4">
            <Tools tool={tool} spec={spec} set={set} section={section} setSectionLayout={setSectionLayout} now={now} len={len} src={src} sourceFrame={clip.source_url ? `${clip.source_url}#t=${Math.max(0.1, trim.s + 1)}` : null} media={media} addMedia={addMedia} clipTitle={clip.title} />
          </div>
        </Panel>
        {/* BOTTOM: timeline */}
        <Panel className="order-4 p-4 lg:col-span-3">
          <Timeline duration={src.duration} sourceUrl={clip.source_url} trim={trim} keep={spec.keep} sections={spec.sections} selected={selected} now={now} onTrim={onTrim} onSeek={seek} onSelect={setPicked} onSplit={onSplit} onRemove={onRemove} />
        </Panel>
      </div>
      {exp && exp.status !== "idle" && <ExportSheet exp={exp} onClose={() => setExp(null)} local={LOCAL} />}
    </Shell>
  );
}

function ExportSheet({ exp, onClose, local }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Export">
      <Panel className="clip-rise w-full max-w-[380px] p-6 text-center">
        {exp.status === "running" && (
          <>
            <div className="relative mx-auto h-20 w-20">
              <svg viewBox="0 0 40 40" className="h-20 w-20 -rotate-90"><circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="3" /><circle cx="20" cy="20" r="17" fill="none" stroke="#BEF25E" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(exp.progress / 100) * 106.8} 106.8`} style={{ transition: "stroke-dasharray .6s" }} /></svg>
              <span className="absolute inset-0 grid place-items-center text-[18px] font-black tabular-nums">{exp.progress}%</span>
            </div>
            <p className="mt-4 text-[17px] font-bold">Making your clip</p>
            <p className="mt-1 text-[13px] text-white/50">{STAGES[exp.step] ?? "Rendering in 1080p"}</p>
            <button type="button" onClick={onClose} className="mt-5 text-[13px] font-semibold text-white/50 hover:text-white">Keep editing (it keeps going)</button>
          </>
        )}
        {exp.status === "done" && (
          <>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#BEF25E] text-black"><Check className="h-7 w-7" /></div>
            <p className="mt-4 text-[17px] font-bold">Your clip is ready</p>
            {exp.url && <video src={exp.url} controls playsInline className="mx-auto mt-4 max-h-[46vh] rounded-[16px]" />}
            <div className="mt-4 flex justify-center gap-2">
              {exp.url && <a href={exp.url} download className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[14px] font-extrabold text-black"><Download className="h-4 w-4" />Download</a>}
              <button type="button" onClick={onClose} className="rounded-full bg-white/[0.07] px-5 py-2.5 text-[14px] font-semibold">Close</button>
            </div>
            {local && <p className="mt-3 text-[12px] text-white/40">Local test: nothing was charged.</p>}
          </>
        )}
        {exp.status === "failed" && (
          <>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-500/15 text-red-300"><X className="h-7 w-7" /></div>
            <p className="mt-4 text-[17px] font-bold">That export didn't finish</p>
            <p className="mt-1 text-[13px] text-white/55">{exp.error} Any credits it took are back in your balance.</p>
            <button type="button" onClick={onClose} className="mt-5 rounded-full bg-white px-5 py-2.5 text-[14px] font-extrabold text-black">OK</button>
          </>
        )}
      </Panel>
    </div>
  );
}

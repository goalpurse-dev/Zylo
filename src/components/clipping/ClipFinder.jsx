import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Link2, Loader2, UploadCloud, Wand2, X } from "lucide-react";
import { CLIP_FIND, CLIP_FIND_CHIPS, CLIP_FIND_LENGTHS, CLIP_FIND_PROMPT_MAX, CLIP_UPLOAD, findPrice } from "../../data/clipping";
import { checkFile, clipCall, friendly, uploadClipFile } from "../../lib/clippingApi";
import { linkKind } from "../../data/clippingRequests";
import { waitJob } from "../../lib/clippingFinds";
import { studioPath } from "../../data/styles";
import { Aurora, ErrorLine, Ghost, Label, Primary, Seg, fmt } from "./ui";

/**
 * THE AI CLIP FINDER (owner 2026-12-07): drop a stream (or paste a Twitch / Kick / Drive / Dropbox link), say what to
 * look for, pick a length -> a folder of ranked clips. Upload -> analyze (length) -> find -> /create/clipping?find=<id>.
 * prefill (Maestro's CLIP_FIND card): { prompt, length, count, link, captionsLang }; compact = no big headline.
 */
export default function ClipFinder({ prefill = null, compact = false }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState(prefill?.link ? "link" : "upload");
  const count = prefill?.count ?? null;
  const [src, setSrc] = useState(null);        // { kind, name, progress, analyzeId, duration, title, state: uploading|reading|ready }
  const [url, setUrl] = useState(prefill?.link ?? "");
  const [prompt, setPrompt] = useState(prefill?.prompt ?? "");
  const [length, setLength] = useState(CLIP_FIND_LENGTHS.some((l) => l.id === prefill?.length) ? prefill.length : "auto");
  const [lang, setLang] = useState(prefill?.captionsLang === "en" ? "en" : "auto");
  const [range, setRange] = useState([0, 0]);
  const [price, setPrice] = useState(null);
  const [rights, setRights] = useState(false);
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileIn = useRef(null);
  const run = useRef(0);

  useEffect(() => { clipCall("price").then(setPrice).catch(() => setPrice(null)); }, []);
  const ready = src?.state === "ready";
  const searched = ready ? Math.max(0, range[1] - range[0]) : 0;
  const per30 = price?.findPer30 ?? 5;
  const free = !!price?.free?.find && searched > 0 && searched <= CLIP_FIND.freeMaxSeconds + 1;
  const credits = useMemo(() => (searched ? findPrice(searched, per30) : per30), [searched, per30]);

  const reset = () => { run.current++; setSrc(null); setError(null); setRange([0, 0]); };
  const readSource = async (analyze, base) => {
    const me = ++run.current;
    setSrc({ ...base, state: "reading" });
    const { job } = await analyze();
    const done = await waitJob(job.id);
    if (me !== run.current) return;
    const d = Number(done.result?.duration) || 0;
    setSrc({ ...base, analyzeId: done.id, duration: d, title: done.result?.title || base.name, state: "ready" });
    setRange([0, d]);
  };
  const onFile = async (file) => {
    if (!file) return;
    setError(null);
    try {
      checkFile(file, "video");
      const base = { kind: "upload", name: file.name };
      setSrc({ ...base, state: "uploading", progress: 0 });
      const me = run.current;
      const up = await uploadClipFile(file, (p) => { if (me === run.current) setSrc((x) => (x ? { ...x, progress: p } : x)); });
      if (me !== run.current) return;
      await readSource(() => clipCall("analyze", { uploadId: up.uploadId, findMoments: false }), { ...base, uploadId: up.uploadId });
    } catch (e) { setError(e.message); setSrc(null); }
  };
  const onLink = async () => {
    setError(null);
    const kind = linkKind(url);
    if (!kind) return setError(friendly("BAD_LINK"));
    try { await readSource(() => clipCall("analyze", { url: url.trim() }), { kind: "link", name: url.trim(), provider: kind }); }
    catch (e) { setError(friendly(e.code, e.message)); setSrc(null); }
  };
  const find = async () => {
    if (!ready) return;
    setSending(true); setError(null);
    try {
      const body = { rights: true, analyzeId: src.analyzeId, prompt, length, captionsLang: lang, range: { start: range[0], end: range[1] }, ...(count ? { count } : {}) };
      // the local test server has no analyze jobs for links: it takes the link or upload directly
      if (src.kind === "link") body.url = src.name; else body.uploadId = src.uploadId;
      body.name = src.name;
      const { job } = await clipCall("find", body);
      navigate(`${studioPath("clipping")}?find=${job.id}`);
    } catch (e) { setError(e.message); }
    finally { setSending(false); }
  };

  return (
    <section className={`relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#0d0d0d] ${compact ? "p-4 sm:p-5" : "mt-6 p-5 sm:p-8"}`} data-testid="clip-finder">
      <Aurora />
      <div className="relative">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1 text-[12px] font-bold uppercase tracking-[0.1em] text-[#BEF25E]"><Wand2 className="h-3.5 w-3.5" />AI Clip Finder</p>
        {!compact && <><h2 className="mt-3 text-[28px] font-black leading-[1.05] tracking-[-0.03em] text-white sm:text-[40px]">Turn a whole stream into<br className="hidden sm:block" /> <span className="text-[#BEF25E]">ready-to-post clips</span></h2>
        <p className="mt-2 max-w-[560px] text-[15px] text-white/65">We listen to every word, catch the loud moments, rank the best ones by how likely they are to go viral, and make each one a captioned 9:16 clip.</p></>}
        {compact && count ? <p className="mt-2 text-[14px] text-white/65">Finds your {count} best moments. Add the video below.</p> : null}

        <div className={`mt-6 grid gap-4 ${compact ? "" : "lg:grid-cols-[1.2fr_1fr]"}`}>
          {/* the source */}
          <div>
            <Seg value={tab} onChange={(t) => { setTab(t); if (!ready) reset(); }} options={[{ id: "upload", label: "Upload a video" }, { id: "link", label: "Paste a link" }]} />
            {src ? (
              <div className="clip-rise mt-3 flex min-h-[148px] items-center gap-4 rounded-[22px] border border-white/[0.08] bg-[#151515] p-5">
                <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${ready ? "bg-[#BEF25E] text-black" : "bg-white/[0.07] text-white"}`}>
                  {ready ? <CheckCircle2 className="h-6 w-6" /> : <Loader2 className="h-6 w-6 animate-spin" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-white">{src.title || src.name}</p>
                  <p className="mt-0.5 text-[13px] text-white/55">
                    {src.state === "uploading" ? `Uploading… ${Math.round((src.progress ?? 0) * 100)}%` : src.state === "reading" ? (src.kind === "link" ? "Reading the link…" : "Checking the video…") : `${fmt(src.duration)} long · ready`}
                  </p>
                  {src.state === "uploading" && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#BEF25E] transition-all" style={{ width: `${Math.round((src.progress ?? 0) * 100)}%` }} /></div>}
                </div>
                <button type="button" onClick={reset} aria-label="Remove" className="grid h-9 w-9 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
              </div>
            ) : tab === "upload" ? (
              <button type="button" onClick={() => fileIn.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]); }}
                className={`mt-3 flex min-h-[148px] w-full flex-col items-center justify-center gap-2 rounded-[22px] border-2 border-dashed p-5 text-center transition ${drag ? "border-[#BEF25E] bg-[#BEF25E]/[0.06]" : "border-white/[0.14] bg-white/[0.02] hover:border-white/30"}`} data-testid="clip-finder-drop">
                <UploadCloud className={`h-8 w-8 ${drag ? "text-[#BEF25E]" : "text-white/70"}`} />
                <span className="text-[16px] font-bold text-white">Drop your stream or video here</span>
                <span className="text-[13px] text-white/50">mp4, mov or webm · up to 1 GB · or click to choose</span>
              </button>
            ) : (
              <div className="mt-3 rounded-[22px] border border-white/[0.08] bg-white/[0.02] p-5">
                <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/40 py-1.5 pl-4 pr-1.5 focus-within:border-[#BEF25E]/60">
                  <Link2 className="h-4 w-4 shrink-0 text-white/40" />
                  <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onLink()} placeholder="A YouTube, Twitch, Kick, Drive or Dropbox link" className="min-w-0 flex-1 bg-transparent text-[15px] text-white placeholder:text-white/30 focus:outline-none" aria-label="Video link" />
                  <Ghost onClick={onLink} disabled={!url.trim()} className="!bg-white !text-black">Use link</Ghost>
                </div>
                <p className="mt-3 text-[13px] text-white/45">{CLIP_FIND.links.join(" · ")}. We only fetch the sound first, then just the parts we clip.</p>
              </div>
            )}
            <input ref={fileIn} type="file" accept={CLIP_UPLOAD.exts.map((e) => `.${e}`).join(",")} className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />

            {ready && src.duration > 90 && (
              <div className="clip-rise mt-4">
                <Label hint={`${fmt(range[0])} – ${fmt(range[1])} · ${fmt(searched)} searched`}>Search part of it</Label>
                <DualRange max={src.duration} value={range} onChange={setRange} />
              </div>
            )}
          </div>

          {/* what to look for */}
          <div className="flex flex-col">
            <Label hint={`${prompt.length}/${CLIP_FIND_PROMPT_MAX}`}>What should I look for? <span className="normal-case tracking-normal text-white/35">(optional)</span></Label>
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, CLIP_FIND_PROMPT_MAX))} rows={3} placeholder="e.g. when he rages, the funniest moment, the boss fight"
              className="w-full resize-none rounded-[18px] border border-white/10 bg-black/40 px-4 py-3 text-[15px] text-white placeholder:text-white/30 focus:border-[#BEF25E]/60 focus:outline-none" />
            <div className="mt-2 flex flex-wrap gap-2">
              {CLIP_FIND_CHIPS.map((c) => <Ghost key={c} active={prompt === c} onClick={() => setPrompt(prompt === c ? "" : c)} className="!px-3 !py-1.5 !text-[13px]">{c}</Ghost>)}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div><Label>Clip length</Label><Seg small value={length} onChange={setLength} options={CLIP_FIND_LENGTHS.map((l) => ({ id: l.id, label: l.label }))} /></div>
              <div><Label>Captions</Label><Seg small value={lang} onChange={setLang} options={[{ id: "auto", label: "Same as spoken" }, { id: "en", label: "English" }]} /></div>
            </div>
            <div className="mt-auto flex flex-col gap-2 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-white/55">
                {free ? <><span className="font-bold text-[#BEF25E]">Free try</span> · your first search is on us</> : <><span className="font-bold text-white">{credits} credits</span> · {per30} per 30 min searched{price?.local ? " (local test: not charged)" : ""}</>}
              </p>
              <label className="flex cursor-pointer items-center gap-2 text-[13px] text-white/70"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="h-4 w-4 accent-[#BEF25E]" />I own this video or have permission to clip it</label>
              <Primary onClick={find} disabled={!ready || !rights} busy={sending} data-testid="clip-finder-go">Find clips</Primary>
            </div>
          </div>
        </div>
        <ErrorLine>{error}</ErrorLine>
      </div>
    </section>
  );
}

/** two handles on one track: the part of the stream to search */
function DualRange({ max, value: [a, b], onChange }) {
  const pct = (x) => `${(x / Math.max(1, max)) * 100}%`;
  const thumb = "pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_4px_rgba(190,242,94,.35)] [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white";
  return (
    <div className="relative h-6">
      <div className="absolute left-0 right-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/10" />
      <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[#BEF25E]" style={{ left: pct(a), width: `calc(${pct(b)} - ${pct(a)})` }} />
      <input type="range" min={0} max={max} step={1} value={a} aria-label="Search from" onChange={(e) => onChange([Math.min(Number(e.target.value), b - 60), b])} className={thumb} />
      <input type="range" min={0} max={max} step={1} value={b} aria-label="Search to" onChange={(e) => onChange([a, Math.max(Number(e.target.value), a + 60)])} className={thumb} />
    </div>
  );
}

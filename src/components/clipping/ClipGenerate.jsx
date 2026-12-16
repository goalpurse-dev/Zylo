// CLIPPING STUDIO GENERATE PAGE (owner 2026-12-07, UI round 2), laid out like the best clip tools' "new project" page
// (docs/opus-ui-notes.md): an upload popup first, a left settings panel (source + search range, template + brand kit,
// clip length, optional prompt with "How to prompt"), and a sticky Summary on the right with the cost line by line,
// the total and Create. /create/clipping?new=1&t=<template id>
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronDown, CircleHelp, CloudUpload, Info, LayoutGrid, Link2, Lightbulb, X, Zap } from "lucide-react";
import { CLIP_FIND, CLIP_FIND_CHIPS, CLIP_FIND_PROMPT_MAX, CLIP_UPLOAD, clipPriceFor, defaultClipOptions, findPrice } from "../../data/clipping";
import { linkKind } from "../../data/clippingRequests";
import { LOCAL, checkFile, clipCall, friendly, uploadClipFile } from "../../lib/clippingApi";
import { waitJob } from "../../lib/clippingFinds";
import { recipeById, setKitForFind, useRecipes, takePendingSource, useBrandKits, useTour, useTourReplay } from "../../lib/clipStudio";
import { clippingTemplate } from "../../data/clipping";
import ClippingPanel from "../create/ClippingPanel";
import { usePrizeFor } from "../../lib/wheel";
import { BrandKitTile } from "./BrandKit";
import { RecipeArt } from "./ClipHome";
import { NotifyButton, SoonBadge, SoonPopup } from "./ComingSoon";
import { ErrorLine, Glow, MenuOption, Modal, Panel, PillButton, Popover, Primary, Tile, TipCard, fmt, usePopover } from "./ui";
import { ExampleVideo, FindExample, TipAnim } from "./media";
import MakingVideo from "./MakingVideo";

const LENGTHS = [{ id: "auto", label: "Auto (20–60 s)" }, { id: "15-30", label: "15–30 s" }, { id: "30-60", label: "30–60 s" }, { id: "60-90", label: "60–90 s" }];
const COUNTS = [{ id: null, label: "Auto" }, { id: 3, label: "3 clips" }, { id: 5, label: "5 clips" }, { id: 10, label: "10 clips" }];
const lenText = (l) => (l >= 120 ? `${l / 60} min` : `${l} s`);
const ACCEPT = CLIP_UPLOAD.exts.map((e) => `.${e}`).join(",");

export default function ClipGenerate({ recipeId }) {
  const navigate = useNavigate();
  // (round 7) a template this account can't see (the streamer ones at launch) falls back to the first one it can
  // (owner 2026-12-09) soon = a streamer template this account cannot use yet: listed greyed in the dropdown, never opened
  const recipes = useRecipes();
  const recipe = recipeById(recipeId, recipes.filter((x) => !x.soon));
  const isFind = recipe.kind === "find";
  const { defaultId, kit } = useBrandKits();
  const [kitId, setKitId] = useState(defaultId ?? null);
  const [price, setPrice] = useState(null);
  const [error, setError] = useState(null);
  const [blocked, setBlocked] = useState(false); // YouTube refused the download: offer the upload instead
  const [rights, setRights] = useState(false);   // "I own this video or have permission to clip it"
  const createRef = useRef(null);
  const [sending, setSending] = useState(false);
  const replay = useTourReplay();
  // (owner 2026-12-09) story accounts: "Write or paste your story here" first, then the cost + Create tip
  const tourStory = useTour("story");
  const tourCreate = useTour("create", ["story"]);
  const storyRef = useRef(null);
  // ---- the finder's source
  const [src, setSrc] = useState(null);   // { kind, name, progress, analyzeId, duration, title, state, thumb, uploadId }
  const [url, setUrl] = useState("");
  const [range, setRange] = useState([0, 0]);
  const [prompt, setPrompt] = useState("");
  const [length, setLength] = useState("auto");
  const [count, setCount] = useState(null);
  const [lang, setLang] = useState("auto");
  const [popup, setPopup] = useState(false);
  const [howTo, setHowTo] = useState(false);
  const run = useRef(0);
  const fileIn = useRef(null);
  const linkIn = useRef(null);
  // ---- template recipes: ClippingPanel does the work, the Summary presses its Make
  const panel = useRef(null);
  const [pstate, setPstate] = useState(null);

  useEffect(() => { document.title = `New project · ${recipe.name} | Zyvo`; }, [recipe.name]);
  useEffect(() => { clipCall("price").then(setPrice).catch(() => setPrice(null)); }, []);
  // a won prize for this template (rewards wheel): Summary "Prize · Free", "Create · Free", the start sends it
  const prize = usePrizeFor(recipe.id, !isFind);
  // what the home screen handed over (a file or a link), else the upload popup (finder)
  useEffect(() => {
    const p = takePendingSource();
    if (p?.file) { if (isFind) onFile(p.file); else setTimeout(() => panel.current?.takeFile(p.file), 50); }
    else if (p?.url) { setUrl(p.url); onLink(p.url); }
    else if (isFind) setPopup(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = src?.state === "ready";
  const searched = ready ? Math.max(0, range[1] - range[0]) : 0;
  const per30 = price?.findPer30 ?? 5;
  const free = !!price?.free?.find && searched > 0 && searched <= CLIP_FIND.freeMaxSeconds + 1;
  const credits = searched ? findPrice(searched, per30) : 0;
  const fullCredits = ready ? findPrice(src.duration, per30) : 0;

  const reset = () => { run.current++; setSrc(null); setError(null); setRange([0, 0]); };
  const readSource = async (analyze, base) => {
    const me = ++run.current;
    setSrc({ ...base, state: "reading" });
    const { job } = await analyze();
    const done = await waitJob(job.id);
    if (me !== run.current) return;
    const d = Number(done.result?.duration) || 0;
    setSrc((s) => ({ ...base, thumb: s?.thumb ?? base.thumb, analyzeId: done.id, duration: d, title: done.result?.title || base.name, state: "ready" }));
    setRange([0, d]);
  };
  async function onFile(file) {
    if (!file) return;
    setError(null); setPopup(false);
    try {
      checkFile(file, "video");
      const base = { kind: "upload", name: file.name, thumb: URL.createObjectURL(file) };
      setSrc({ ...base, state: "uploading", progress: 0 });
      const me = run.current;
      const up = await uploadClipFile(file, (p) => { if (me === run.current) setSrc((x) => (x ? { ...x, progress: p } : x)); });
      if (me !== run.current) return;
      await readSource(() => clipCall("analyze", { uploadId: up.uploadId, findMoments: false }), { ...base, uploadId: up.uploadId });
    } catch (e) { setError(e.message); setSrc(null); }
  }
  async function onLink(raw = url) {
    setError(null); setBlocked(false);
    const u = String(raw).trim(), kind = linkKind(u);
    if (!kind) { setError(friendly("BAD_LINK")); return; }
    setPopup(false);
    try { await readSource(() => clipCall("analyze", { url: u }), { kind: "link", name: u, provider: kind }); }
    catch (e) { setBlocked(e.code === "YOUTUBE_BLOCKED"); setError(friendly(e.code, e.message)); setSrc(null); }
  }
  const create = async () => {
    setError(null);
    if (!isFind) { panel.current?.make(); return; }
    if (!ready) { setPopup(true); return; }
    if (!rights) { setError("Tick the box to confirm you own this video or have permission to clip it."); return; }
    setSending(true);
    try {
      const body = { rights: true, analyzeId: src.analyzeId, prompt, length, captionsLang: lang, range: { start: range[0], end: range[1] }, name: src.name, ...(count ? { count } : {}) };
      if (src.kind === "link") body.url = src.name; else body.uploadId = src.uploadId;
      const { job } = await clipCall("find", body);
      setKitForFind(job.id, kitId);
      tourCreate.finish();
      navigate(`?find=${job.id}`);
    } catch (e) { setBlocked(e.code === "YOUTUBE_BLOCKED"); setError(friendly(e.code, e.message)); }
    finally { setSending(false); }
  };

  // ---- the Summary's lines
  const kitName = kit(kitId)?.name;
  const tpl = clippingTemplate(recipe.id);
  // (r8) the Summary always shows real numbers, live: each line's credits (or Included / Free) and the Total
  const freeTry = !!price?.free?.find;
  const storyLen = pstate?.length ?? (tpl ? defaultClipOptions(tpl).length : 30);
  const storyEach = prize ? 0 : pstate?.each ?? clipPriceFor(recipe.id, storyLen, price?.prices, price?.storyPrices) ?? 3;
  const storyCount = pstate?.count ?? 1;
  const lines = isFind
    ? [
      ready
        ? { label: `Video processing · ${fmt(searched)}`, info: `${per30} credits per started 30 min searched`, value: free ? "Free try" : `${credits} credits`, zap: !free }
        : { label: "Video processing", info: `${per30} credits per started 30 min searched`, value: freeTry ? "Free try (30 min)" : `${per30} credits / 30 min`, zap: !freeTry },
      { label: "Finding moments (AI)", value: "Included" },
      { label: "Captions", value: "Included" },
      { label: "Titles + virality scores", value: "Included" },
      { label: "Brand kit", value: kitName ? "Free" : "Not used" },
    ]
    : [
      prize
        ? { label: `Video · ${lenText(prize.length)}`, info: "Your prize from the wheel. Nothing is charged.", value: "Prize · Free", testid: "clip-gen-line-video" }
        : { label: `Video · ${lenText(storyLen)}${storyCount > 1 ? ` × ${storyCount}` : ""}`, value: `${storyEach * storyCount} credits`, zap: true, testid: "clip-gen-line-video" },
      { label: "Captions", value: pstate?.captions === false ? "Off" : "Included" },
      ...(recipe.kind === "story" ? [{ label: pstate?.ownVoice ? "Your voice" : "AI voice", value: "Free" }, { label: recipe.id === "clipping-document" ? "Page card" : "Start card", value: "Included" }] : []),
      { label: "Background", value: "Included" },
      { label: "Brand kit", value: kitName ? "Free" : "Not used" },
    ];
  const total = isFind ? (ready ? (free ? 0 : credits) : freeTry ? 0 : per30) : storyEach * storyCount;
  const totalNote = isFind && !ready ? (freeTry ? "for up to 30 min" : "per 30 min searched") : null;
  const createLabel = isFind && !src ? "Add a video first" : `Create · ${total === 0 ? "Free" : `${total} credits`}`;
  const canCreate = isFind ? ready && rights && !sending : !!pstate?.ready && !pstate?.sending && !pstate?.running;
  const kitObj = kit(kitId);
  // the video just made (ClippingPanel's focus): shown big where the example was; "Make another" brings the example back
  const making = !isFind ? pstate?.focus ?? null : null;
  const another = () => panel.current?.clearFocus?.();

  return (
    <div className="flex min-h-full flex-col bg-[#0E1015]" data-testid="clip-generate">
      {/* top bar */}
      <header className="flex h-14 shrink-0 items-center gap-3 px-4 sm:px-6">
        <button type="button" onClick={() => navigate("?")} aria-label="Back to Clipping Studio" className="grid h-9 w-9 place-items-center rounded-full text-white/75 hover:bg-white/[0.08] hover:text-white"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="truncate text-[16px] font-medium text-white">{src?.title || (isFind ? "New project" : recipe.name)}</h1>
        <button type="button" onClick={replay} aria-label="Show the tips again" title="Show the tips again" className="ml-auto grid h-9 w-9 place-items-center rounded-full text-white/45 hover:bg-white/[0.08] hover:text-white"><CircleHelp className="h-5 w-5" /></button>
      </header>

      {/* (r8) story templates on a wide screen: form | the example ("This is what you'll get") | Summary, all in view */}
      <div className={`mx-auto grid w-full flex-1 gap-6 px-3 pb-10 sm:px-6 lg:grid-cols-[minmax(0,760px)_340px] lg:gap-12 ${isFind ? "max-w-[1160px]" : "max-w-[1300px] xl:grid-cols-[minmax(0,1fr)_minmax(200px,250px)_300px] xl:gap-8"}`}>
        {/* LEFT: settings */}
        <div className="min-w-0 space-y-3">
          {isFind && (
            <Panel className="relative overflow-hidden p-4 sm:p-5" data-testid="clip-find-intro">
              <Glow strength={0.6} />
              <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 sm:max-w-[300px]">
                  <h2 className="text-[18px] font-semibold leading-6 text-white">Drop a long stream, get ranked clips</h2>
                  <p className="mt-1.5 text-[14px] leading-[20px] text-white/55">We listen to the whole video, pick the moments people will watch, and cut each one into a captioned 9:16 clip with a virality score. Best first.</p>
                </div>
                <FindExample className="sm:shrink-0" />
              </div>
            </Panel>
          )}
          {!isFind && <div className="xl:hidden">{making ? <MakingVideo job={making} onAnother={another} compact /> : <ExampleVideo template={recipe.id} opts={pstate?.opts} compact />}</div>}
          {isFind && (
            <Panel className="relative overflow-hidden p-3 sm:p-4">
              {!src ? (
                <div onClick={() => setPopup(true)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setPopup(true)}
                  className="flex h-[200px] cursor-pointer flex-col items-center justify-center gap-4 rounded-[24px] border-[1.5px] border-dashed border-white/[0.18] px-6 transition hover:border-white/30 hover:bg-white/[0.03]" data-testid="clip-gen-drop">
                  <p className="text-[14px] text-white/55">Drop your video here or choose a way to upload</p>
                  <div className="flex h-12 w-full max-w-[480px] items-center gap-2 rounded-[14px] border border-white/10 bg-black/20 pl-4 pr-1" onClick={(e) => e.stopPropagation()}>
                    <Link2 className="h-4 w-4 shrink-0 text-white/45" />
                    <input ref={linkIn} value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onLink()} placeholder="Drop a YouTube, Twitch, Kick, Google Drive or Dropbox link" className="min-w-0 flex-1 bg-transparent text-[14px] text-white placeholder:text-white/40 focus:outline-none" aria-label="Video link" />
                    {url.trim() && <button type="button" onClick={() => onLink()} className="h-10 rounded-[11px] bg-white px-3 text-[13px] font-medium text-black">Use link</button>}
                  </div>
                  <div className="flex items-center gap-5 text-[14px] font-medium text-white/80" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => fileIn.current?.click()} className="inline-flex items-center gap-1.5 hover:text-white"><CloudUpload className="h-4 w-4" />Upload</button>
                  </div>
                </div>
              ) : (
                <SourceCard src={src} range={range} setRange={setRange} onRemove={reset} saved={ready && credits < fullCredits ? fullCredits - credits : 0} />
              )}
              <input ref={fileIn} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
            </Panel>
          )}

          <Panel className="p-4 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <TemplateTile recipe={recipe} recipes={recipes} onPick={(id) => navigate(`?new=1&t=${encodeURIComponent(id)}`, { replace: true })} />
              <BrandKitTile value={kitId} onChange={setKitId} />
            </div>
            <p className="mt-3 px-1 text-[14px] leading-[22px] text-white/50">Your template sets what gets made. Your brand kit sets the look: logo, intro, outro and caption style.</p>

            {isFind ? (
              <div className="mt-6 space-y-5">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <Picker label="Clip length" value={length} options={LENGTHS} onChange={setLength} testid="clip-gen-length" />
                  <Picker label="Clips" value={count} options={COUNTS} onChange={setCount} />
                  <Picker label="Captions" value={lang} options={[{ id: "auto", label: "Same as spoken" }, { id: "en", label: "English" }]} onChange={setLang} />
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-[14px] font-medium text-white/80">Moments to look for <span className="font-normal text-white/40">(optional)</span></span>
                    <button type="button" onClick={() => setHowTo(true)} className="inline-flex items-center gap-1 text-[14px] text-white/50 hover:text-white" data-testid="clip-gen-howto">How to prompt<Info className="h-3.5 w-3.5" /></button>
                  </div>
                  <textarea value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, CLIP_FIND_PROMPT_MAX))} rows={2} placeholder="Example: every time chat goes wild after a clutch play"
                    className="min-h-[64px] w-full resize-none rounded-[12px] border border-white/10 bg-white/[0.05] px-3 py-2.5 text-[14px] text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none" data-testid="clip-gen-prompt" />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CLIP_FIND_CHIPS.map((c) => <button key={c} type="button" onClick={() => setPrompt(prompt === c ? "" : c)} className={`rounded-full px-3 py-1 text-[13px] font-medium transition ${prompt === c ? "bg-[#BEF25E] text-black" : "bg-white/[0.06] text-white/70 hover:bg-white/[0.12] hover:text-white"}`}>{c}</button>)}
                  </div>
                </div>
              </div>
            ) : (
              <div ref={storyRef} className="relative mt-6 rounded-[14px]">
                {tourStory.show && !isFind && <TipCard anchor={storyRef} title={tourStory.title} step={tourStory.step} of={tourStory.of} onDone={tourStory.finish} side="right" media={<TipAnim id="story" />}>{tourStory.text}</TipCard>}
                <ClippingPanel key={`${recipe.id}-${kitId ?? "none"}`} ref={panel} style={tpl} bare prize={prize} onState={setPstate} brand={kitObj} prefill={kitObj ? { options: { captionStyle: kitObj.captions.style } } : null} />
              </div>
            )}
          </Panel>
        </div>

        {!isFind && <aside className="hidden xl:sticky xl:top-4 xl:block xl:self-start" data-testid="clip-gen-example-col">{making ? <MakingVideo job={making} onAnother={another} /> : <ExampleVideo template={recipe.id} opts={pstate?.opts} />}</aside>}
        {/* RIGHT: summary */}
        <aside className="lg:sticky lg:top-4 lg:self-start" data-testid="clip-gen-summary">
          <Summary lines={lines} total={total} note={totalNote} balance={price?.balance} local={!!price?.local} />
          {isFind && (
            <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-[12px] bg-white/[0.04] p-3 text-[13px] leading-[18px] text-white/75" data-testid="clip-gen-rights">
              <input type="checkbox" checked={rights} onChange={(e) => { setRights(e.target.checked); if (e.target.checked) setError(null); }} className="mt-0.5 h-4 w-4 shrink-0 accent-[#BEF25E]" />
              I own this video or have permission to clip it.
            </label>
          )}
          <div ref={createRef} className="mt-4 rounded-[16px]">
            <Primary onClick={create} disabled={!canCreate && !(isFind && !src)} busy={sending || pstate?.sending || pstate?.shortening} className="w-full !h-12" data-testid="clip-gen-create">
              {createLabel}
            </Primary>
            {tourCreate.show && <TipCard anchor={createRef} title={tourCreate.title} step={tourCreate.step} of={tourCreate.of} onDone={tourCreate.finish} side="left" media={<TipAnim id="create" />}>{tourCreate.text}</TipCard>}
          </div>
          {!isFind && <p className="mt-3 px-2 text-center text-[12px] leading-[18px] text-white/40">By continuing, you confirm you have the rights to use this video.</p>}
          {blocked ? (
            <div className="mt-3 rounded-[14px] border border-amber-300/25 bg-amber-300/[0.08] p-3" role="alert" data-testid="clip-gen-blocked">
              <p className="text-[13px] leading-[19px] text-amber-100">{error}</p>
              <button type="button" onClick={() => { setBlocked(false); setError(null); fileIn.current?.click(); }} className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-white px-3 text-[13px] font-medium text-black hover:bg-white/90"><CloudUpload className="h-4 w-4" />Upload the file instead</button>
            </div>
          ) : <ErrorLine>{error}</ErrorLine>}
        </aside>
      </div>

      {popup && isFind && (
        <Modal title={recipe.name} sub={recipe.about} onClose={() => setPopup(false)}>
          <div className="relative overflow-hidden rounded-[16px] bg-[#1d2a12] p-4">
            <Glow strength={1.4} />
            <div className="relative flex items-end justify-center gap-2.5">
              {[["0:41", 92, 0.86], ["0:27", 88, 0.94], ["0:58", 97, 1], ["0:33", 84, 0.94], ["0:46", 79, 0.86]].map(([d, s, k], i) => (
                <div key={i} className="relative rounded-[12px] bg-gradient-to-b from-white/30 to-white/[0.06] ring-1 ring-white/15" style={{ width: 64 * k, height: 112 * k }}>
                  <span className="absolute bottom-1.5 left-1.5 rounded-[5px] bg-black/70 px-1 text-[10px] font-semibold text-white">{d}</span>
                  <span className="absolute right-1.5 top-1.5 text-[11px] font-bold text-[#BEF25E]">{s}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 flex h-14 items-center gap-2 rounded-[16px] border border-white/10 bg-black/15 pl-4 pr-1 focus-within:border-white">
            <Link2 className="h-4 w-4 shrink-0 text-white/45" />
            <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onLink()} placeholder="Drop a YouTube, Twitch, Kick, Google Drive or Dropbox link" className="min-w-0 flex-1 bg-transparent text-[14px] text-white placeholder:text-white/40 focus:outline-none" aria-label="Video link" data-testid="clip-popup-link" />
            <button type="button" onClick={() => onLink()} disabled={!url.trim()} className="h-12 rounded-[12px] bg-white px-4 text-[14px] font-medium text-black disabled:bg-white/10 disabled:text-white/35">Use link</button>
          </div>
          <div className="mt-4 flex items-center gap-6 text-[14px] font-medium text-white/85">
            <button type="button" onClick={() => fileIn.current?.click()} className="inline-flex items-center gap-1.5 hover:text-white" data-testid="clip-popup-upload"><CloudUpload className="h-4 w-4" />Upload</button>
            <button type="button" onClick={() => { setUrl("https://drive.google.com/"); }} className="inline-flex items-center gap-1.5 hover:text-white"><DriveDot />Google Drive</button>
            <button type="button" onClick={() => { setUrl("https://www.dropbox.com/"); }} className="inline-flex items-center gap-1.5 hover:text-white"><DropDot />Dropbox</button>
          </div>
          <p className="mt-3 text-[12px] text-white/40">{CLIP_FIND.links.join(" · ")} links, or mp4 / mov / webm up to 3 hours. We fetch the sound first, then only the parts we clip.</p>
        </Modal>
      )}
      {howTo && <HowToPrompt onClose={() => setHowTo(false)} onUse={(p) => { setPrompt(p); setHowTo(false); }} />}
      {LOCAL && <span className="sr-only">Local test: nothing is charged.</span>}
    </div>
  );
}

/** the chosen video: picture, name, length, and the part to search (fewer minutes = fewer credits) */
function SourceCard({ src, range, setRange, onRemove, saved }) {
  const ready = src.state === "ready";
  return (
    <div className="clip-rise flex flex-col gap-4 sm:flex-row">
      <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-[16px] bg-black sm:w-[260px]">
        {src.thumb ? <video src={`${src.thumb}#t=2`} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center bg-[radial-gradient(circle_at_50%_120%,rgba(190,242,94,.25),transparent_60%),#151515]"><Link2 className="h-7 w-7 text-white/50" /></div>}
        {ready && <span className="absolute bottom-2 right-2 rounded-[6px] bg-black/70 px-1.5 py-0.5 text-[12px] font-medium tabular-nums text-white">{fmt(src.duration)}</span>}
        <button type="button" onClick={onRemove} aria-label="Remove this video" className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white/80 hover:bg-black hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium text-white">{src.title || src.name}</p>
        <p className="mt-0.5 text-[13px] text-white/50">
          {src.state === "uploading" ? `Uploading… ${Math.round((src.progress ?? 0) * 100)}%` : src.state === "reading" ? (src.kind === "link" ? "Reading the link…" : "Checking the video…") : `${fmt(src.duration)} long · ${src.kind === "link" ? src.provider?.replace(/^\w/, (c) => c.toUpperCase()) : "Upload"}`}
        </p>
        {src.state === "uploading" && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#BEF25E] transition-all" style={{ width: `${Math.round((src.progress ?? 0) * 100)}%` }} /></div>}
        {src.state === "reading" && <div className="clip-shimmer mt-3 h-1.5 rounded-full" />}
        {ready && (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between gap-3 text-[14px]">
              <span className="font-medium text-white/80">Search range</span>
              {saved > 0 && <span className="text-[13px] font-medium text-[#BEF25E]">Saves {saved} credits</span>}
            </div>
            <DualRange max={src.duration} value={range} onChange={setRange} />
            <div className="mt-2 flex items-center justify-between gap-2 text-[13px] tabular-nums text-white/70">
              <span className="rounded-[8px] bg-black/30 px-2.5 py-1">{fmt(range[0])}</span>
              <span className="text-white/40">{fmt(range[1] - range[0])} searched</span>
              <span className="rounded-[8px] bg-black/30 px-2.5 py-1">{fmt(range[1])}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function TemplateTile({ recipe, recipes, onPick }) {
  const [open, setOpen, toggle] = usePopover();
  const [soon, setSoon] = useState(null);
  const btn = useRef(null);
  return (
    <div className="relative min-w-0">
      <Tile as="button" ref={btn} type="button" onClick={toggle} aria-expanded={open} className="flex h-[76px] w-full min-w-0 items-center justify-between gap-3 py-2 pl-4 pr-3 text-left transition hover:bg-white/[0.1]" data-testid="clip-gen-template">
        <span className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-sky-400/15 text-sky-300"><LayoutGrid className="h-5 w-5" /></span>
          <span className="min-w-0"><span className="block text-[12px] text-white/50">Template</span><span className="block truncate text-[15px] font-medium text-white">{recipe.name}</span></span></span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-white/60 transition ${open ? "rotate-180" : ""}`} />
      </Tile>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} width={340} testid="clip-gen-template-menu">
        {recipes.map((x) => (x.soon ? (
          <MenuOption key={x.id} active={false} onClick={() => { setOpen(false); setSoon(x); }} className="!py-1.5 !pl-1.5">
            <span className="flex items-center gap-3" data-soon="1"><span className="opacity-40 grayscale"><RecipeArt r={x} size={48} /></span><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate text-[14px] font-medium text-white/50">{x.name}</span><SoonBadge /></span><NotifyButton template={x.id} className="mt-1" /></span></span>
          </MenuOption>
        ) : (
          <MenuOption key={x.id} active={x.id === recipe.id} onClick={() => { setOpen(false); onPick(x.id); }} className="!py-1.5 !pl-1.5">
            <span className="flex items-center gap-3"><RecipeArt r={x} size={48} auto /><span className="min-w-0"><span className="block text-[14px] font-medium text-white">{x.name}</span><span className="block truncate text-[12px] text-white/45">{x.line}</span></span></span>
          </MenuOption>
        )))}
      </Popover>
      {soon && <SoonPopup recipe={soon} onClose={() => setSoon(null)} />}
    </div>
  );
}

/** "Clip length: Auto ▾" style inline picker */
function Picker({ label, value, options, onChange, testid }) {
  const [open, setOpen, toggle] = usePopover();
  const btn = useRef(null);
  const cur = options.find((o) => o.id === value) ?? options[0];
  return (
    <>
      <PillButton ref={btn} label={label} value={cur.label} open={open} onClick={toggle} data-testid={testid} />
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} minWidth="anchor" role="listbox" testid={testid ? `${testid}-menu` : undefined}>
        {options.map((o) => <MenuOption key={String(o.id)} role="option" active={o.id === value} onClick={() => { onChange(o.id); setOpen(false); }}>{o.label}</MenuOption>)}
      </Popover>
    </>
  );
}

function Summary({ lines, total, note, balance, local }) {
  return (
    <div>
      <h2 className="text-[16px] font-medium text-white">Summary</h2>
      <dl className="mt-4 space-y-3 text-[14px]">
        {lines.map((l) => (
          <div key={l.label} className="flex items-center justify-between gap-3" data-testid={l.testid}>
            <dt className="flex items-center gap-1 text-white/50">{l.label}{l.info && <span title={l.info} className="cursor-help"><Info className="h-3.5 w-3.5" /></span>}</dt>
            <dd className={`flex shrink-0 items-center gap-1 tabular-nums ${/^Free/.test(l.value) ? "text-[#BEF25E]" : /^(Included|Off|Not used)$/.test(l.value) ? "text-white/70" : "text-white"}`}>{l.zap && <Zap className="h-3.5 w-3.5 fill-[#BEF25E] text-[#BEF25E]" />}{l.value}</dd>
          </div>
        ))}
      </dl>
      <div className="my-4 h-px bg-white/10" />
      <div className="flex items-center justify-between text-[15px]">
        <span className="font-medium text-white">Total</span>
        <span className="flex items-center gap-1 font-semibold tabular-nums text-white" data-testid="clip-gen-total">{total === 0 ? <span className="text-[#BEF25E]">Free</span> : <><Zap className="h-4 w-4 fill-[#BEF25E] text-[#BEF25E]" />{total} credits</>}</span>
      </div>
      {note && <p className="mt-1 text-right text-[12px] text-white/45">{note}</p>}
      {(balance != null || local) && <p className="mt-2 text-right text-[12px] text-white/40">{local ? "Local test: nothing is charged" : `You have ${balance} credits`}</p>}
    </div>
  );
}

/** "How to prompt": what works, with examples to tap */
function HowToPrompt({ onClose, onUse }) {
  const examples = useMemo(() => ["Every time chat goes wild after a clutch play", "The funniest reactions, not the gameplay", "When he explains his strategy", "The boss fight and the win"], []);
  return (
    <Modal title="How to prompt" sub="Say what moments you want, in plain words. Leave it empty and we pick the moments most likely to do well." onClose={onClose} width={560}>
      <div className="grid gap-3 sm:grid-cols-2">
        {[["Say the moment", "“when he rages at the boss” beats “funny”."], ["Name people or topics", "“every time Sam talks about money”."], ["Keep it to one idea", "Two ideas? Run two searches on the same video."], ["Narrow the range", "Search only the part you need: fewer minutes, fewer credits."]].map(([t, d]) => (
          <div key={t} className="rounded-[14px] bg-white/[0.04] p-3"><p className="flex items-center gap-1.5 text-[14px] font-medium text-white"><Lightbulb className="h-4 w-4 text-[#BEF25E]" />{t}</p><p className="mt-1 text-[13px] text-white/55">{d}</p></div>
        ))}
      </div>
      <p className="mb-2 mt-5 text-[14px] font-medium text-white/55">Try one</p>
      <div className="flex flex-wrap gap-2">{examples.map((x) => <button key={x} type="button" onClick={() => onUse(x)} className="rounded-full bg-white/[0.07] px-3 py-1.5 text-[13px] text-white/85 hover:bg-white/15">{x}</button>)}</div>
    </Modal>
  );
}

/** two handles on one track: the part of the stream to search */
function DualRange({ max, value: [a, b], onChange }) {
  const pct = (x) => `${(x / Math.max(1, max)) * 100}%`;
  const minGap = Math.min(60, max);
  const thumb = "pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_4px_rgba(190,242,94,.35)] [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white";
  return (
    <div className="relative h-6">
      <div className="absolute left-0 right-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/10" />
      <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[#BEF25E]" style={{ left: pct(a), width: `calc(${pct(b)} - ${pct(a)})` }} />
      <input type="range" min={0} max={max} step={1} value={a} aria-label="Search from" onChange={(e) => onChange([Math.min(Number(e.target.value), b - minGap), b])} className={thumb} />
      <input type="range" min={0} max={max} step={1} value={b} aria-label="Search to" onChange={(e) => onChange([a, Math.max(Number(e.target.value), a + minGap)])} className={thumb} />
    </div>
  );
}

const DriveDot = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><path d="M8 3h8l6 10.5-4 7H6l-4-7z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
const DropDot = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><path d="M7 3l5 3.2L7 9.4 2 6.2zm10 0l5 3.2-5 3.2-5-3.2zM2 12.6l5-3.2 5 3.2-5 3.2zm15-3.2l5 3.2-5 3.2-5-3.2zM7 17l5-3.2 5 3.2-5 3.2z" fill="currentColor" opacity=".85" /></svg>;

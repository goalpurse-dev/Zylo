import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Download, FileUp, ImagePlus, Loader2, Shuffle, SlidersHorizontal, Sparkles, Upload, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import SignUpOffer from "./SignUpOffer";
import LimitNotice from "../maestro/LimitNotice";
import { CAPTION_STYLES, CLIP_AUDIO, CLIP_STORY_MAX, clipPriceFor, CLIP_UPLOAD, CUTOUT_POSITIONS, GAMEPLAY, DOC_LAYOUTS, REDDIT_AVATARS, REDDIT_CARD_STYLES, docNameFor, REDDIT_DEFAULT_USER, REDDIT_LENGTHS, REDDIT_MODES, SPLIT_RATIOS, clipLengthsFor, defaultClipOptions, geminiStoryVoices } from "../../data/clipping";
import { LOCAL, audioSeconds, checkFile, clipCall, fmtTime, uploadClipFile, videoSeconds } from "../../lib/clippingApi";
import { cleanForVoice, composeStory, splitComposed } from "../../../supabase/functions/_shared/clipping/storyClean.js";
import RedditInputs from "../clipping/RedditInputs";
import RedditCard, { DocCard } from "../clipping/RedditCard";
import { trackCreate } from "./useCatalog";
import { kitBrand } from "../../lib/clipStudio";
import { ShowcaseVideo } from "../clipping/ui";
import { CaptionSample, PopIn } from "../clipping/media";
import VoicePicker from "../clipping/VoicePicker";
import { prizeUsed } from "../../lib/wheel";
import { SPOKEN_WPS } from "../../../supabase/functions/_shared/clipping/redditWrite.js";
import { KEEP_LINE } from "../../lib/storageKeep";
import { pollWhileVisible } from "../../lib/visiblePoll";

/**
 * CLIPPING STUDIO inside the shared prompt bar (owner 2026-12-07): the same bar, different contents.
 *   streamer templates: an upload drop zone (+ "what moments should I look for?"), then the facecam box on a preview
 *                       frame (drag / resize), the best moments to pick from, and Make
 *   story templates   : a text box for the story (or drop a PDF / Word / text file)
 * Options (the same "Options · …" chip): only what fits the template. The live price is on the button.
 * prefill: { options, story } from a Maestro card (CLIPPING_JOB).
 * bare (the Clipping generate page): no Make button and no inner scroll; the page's Summary shows the price (onState) and
 * presses Make through the ref: ref.make(), ref.takeFile(file).
 */
const busyStatus = (s) => s === "queued" || s === "running";
const ACCEPT_VIDEO = CLIP_UPLOAD.exts.map((e) => `.${e}`).join(",");
const ACCEPT_DOC = ".pdf,.docx,.txt,.md";
// (owner 2026-12-11, PRIVACY) the draft and "Your videos" are kept per ACCOUNT (and wiped on sign out / another account,
// lib/accountStorage.js): never shown to someone else on the same browser
const key = (t, uid) => `zyvo:clipping:${uid ?? "guest"}:${t}`;

const ClippingPanelInner = forwardRef(function ClippingPanel({ style, prefill = null, bare = false, onState, brand = null, prize = null }, ref) {
  const auth = useAuth() ?? {};
  // the laptop renderer (local test / ?mock=1) needs no account
  const user = auth.user ?? (LOCAL ? { id: "local" } : null);
  const t = style;
  const streamer = t.kind === "streamer";
  const has = (o) => t.options.includes(o);
  const saved = useMemo(() => { try { return JSON.parse(sessionStorage.getItem(key(t.id, user?.id)) ?? "null"); } catch { return null; } }, [t.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [o, setO] = useState(() => {
    const d = defaultClipOptions(t), v = { ...d, ...(saved?.options ?? {}), ...(prefill?.options ?? {}) };
    return clipLengthsFor(t).includes(Number(v.length)) ? v : { ...v, length: d.length };
  });
  // a WON PRIZE (rewards wheel): the video is the prize's length and free; the server checks and takes it at start
  useEffect(() => { if (prize?.length && o.length !== prize.length) setO((v) => ({ ...v, length: prize.length })); }, [prize?.length, o.length]);
  const [bgUp, setBgUp] = useState(null);         // the user's own background: { name, progress }
  const [avatarUrl, setAvatarUrl] = useState(null); // a local preview of the user's avatar picture
  const [story, setStory] = useState(prefill?.story ?? saved?.story ?? "");
  // Reddit Story (round 6): Title + story or answers kept apart; the renderer gets them composed (title on line 1)
  const isReddit = t.id === "clipping-reddit";
  // round 7: Document Story shares Reddit Story's inputs (title, write it for me, own voice, cleaning)
  const isDoc = t.id === "clipping-document", isV2 = isReddit || isDoc;
  const [rd, setRdState] = useState(() => (prefill?.story != null ? splitComposed(prefill.story, o.redditMode) : saved?.reddit ?? splitComposed(saved?.story ?? "", saved?.options?.redditMode)));
  const setRd = (patch) => setRdState((x) => ({ ...x, ...patch }));
  const [voiceUp, setVoiceUp] = useState(null);   // the user's voiceover while it uploads: { name, progress }
  const [more, setMore] = useState(false);
  const [error, setError] = useState(null);
  const [buy, setBuy] = useState(null);
  const [signIn, setSignIn] = useState(false);
  const [price, setPrice] = useState(null);
  const [upload, setUpload] = useState(null);     // { name, progress, uploadId, seconds }
  const [analysis, setAnalysis] = useState(null); // the analyze job
  const [box, setBox] = useState(null);
  const [picked, setPicked] = useState([]);       // moment indexes
  const [start, setStart] = useState(0);
  const [jobs, setJobs] = useState(() => saved?.jobs ?? []); // render jobs (objects from the API)
  // (owner 2026-12-09) the video just made: the generate page shows it big (progress, then the video) in the preview's place
  const [focusId, setFocusId] = useState(() => saved?.focus ?? null);
  const [shortening, setShortening] = useState(false);
  const [sending, setSending] = useState(false);
  const [docBusy, setDocBusy] = useState(false);
  const fileIn = useRef(null), docIn = useRef(null);
  const set = (patch) => setO((x) => ({ ...x, ...patch }));

  useEffect(() => { try { sessionStorage.setItem(key(t.id, user?.id), JSON.stringify({ options: o, story, reddit: isV2 ? rd : undefined, jobs: jobs.slice(0, 6), focus: focusId })); } catch { /* private mode */ } }, [t.id, o, story, rd, jobs, focusId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (user) clipCall("price").then(setPrice).catch(() => setPrice(null)); }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const fail = (e) => { setError(e.message); setBuy(e.buy ?? null); };

  // ------------------------------------------------------------ polling (analysis + renders)
  const poll = useCallback(async () => {
    if (analysis && busyStatus(analysis.status)) {
      try {
        const { job } = await clipCall("status", { id: analysis.id });
        if (job) {
          setAnalysis(job);
          if (job.status === "done") {
            setBox(job.result?.box ?? null);
            if (job.result?.moments?.length) setPicked([0]);
          }
        }
      } catch { /* try again next tick */ }
    }
    const live = jobs.filter((j) => busyStatus(j.status));
    if (live.length) {
      const fresh = await Promise.all(live.map((j) => clipCall("status", { id: j.id }).then((r) => r.job).catch(() => j)));
      setJobs((all) => all.map((j) => fresh.find((f) => f?.id === j.id) ?? j));
    }
  }, [analysis, jobs]);
  useEffect(() => {
    const active = (analysis && busyStatus(analysis.status)) || jobs.some((j) => busyStatus(j.status));
    if (!active) return undefined;
    return pollWhileVisible(poll, 5000, { immediate: false }); // every 5 s, paused while hidden (lib/visiblePoll.js)
  }, [analysis, jobs, poll]);

  // ------------------------------------------------------------ upload + analysis
  const analyze = async (uploadId, findMoments) => {
    try {
      const { job } = await clipCall("analyze", { uploadId, findMoments, length: o.length, hint: o.moments });
      setAnalysis(job);
      if (findMoments) trackCreate("clipping_moments", { style: t.id });
    } catch (e) { fail(e); }
  };
  const takeVideo = async (file) => {
    setError(null); setBuy(null);
    if (!user) { setSignIn(true); return; }
    try {
      checkFile(file, "video");
      const seconds = await videoSeconds(file);
      if (seconds != null && seconds > CLIP_UPLOAD.maxSeconds + 1) { setError("That video is too long (up to 30 minutes)."); return; }
      setUpload({ name: file.name, progress: 0, uploadId: null, seconds }); setAnalysis(null); setBox(null); setPicked([]); setStart(0);
      const { uploadId } = await uploadClipFile(file, (p) => setUpload((u) => (u ? { ...u, progress: p } : u)));
      setUpload((u) => ({ ...u, progress: 1, uploadId }));
      trackCreate("clipping_uploaded", { style: t.id, seconds: Math.round(seconds ?? 0) });
      await analyze(uploadId, o.findMoments && (seconds ?? 0) > o.length + 5);
    } catch (e) { setUpload(null); fail(e); }
  };
  const takeDoc = async (file) => {
    setError(null);
    if (!user) { setSignIn(true); return; }
    try {
      checkFile(file, "doc");
      setDocBusy(true);
      let text;
      if (/\.(txt|md)$/i.test(file.name)) text = (await file.text()).slice(0, CLIP_STORY_MAX);
      else {
        const { uploadId } = await uploadClipFile(file);
        const r = await clipCall("doctext", { uploadId });
        if (!r.text?.trim()) { setError("We couldn't read any text in that file. Paste the text instead."); return; }
        text = r.text.slice(0, CLIP_STORY_MAX);
      }
      if (!isV2) { setStory(text); return; }
      const lines = text.replace(/\r/g, "").trim().split("\n");
      const first = (lines[0] ?? "").trim();
      if (!rd.title.trim() && first.length > 0 && first.length <= 120 && lines.length > 1) setRd({ title: first, body: lines.slice(1).join("\n").trim() });
      else setRd({ body: text.trim() });
      set({ docName: file.name.slice(0, 80) });
    } catch (e) { fail(e); } finally { setDocBusy(false); }
  };
  // Reddit Story: the user's own background video (looped + cropped to 9:16 by the renderer) and avatar picture
  const takeBg = async (file) => {
    setError(null);
    if (!user) { setSignIn(true); return; }
    try {
      checkFile(file, "video");
      setBgUp({ name: file.name, progress: 0 });
      const { uploadId } = await uploadClipFile(file, (p) => setBgUp((u) => (u ? { ...u, progress: p } : u)));
      setBgUp(null);
      set({ gameplay: "upload", bgUpload: uploadId, bgName: file.name });
    } catch (e) { setBgUp(null); fail(e); }
  };
  const takeAvatar = async (file) => {
    setError(null);
    if (!user) { setSignIn(true); return; }
    try {
      checkFile(file, "media");
      setAvatarUrl(URL.createObjectURL(file));
      const { uploadId } = await uploadClipFile(file);
      set({ avatarUpload: uploadId });
    } catch (e) { setAvatarUrl(null); set({ avatarUpload: null }); fail(e); }
  };
  // "Use my own voice": the video is as long as the recording (the smallest length that holds it)
  const takeVoice = async (file) => {
    setError(null);
    if (!user) { setSignIn(true); return; }
    try {
      checkFile(file, "audio");
      const seconds = await audioSeconds(file);
      if (seconds != null && seconds > CLIP_AUDIO.maxSeconds + 1) { setError("That voiceover is too long (up to 5 minutes)."); return; }
      setVoiceUp({ name: file.name, progress: 0 });
      const { uploadId } = await uploadClipFile(file, (p) => setVoiceUp((u) => (u ? { ...u, progress: p } : u)));
      const fit = seconds ? REDDIT_LENGTHS.find((l) => l >= seconds + 0.5) ?? REDDIT_LENGTHS.at(-1) : o.length;
      set({ voiceUpload: uploadId, voiceName: file.name, voiceSeconds: seconds, length: fit });
    } catch (e) { fail(e); } finally { setVoiceUp(null); }
  };
  const onDrop = (e) => {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    if (streamer) takeVideo(f); else takeDoc(f);
  };

  // ------------------------------------------------------------ what Make will send
  const result = analysis?.status === "done" ? analysis.result : null;
  const moments = result?.moments ?? [];
  const pieces = streamer
    ? (moments.length ? picked.map((i) => moments[i]).filter(Boolean).map((m) => ({ start: m.start, seconds: Math.min(o.length, m.end - m.start), title: m.title })) : [{ start, seconds: o.length }])
    : [{}];
  const each = prize ? 0 : clipPriceFor(t.id, o.length, price?.prices, price?.storyPrices);
  const total = each * pieces.length;
  const ask = isReddit && o.redditMode === "ask";
  const redditText = isV2 ? composeStory({ mode: ask ? "ask" : "story", title: rd.title, body: rd.body, answers: rd.answers }) : "";
  const redditMissing = !isV2 ? null : !rd.title.trim() ? "Add a title first: it's the start card and is read out first."
    : o.voiceUpload ? null : ask ? (!(rd.answers ?? []).some((a) => a.trim()) ? "Add at least one answer." : null) : rd.body.trim().length < 20 ? "Write a little more: the story needs at least a sentence." : null;
  const ready = streamer ? Boolean(upload?.uploadId && result && (t.id !== "clipping-cutout" || box) && pieces.length) : isV2 ? !redditMissing : story.trim().length >= 20;
  const running = jobs.some((j) => busyStatus(j.status));
  // (owner 2026-12-09) a story is never cut off: about how long it reads out, and the length that would hold it
  const secondsOf = (text) => Math.round(cleanForVoice(text, { clean: o.cleanLanguage !== false }).split(/\s+/).filter(Boolean).length / SPOKEN_WPS);
  const estSec = isV2 && !o.voiceUpload && !redditMissing ? secondsOf(redditText) : 0;
  const tooLong = estSec > o.length;
  const fitLen = tooLong ? clipLengthsFor(t).find((l) => l >= estSec) ?? null : null;
  const fitPrice = fitLen ? clipPriceFor(t.id, fitLen, price?.prices, price?.storyPrices) : null;
  const shorten = async () => {
    if (!user) { setSignIn(true); return null; }
    setError(null); setBuy(null); setShortening(true);
    try {
      const r = await clipCall("shorten", { mode: ask ? "ask" : isDoc ? "doc" : "story", title: rd.title, body: rd.body, answers: rd.answers, seconds: o.length });
      const next = ask ? { answers: r.answers } : { body: r.body };
      setRd(next);
      return composeStory({ mode: ask ? "ask" : "story", title: rd.title, body: next.body ?? rd.body, answers: next.answers ?? rd.answers });
    } catch (e) { fail(e); return null; } finally { setShortening(false); }
  };

  const make = async () => {
    setError(null); setBuy(null);
    if (!user) { setSignIn(true); return; }
    if (streamer && !upload?.uploadId) { setError("Upload your clip first."); return; }
    if (streamer && !result) { setError("We're still looking at your clip, one moment."); return; }
    if (t.id === "clipping-cutout" && !box) { setError("Draw the box around your webcam first."); return; }
    if (isV2 && redditMissing) { setError(redditMissing); return; }
    if (!streamer && !isV2 && story.trim().length < 20) { setError("Write a little more: the story needs at least a sentence."); return; }
    let text = isV2 ? redditText : story.trim();
    if (isV2 && tooLong) {
      // a prize video has one length: shorten it for them; otherwise they choose (a longer length or Shorten to fit)
      if (!prize) { setError(`Your story is about ${estSec} s, longer than ${secText(o.length)}. Pick a longer length, or press Shorten to fit.`); return; }
      text = await shorten();
      if (!text) return;
      if (secondsOf(text) > o.length) { setError("It's still a little long. Press Shorten to fit once more, or cut a few lines yourself."); return; }
    }
    setSending(true);
    try {
      const made = [];
      for (const p of pieces) {
        const body = streamer
          ? { template: t.id, options: o, uploadId: upload.uploadId, analyzeId: analysis.id, box, start: p.start, seconds: p.seconds }
          : { template: t.id, options: isV2 && brand ? { ...o, brand: kitBrand(brand) } : o, story: { text } };
        if (prize && !streamer && !made.length) body.prizeId = prize.id;
        const r = await clipCall("render", body);
        made.push({ ...r.job, title: p.title ?? null });
      }
      setJobs((all) => [...made, ...all]);
      setFocusId(made[0]?.id ?? null);
      trackCreate("clipping_render", { style: t.id, length: o.length, count: made.length, prize: prize ? 1 : 0 });
      if (prize) prizeUsed();
      clipCall("price").then(setPrice).catch(() => {});
    } catch (e) { fail(e); } finally { setSending(false); }
  };

  const makeRef = useRef(make); makeRef.current = make;
  useImperativeHandle(ref, () => ({ make: () => makeRef.current(), takeFile: (f) => (streamer ? takeVideo(f) : takeDoc(f)), clearFocus: () => setFocusId(null) }));
  // (r8) + the options the page's example video follows (mode, card, layout, background) and whether it's the user's own voice
  const focus = focusId ? jobs.find((j) => j.id === focusId) ?? null : null;
  useEffect(() => { onState?.({ focus, shortening, prize: !!prize, each, total, count: pieces.length, length: o.length, ready, sending, running, kind: t.kind, captions: o.captions, local: !!price?.local, ownVoice: Boolean(o.voiceUpload), opts: { redditMode: o.redditMode, cardStyle: o.cardStyle, docLayout: o.docLayout, gameplay: o.gameplay } }); }, [each, total, pieces.length, o.length, ready, sending, running, o.captions, price?.local, o.voiceUpload, o.redditMode, o.cardStyle, o.docLayout, o.gameplay, prize, focus, shortening]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ the bar's contents
  const summary = [has("redditMode") ? REDDIT_MODES.find((m) => m.id === o.redditMode)?.label : null, lenLabel(o.length), o.captions ? CAPTION_STYLES.find((c) => c.id === o.captionStyle)?.label : "No captions", o.gameplay === "own" ? "Clip gameplay" : o.gameplay === "random" ? "Random gameplay" : o.gameplay === "upload" ? "Your background" : GAMEPLAY.find((g) => g.id === o.gameplay)?.label].filter(Boolean).join(" · ");
  const askMode = has("redditMode") && o.redditMode === "ask";
  const spokenWords = isV2 && !o.voiceUpload ? cleanForVoice(redditText, { clean: o.cleanLanguage !== false }).split(/\s+/).filter(Boolean).length : 0;
  const tooLongBox = tooLong && (
    <div className="mt-2 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] p-3" role="status" data-testid="clip-too-long">
      <p className="text-[13.5px] leading-5 text-amber-100">
        {prize ? `Your story is about ${estSec} s. Your prize video is ${secText(o.length)}, so shorten it to fit (Create does it for you).`
          : fitLen ? `Your story is about ${estSec} s. Pick ${secText(fitLen)}, or shorten it to fit ${secText(o.length)}.`
          : `Your story is about ${estSec} s, longer than the longest video. Shorten it to fit ${secText(o.length)}.`}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {!prize && fitLen && <button type="button" onClick={() => { set({ length: fitLen }); setError(null); }} className="h-9 rounded-[10px] bg-white px-3 text-[13px] font-semibold text-black hover:bg-white/90" data-testid="clip-use-longer">Use {secText(fitLen)}{fitPrice ? ` (${fitPrice} credits)` : ""}</button>}
        <button type="button" onClick={() => shorten()} disabled={shortening || sending} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-white/[0.1] px-3 text-[13px] font-semibold text-white hover:bg-white/[0.16] disabled:opacity-60" data-testid="clip-shorten">
          {shortening ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{shortening ? "Shortening…" : "Shorten to fit"}
        </button>
      </div>
      <p className="mt-1.5 text-[11.5px] text-white/45">Shortening is free and keeps your ending. We never cut a story off.</p>
    </div>
  );
  return (
    <div className={bare ? "" : "mt-2 max-h-[52vh] overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]"} data-testid="clipping-panel">
      {streamer ? (
        <>
          {!upload ? (
            <button type="button" onClick={() => fileIn.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}
              className="flex w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-white/15 bg-black/20 px-4 py-6 text-center hover:border-lime-300/50" data-testid="clip-dropzone">
              <Upload className="h-6 w-6 text-lime-300" />
              <span className="text-[15px] font-bold text-white">Drop your stream clip here</span>
              <span className="text-[12px] text-white/55">mp4, mov or webm · up to 1 GB / 30 min · your own file (no links)</span>
            </button>
          ) : (
            <UploadRow upload={upload} analysis={analysis} onRemove={() => { setUpload(null); setAnalysis(null); setBox(null); }} />
          )}
          <input ref={fileIn} type="file" accept={ACCEPT_VIDEO} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) takeVideo(f); }} />
          {has("findMoments") && o.findMoments && (
            <input value={o.moments} maxLength={200} onChange={(e) => set({ moments: e.target.value })} placeholder="What moments should I look for? (optional, e.g. funny reactions)"
              className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[14px] text-white placeholder:text-white/40 focus:border-lime-300/40 focus:outline-none" data-testid="clip-moments-hint" />
          )}
          {result && (
            <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <FacecamEditor result={result} previewUrl={analysis.preview_url} box={box} onBox={setBox} label={t.id === "clipping-split" ? "Your webcam (kept in view on top)" : "Your webcam (this part gets cut out)"} />
              <div className="min-w-0">
                {moments.length ? (
                  <MomentList moments={moments} picked={picked} onPick={setPicked} length={o.length} />
                ) : (
                  <div className="rounded-xl bg-white/[0.04] p-3 text-[13px] text-white/75">
                    <p>{result.duration > o.length + 1 ? `Your clip is ${fmtTime(result.duration)} long. We use ${o.length} s of it.` : `Your whole clip is used (${Math.round(result.duration)} s).`}</p>
                    {result.duration > o.length + 1 && (
                      <label className="mt-2 flex items-center gap-2">Start at
                        <input type="range" min={0} max={Math.max(0, Math.floor(result.duration - o.length))} value={start} onChange={(e) => setStart(Number(e.target.value))} className="flex-1 accent-lime-300" />
                        <span className="w-12 text-right tabular-nums">{fmtTime(start)}</span>
                      </label>
                    )}
                    {has("findMoments") && result.duration > o.length + 5 && !analysis.params?.findMoments && (
                      <button type="button" onClick={() => { set({ findMoments: true }); analyze(upload.uploadId, true); }} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 py-1.5 text-[12px] font-semibold text-lime-200 hover:bg-white/[0.14]" data-testid="clip-find-moments">
                        <Sparkles className="h-3.5 w-3.5" />Find the best moments{price?.prices?.moments ? ` · ${price.prices.moments} credits` : ""}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : isV2 ? (
        <div onDragOver={isDoc ? (e) => e.preventDefault() : undefined} onDrop={isDoc ? onDrop : undefined}>
          <RedditInputs kind={isDoc ? "doc" : "reddit"} onDoc={takeDoc} docBusy={docBusy} o={o} set={set} rd={rd} setRd={setRd} onVoice={takeVoice} voiceUp={voiceUp} onError={(m) => { setError(m); setBuy(null); }} needUser={() => { if (!user) { setSignIn(true); return false; } return true; }} />
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[12px] text-white/55">
            {!o.voiceUpload && <span data-testid="reddit-readout">{spokenWords ? `${spokenWords} words · about ${Math.round(spokenWords / SPOKEN_WPS)} s read out · your video is ${secText(o.length)}` : askMode ? "The question is read first, then each answer with a big 1., 2., 3." : isDoc ? "The title is read first, then your text." : "The title is read first, then the story."}</span>}
            <label className="inline-flex items-center gap-1.5 font-semibold text-white/75" title="Swaps swear words for TikTok-safe ones (the card and the voice)">
              <input type="checkbox" checked={o.cleanLanguage !== false} onChange={(e) => set({ cleanLanguage: e.target.checked })} className="accent-lime-300" data-testid="reddit-clean" />Clean language
            </label>
          </div>
          {tooLongBox}
        </div>
      ) : (
        <div onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
          <textarea value={story} rows={4} maxLength={CLIP_STORY_MAX} onChange={(e) => setStory(e.target.value)} placeholder={askMode ? "What's the best advice you ever got?\nThe first answer, on its own line.\nThe second answer.\nThe third answer." : t.hook}
            className="min-h-[96px] w-full resize-y rounded-xl border border-white/10 bg-black/25 p-3 text-[15px] leading-6 text-white placeholder:text-white/45 focus:border-lime-300/40 focus:outline-none" data-testid="clip-story" />
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-white/55">
            <button type="button" onClick={() => docIn.current?.click()} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 font-semibold text-white/80 hover:border-white/30" data-testid="clip-doc">
              {docBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}{t.id === "clipping-document" ? "Drop or pick a PDF / Word / text file" : "Or pick a text file"}
            </button>
            <span>{story.trim() ? `${story.trim().split(/\s+/).length} words · about ${Math.round(story.trim().split(/\s+/).length / 2.6)} s read out (we stop at ${o.length} s)` : askMode ? "The question on the first line, then one answer per line (read one by one: 1., 2., 3.)." : t.id === "clipping-reddit" ? "Title on the first line, the story below." : "Paste text, or drop a file here."}</span>
          </div>
          <input ref={docIn} type="file" accept={ACCEPT_DOC} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) takeDoc(f); }} />
        </div>
      )}

      {more && <ClipOptions t={t} o={o} set={set} has={has} price={price} takeBg={takeBg} bgUp={bgUp} takeAvatar={takeAvatar} avatarUrl={avatarUrl} clearAvatar={() => { setAvatarUrl(null); set({ avatarUpload: null }); }} title={rd.title} prize={prize} />}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className={`inline-flex h-10 min-w-0 max-w-full items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium shadow-[0_1px_2px_rgba(0,0,0,.25)] transition active:scale-[.97] ${more ? "border-white/45 bg-white/[0.16] text-white" : "border-white/[0.13] bg-white/[0.07] text-white/85 hover:border-white/30 hover:bg-white/[0.12] hover:text-white"}`} data-testid="clip-options">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-white/70" /><span className="shrink-0">{more ? "Hide options" : "Options"}</span><span className="min-w-0 truncate text-white/55">· {summary}</span><ChevronDown className={`h-4 w-4 shrink-0 text-white/60 transition-transform duration-200 ${more ? "rotate-180" : ""}`} />
        </button>
        <div className="ml-auto flex items-center gap-3">
          {price?.local && !bare && <span className="text-[12px] text-amber-200/80">Local test: not charged</span>}
          {!bare && <button type="button" onClick={make} disabled={sending || running || (streamer && !ready)} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-[14px] font-bold text-[#11150D] shadow-[0_0_24px_rgba(190,242,100,.25)] transition hover:bg-lime-200 active:scale-[.98] disabled:opacity-60" data-testid="clip-make">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {sending ? "Starting…" : `${pieces.length > 1 ? `Make ${pieces.length} videos` : "Make video"} · ${total} credits`}
          </button>}
        </div>
      </div>
      {error && (buy ? <LimitNotice text={error} upgradeUrl={buy} /> : <p className="mt-2 px-1 text-[13px] text-rose-300" role="alert">{error}</p>)}
      {jobs.length > 0 && <ClipJobs jobs={jobs} onClear={() => setJobs((all) => all.filter((j) => busyStatus(j.status)))} />}
      {signIn && <SignUpOffer where="studio" returnTo={typeof window !== "undefined" ? window.location.pathname : "/create"} onClose={() => setSignIn(false)} />}
    </div>
  );
});
// (owner 2026-12-11, PRIVACY) drawn once the sign-in is known, one instance per account: the draft it restores and saves
// is always this account's (a reload never saves an empty draft over it, another account never sees it)
const ClippingPanel = forwardRef(function ClippingPanelForAccount(props, ref) {
  const auth = useAuth() ?? {};
  if (auth.loading) return null;
  return <ClippingPanelInner key={auth.user?.id ?? "guest"} ref={ref} {...props} />;
});
export default ClippingPanel;

function UploadRow({ upload, analysis, onRemove }) {
  const status = upload.progress < 1 ? `Uploading… ${Math.round(upload.progress * 100)}%`
    : !analysis ? "Starting…"
    : analysis.status === "failed" ? `We couldn't read this clip: ${analysis.error ?? "unknown error"}`
    : busyStatus(analysis.status) ? (analysis.params?.findMoments ? "Finding your webcam and the best moments…" : "Finding your webcam…")
    : analysis.result?.box ? "Found your webcam. Check the box below." : "We couldn't find a face: draw the box around your webcam below.";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/25 p-2.5" data-testid="clip-upload-row">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-white">{upload.name}{upload.seconds ? <span className="font-normal text-white/50"> · {fmtTime(upload.seconds)}</span> : null}</p>
        <p className="text-[12px] text-white/60">{status}</p>
        {upload.progress < 1 && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-lime-300 transition-[width]" style={{ width: `${Math.round(upload.progress * 100)}%` }} /></div>}
      </div>
      {(upload.progress < 1 || busyStatus(analysis?.status)) && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-white/60" />}
      <button type="button" onClick={onRemove} className="rounded-full p-1 text-white/50 hover:text-white" aria-label="Remove the clip"><X className="h-4 w-4" /></button>
    </div>
  );
}

/** the facecam box on the preview frame: drag to move, the corner handle to resize (mouse and touch) */
function FacecamEditor({ result, previewUrl, box, onBox, label }) {
  const wrap = useRef(null);
  const W = result.width, H = result.height;
  const b = box ?? { x: Math.round(W * 0.62), y: Math.round(H * 0.58), w: Math.round(W * 0.34), h: Math.round(H * 0.38) };
  const drag = (mode) => (e) => {
    e.preventDefault(); e.stopPropagation();
    const r = wrap.current.getBoundingClientRect();
    const sx = W / r.width, sy = H / r.height;
    const x0 = e.clientX, y0 = e.clientY, start = { ...b };
    const move = (ev) => {
      const dx = (ev.clientX - x0) * sx, dy = (ev.clientY - y0) * sy;
      let n;
      if (mode === "move") n = { ...start, x: Math.max(0, Math.min(W - start.w, start.x + dx)), y: Math.max(0, Math.min(H - start.h, start.y + dy)) };
      else n = { ...start, w: Math.max(W * 0.06, Math.min(W - start.x, start.w + dx)), h: Math.max(H * 0.06, Math.min(H - start.y, start.h + dy)) };
      onBox({ x: Math.round(n.x), y: Math.round(n.y), w: Math.round(n.w), h: Math.round(n.h) });
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const pct = (v, of) => `${(v / of) * 100}%`;
  return (
    <div className="min-w-0" data-testid="clip-facecam">
      <p className="mb-1 text-[12px] font-semibold text-white/70">{label} {!box && <button type="button" onClick={() => onBox(b)} className="ml-1 text-lime-300 underline">Place a box</button>}</p>
      <div ref={wrap} className="relative w-full touch-none select-none overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${W} / ${H}` }}>
        {previewUrl && <img src={previewUrl} alt="A frame of your clip" className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
        {box && (
          <div onPointerDown={drag("move")} className="absolute cursor-move rounded-md border-2 border-lime-300 bg-lime-300/10 shadow-[0_0_0_9999px_rgba(0,0,0,.45)]"
            style={{ left: pct(b.x, W), top: pct(b.y, H), width: pct(b.w, W), height: pct(b.h, H) }}>
            <span onPointerDown={drag("size")} className="absolute -bottom-2 -right-2 h-5 w-5 cursor-nwse-resize rounded-full border-2 border-[#11150D] bg-lime-300" aria-label="Resize" />
          </div>
        )}
      </div>
      <p className="mt-1 text-[11px] text-white/45">Drag the box to move it, the dot to resize.</p>
    </div>
  );
}

function MomentList({ moments, picked, onPick, length }) {
  const toggle = (i) => onPick(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].sort((a, b) => a - b));
  return (
    <div data-testid="clip-moments">
      <p className="mb-1 text-[12px] font-semibold text-white/70">Best moments · pick the ones to make ({length} s each)</p>
      <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
        {moments.map((m, i) => (
          <button key={`${m.start}-${i}`} type="button" onClick={() => toggle(i)} className={`flex w-full items-start gap-2 rounded-xl border p-2 text-left ${picked.includes(i) ? "border-lime-300/50 bg-lime-300/[0.07]" : "border-white/10 bg-white/[0.03] hover:border-white/25"}`}>
            <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${picked.includes(i) ? "border-lime-300 bg-lime-300 text-[#11150D]" : "border-white/30"}`}>{picked.includes(i) && <Check className="h-3 w-3" />}</span>
            <span className="min-w-0">
              <span className="block text-[13px] font-bold text-white">{m.title}</span>
              <span className="block text-[11.5px] text-white/55">{fmtTime(m.start)}–{fmtTime(m.end)} · {m.reason}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** (r8) each caption style as a short animated sample */
function CaptionPicker({ value, onPick }) {
  return (
    <div className="grid w-full grid-cols-4 gap-2" role="radiogroup" aria-label="Caption style" data-testid="clip-caption-styles">
      {CAPTION_STYLES.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} onClick={() => onPick(c.id)} title={c.hint}
          className={`overflow-hidden rounded-xl border text-left transition active:scale-[.98] ${value === c.id ? "border-lime-300 ring-2 ring-lime-300/40" : "border-white/10 hover:border-white/30"}`} data-testid={`clip-caption-${c.id}`}>
          <CaptionSample style={c.id} className="h-[58px] w-full" />
          <span className="block truncate px-1.5 py-1 text-[11px] font-semibold text-white/80">{c.label}</span>
        </button>
      ))}
    </div>
  );
}

function Chips({ label, items, value, onPick }) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label}>
      <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-white/55">{label}</span>
      {items.map((it) => (
        <button key={it.id} type="button" onClick={() => onPick(it.id)} aria-pressed={it.id === value} title={it.hint ?? ""} className={`rounded-lg px-2 py-1 text-[12px] font-semibold ${it.id === value ? "bg-white text-black" : "bg-white/[0.06] text-white/80 hover:bg-white/[0.12]"}`}>{it.label}</button>
      ))}
    </div>
  );
}

const lenLabel = (l) => (l >= 120 ? `${l / 60} min` : `${l}s`);
const secText = (l) => (l >= 120 ? `${l / 60} min` : `${l} s`);

function ClipOptions({ t, o, set, has, price, takeBg, bgUp, takeAvatar, avatarUrl, clearAvatar, title, prize = null }) {
  const lengths = (prize ? [prize.length] : clipLengthsFor(t)).map((l) => { const c = clipPriceFor(t.id, l, price?.prices, price?.storyPrices); return { id: l, label: lenLabel(l), hint: prize ? "Prize · Free" : c ? `${c} credits` : "" }; });
  const reddit = has("redditMode"), docV2 = has("docLayout");
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-white/10 bg-black/25 p-3" data-testid="clip-options-panel">
      <Chips label="Length" items={lengths} value={o.length} onPick={(v) => set({ length: v })} />
      {reddit && <CardOptions o={o} set={set} title={title} takeAvatar={takeAvatar} avatarUrl={avatarUrl} clearAvatar={clearAvatar} />}
      {docV2 && <DocCardOptions o={o} set={set} title={title} />}
      {has("gameplay") && <BackgroundPicker t={t} o={o} set={set} takeBg={reddit || docV2 ? takeBg : null} bgUp={bgUp} />}
      {has("captions") && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-white/80"><input type="checkbox" checked={o.captions} onChange={(e) => set({ captions: e.target.checked })} className="accent-lime-300" />Captions</label>
          {o.captions && <CaptionPicker value={o.captionStyle} onPick={(v) => set({ captionStyle: v })} />}
        </div>
      )}
      {has("nameTag") && (
        <label className="flex items-center gap-2 text-[12px] text-white/75">Name tag
          <input value={o.nameTag} maxLength={40} onChange={(e) => set({ nameTag: e.target.value })} placeholder="youtube.com/@name (optional)" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[13px] text-white placeholder:text-white/35 focus:outline-none" />
        </label>
      )}
      {has("cutoutPosition") && <Chips label="You at" items={CUTOUT_POSITIONS} value={o.cutoutPosition} onPick={(v) => set({ cutoutPosition: v })} />}
      {has("splitRatio") && <Chips label="Split" items={SPLIT_RATIOS} value={o.splitRatio} onPick={(v) => set({ splitRatio: v })} />}
      {/* (owner 2026-12-15) Studio voices (Gemini) only when clipping-api says this account may use them */}
      {has("voice") && <VoicePicker value={o.voice} onChange={(voice) => set({ voice })} extra={price?.geminiVoices ? geminiStoryVoices(t.id) : []} />}
      {has("gameVolume") && (
        <label className="flex items-center gap-2 text-[12px] text-white/75">Gameplay sound
          <input type="range" min={0} max={40} step={5} value={o.gameVolume} onChange={(e) => set({ gameVolume: Number(e.target.value) })} className="w-36 accent-lime-300" />
          <span className="w-10 tabular-nums">{o.gameVolume ? `${o.gameVolume}%` : "Off"}</span>
        </label>
      )}
      {has("findMoments") && (
        <label className="flex items-center gap-1.5 text-[12px] font-semibold text-white/80">
          <input type="checkbox" checked={o.findMoments} onChange={(e) => set({ findMoments: e.target.checked })} className="accent-lime-300" />
          Find best moments (long uploads){price?.prices?.moments ? <span className="font-normal text-white/50"> · {price.prices.moments} credits</span> : null}
        </label>
      )}
    </div>
  );
}

/** the start card (owner 2026-12-09): the look, the avatar (20 of ours, Random, or your own picture), the name, and a
 *  live preview that follows the title as it is typed */
function CardOptions({ o, set, title, takeAvatar, avatarUrl, clearAvatar }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,15rem)]" data-testid="clip-poster">
      <div className="min-w-0 space-y-2.5">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-white/55">Start card</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Start card" data-testid="clip-card-styles">
            {REDDIT_CARD_STYLES.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={(o.cardStyle ?? "modern") === c.id} onClick={() => set({ cardStyle: c.id })} title={c.hint}
                className={`overflow-hidden rounded-xl border text-left transition active:scale-[.98] ${(o.cardStyle ?? "modern") === c.id ? "border-lime-300 ring-2 ring-lime-300/40" : "border-white/10 hover:border-white/30"}`} data-testid={`clip-card-${c.id}`}>
                <span className="relative block h-[92px] overflow-hidden bg-[url('/clipping/gameplay/first-person-parkour.jpg')] bg-cover bg-center">
                  <PopIn every={2600} replayKey={c.id} className="absolute inset-x-2 top-2.5"><span className="pointer-events-none block origin-top-left scale-[.62]" style={{ width: "161%" }}><RedditCard title={title || "AITA for eating my roommate's labelled egg?"} user={o.username} style={c.id} avatar={o.avatar} avatarUrl={avatarUrl} clean={o.cleanLanguage !== false} /></span></PopIn>
                </span>
                <span className="block px-2 py-1 text-[11.5px] font-semibold text-white/85">{c.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-white/55">Name</span>
          <input value={o.username ?? ""} maxLength={24} onChange={(e) => set({ username: e.target.value })} placeholder={REDDIT_DEFAULT_USER} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[13px] text-white placeholder:text-white/35 focus:outline-none" aria-label="Username on the card" data-testid="clip-username" />
        </div>
        <div className={o.cardStyle === "classic" ? "opacity-50" : ""}>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-white/55">Avatar{o.cardStyle === "classic" ? " (the modern card shows it)" : ""}</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Avatar" data-testid="clip-avatars">
            <button type="button" onClick={() => { clearAvatar(); set({ avatar: "random" }); }} aria-pressed={!avatarUrl && o.avatar === "random"} title="A different one each video"
              className={`grid h-9 w-9 place-items-center rounded-full border text-[10px] font-bold ${!avatarUrl && o.avatar === "random" ? "border-lime-300 bg-lime-300/15 text-lime-200" : "border-white/15 text-white/70 hover:border-white/35"}`}><Shuffle className="h-3.5 w-3.5" /></button>
            {REDDIT_AVATARS.map((a) => (
              <button key={a.id} type="button" onClick={() => { clearAvatar(); set({ avatar: a.id }); }} aria-pressed={!avatarUrl && o.avatar === a.id} title={a.label}
                className={`h-9 w-9 overflow-hidden rounded-full border-2 transition ${!avatarUrl && o.avatar === a.id ? "border-lime-300" : "border-transparent hover:border-white/40"}`}><img src={a.file} alt={a.label} className="h-full w-full" loading="lazy" /></button>
            ))}
            <label className={`relative grid h-9 w-9 cursor-pointer place-items-center overflow-hidden rounded-full border ${avatarUrl ? "border-2 border-lime-300" : "border-dashed border-white/30 hover:border-white/60"}`} title="Upload your own picture">
              {avatarUrl ? <img src={avatarUrl} alt="Your avatar" className="h-full w-full object-cover" /> : <ImagePlus className="h-3.5 w-3.5 text-white/75" />}
              <input type="file" accept=".png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) takeAvatar(f); }} data-testid="clip-avatar" />
            </label>
          </div>
        </div>
      </div>
      <div className="rounded-xl bg-[linear-gradient(160deg,#3b6b3a,#1f3550)] p-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-white/60">Preview</p>
        <PopIn every={3200} replayKey={`${o.cardStyle}-${o.avatar}`}><RedditCard title={title} user={o.username} style={o.cardStyle ?? "modern"} avatar={o.avatar} avatarUrl={avatarUrl} clean={o.cleanLanguage !== false} /></PopIn>
      </div>
    </div>
  );
}

/** Document Story (round 7): the layout, the file name on the card and a live preview of the card */
function DocCardOptions({ o, set, title }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,15rem)]" data-testid="clip-doc-card">
      <div className="min-w-0 space-y-2.5">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-white/55">Layout</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Layout" data-testid="clip-doc-layout">
            {DOC_LAYOUTS.map((l) => (
              <button key={l.id} type="button" onClick={() => set({ docLayout: l.id })} aria-pressed={o.docLayout === l.id} className={`rounded-xl border px-3 py-2 text-left transition ${o.docLayout === l.id ? "border-lime-300 bg-lime-300/10" : "border-white/10 bg-white/[0.03] hover:border-white/30"}`}>
                <span className="block text-[13px] font-bold text-white">{l.label}</span>
                <span className="block text-[11px] leading-4 text-white/55">{l.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-white/55">File name</span>
          <input value={o.docName ?? ""} maxLength={80} onChange={(e) => set({ docName: e.target.value })} placeholder={docNameFor("", title)} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[13px] text-white placeholder:text-white/35 focus:outline-none" aria-label="File name on the card" data-testid="clip-doc-name" />
        </div>
      </div>
      <div className="rounded-xl bg-[linear-gradient(160deg,#3b6b3a,#1f3550)] p-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-white/60">Preview</p>
        <DocCard title={title} name={docNameFor(o.docName, title)} clean={o.cleanLanguage !== false} />
      </div>
    </div>
  );
}

/** the background picker (owner 2026-12-08): a thumbnail grid of all our loops (hover or tap = a moving preview),
 *  Random, and for Reddit Story "Upload your own" (looped and cropped to 9:16 automatically) */
function BackgroundPicker({ t, o, set, takeBg, bgUp }) {
  const [hot, setHot] = useState(null);
  const file = useRef(null);
  const tiles = [
    ...(t.id === "clipping-cutout" ? [{ id: "own", label: "From your clip" }] : []),
    { id: "random", label: "Random" },
    ...GAMEPLAY.map((g) => ({ id: g.id, label: g.label.replace(/^Placeholder: /, ""), thumb: g.thumb, preview: g.preview })),
  ];
  const pick = (id) => { set({ gameplay: id }); setHot(id); };
  return (
    <div data-testid="clip-backgrounds">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-white/55">Background</p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {tiles.map((g) => {
          const on = o.gameplay === g.id, play = g.preview && (hot === g.id || on);
          return (
            <button key={g.id} type="button" onClick={() => pick(g.id)} onMouseEnter={() => setHot(g.id)} onMouseLeave={() => setHot((h) => (h === g.id ? null : h))} aria-pressed={on}
              className={`group relative overflow-hidden rounded-lg border text-left transition ${on ? "border-lime-300 ring-2 ring-lime-300/40" : "border-white/10 hover:border-white/30"}`} data-testid={`clip-bg-${g.id}`}>
              <div className="relative flex aspect-[9/16] items-center justify-center bg-white/[0.05]">
                {g.preview ? <ShowcaseVideo poster={g.thumb} src={g.preview} auto active={play} className="absolute inset-0 h-full w-full" testid={`clip-bg-video-${g.id}`} />
                  : g.thumb && <img src={g.thumb} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />}
                {!g.thumb && (g.id === "random" ? <Shuffle className="h-5 w-5 text-white/60" /> : <Upload className="h-5 w-5 text-white/60" />)}
                {on && <span className="absolute left-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-lime-300 text-[#11150D]"><Check className="h-3 w-3" /></span>}
              </div>
              <p className="truncate px-1 py-0.5 text-[10.5px] font-semibold text-white/80">{g.label}</p>
            </button>
          );
        })}
        {takeBg && (
          <button type="button" onClick={() => (o.bgUpload && o.gameplay !== "upload" ? set({ gameplay: "upload" }) : file.current?.click())} aria-pressed={o.gameplay === "upload"}
            className={`relative overflow-hidden rounded-lg border border-dashed text-left ${o.gameplay === "upload" ? "border-lime-300 ring-2 ring-lime-300/40" : "border-white/25 hover:border-white/50"}`} data-testid="clip-bg-upload">
            <div className="flex aspect-[9/16] flex-col items-center justify-center gap-1 bg-white/[0.03] px-1 text-center">
              {bgUp ? <><Loader2 className="h-5 w-5 animate-spin text-white/70" /><span className="text-[10px] text-white/60">{Math.round(bgUp.progress * 100)}%</span></> : <><Upload className="h-5 w-5 text-lime-300" /><span className="text-[10px] leading-3 text-white/70">{o.bgUpload ? "Change" : "Your own video"}</span></>}
            </div>
            <p className="truncate px-1 py-0.5 text-[10.5px] font-semibold text-white/80">{o.bgUpload ? o.bgName ?? "Your video" : "Upload your own"}</p>
          </button>
        )}
      </div>
      {takeBg && <input ref={file} type="file" accept={ACCEPT_VIDEO} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) takeBg(f); }} />}
      {o.gameplay === "upload" && <p className="mt-1 text-[11px] text-white/50">Your video plays behind the story, looped and cropped to 9:16.</p>}
    </div>
  );
}

const STEP = { transcribe: "Writing captions", matte: "Cutting you out", voice: "Recording the voice", card: "Drawing the post", document: "Laying out the page", encode: "Putting it together" };
function ClipJobs({ jobs, onClear }) {
  return (
    <div className="mt-3 space-y-2" data-testid="clip-jobs">
      <div className="flex items-center justify-between text-[12px] text-white/55"><span>Your videos <span className="text-white/40">· {KEEP_LINE}</span></span>{jobs.some((j) => !busyStatus(j.status)) && <button type="button" onClick={onClear} className="hover:text-white">Clear finished</button>}</div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {jobs.map((j) => (
          <div key={j.id} className="overflow-hidden rounded-xl border border-white/10 bg-black/30">
            {j.status === "done" && (j.expired || !j.video_url) ? (
              <div className="grid aspect-[9/16] place-items-center bg-white/[0.04]" data-testid="clip-job-expired"><span className="rounded-full bg-black/60 px-3 py-1 text-[12px] font-bold text-white/80">Expired</span></div>
            ) : j.status === "done" && j.video_url ? (
              <video src={j.video_url} poster={j.result?.clips?.[0]?.thumb_url ?? undefined} controls playsInline preload="none" className="aspect-[9/16] w-full bg-black object-cover" />
            ) : (
              <div className="flex aspect-[9/16] flex-col items-center justify-center gap-2 p-2 text-center text-[12px] text-white/70">
                {j.status === "failed" ? <span className="text-rose-300">Failed{j.credits_refunded ? ` · ${j.credits_refunded} credits back` : ""}<br /><span className="text-white/45">{j.error}</span></span>
                  : <><Loader2 className="h-5 w-5 animate-spin" /><span>{j.status === "queued" ? "In line, starting soon…" : `${STEP[j.step] ?? "Working"}… ${j.progress ?? 0}%`}</span></>}
              </div>
            )}
            <div className="flex items-center justify-between gap-1 px-2 py-1 text-[11px] text-white/60">
              <span className="truncate">{j.title ?? `${j.params?.options?.length ?? ""}s`}</span>
              <span className="flex shrink-0 items-center gap-2">
                {j.status === "done" && !j.expired && j.result?.clips?.length > 0 && <Link to={`/create/clipping?find=${j.id}&post=${j.result.clips[0].id}`} className="font-semibold text-white hover:text-lime-200" data-testid="clip-job-edit">Open</Link>}
                {j.status === "done" && !j.expired && j.video_url && <a href={j.video_url} download title={KEEP_LINE} className="inline-flex items-center gap-0.5 text-lime-300"><Download className="h-3 w-3" />Save</a>}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

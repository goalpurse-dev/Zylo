import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Clapperboard, Download, Image as ImageIcon, ImagePlus, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import AuthModal from "../../components/AuthModal";
import { useAuth } from "../../context/AuthContext";
import { useProfileCredits } from "../../hooks/useProfileCredits";
import useToolPriceQuotes from "../../hooks/useToolPriceQuotes";
import { uploadUserFile } from "../../lib/storage";
import { saveMediaToDevice } from "../../lib/downloadMedia";
import { watchJob } from "../../lib/jobs";
import { generateImageFromUI } from "../../lib/image-generator/generator";
import { imagePriceItem } from "../../lib/image-generator/pricing";
import { generateVideoFromUI } from "../../lib/video-generator/generator";
import { videoPriceItem } from "../../lib/video-generator/pricing";
import { DIRECTOR_MOCK } from "../../lib/director";
import { useTypewriter } from "../../components/create/motion";
import { refreshRecent } from "../../components/create/useRecent";
import { trackCreate, useVisibleStyles } from "../../components/create/useCatalog";
import { ChatScroll, ComposerDock, MetaChip, Thinking, UserBubble, ZyvoBubble } from "../../components/create/Chat";
import { Lime, PageGlow, SideWalls } from "../../components/create/PageGlow";
import { AI_STUDIO_PATH, CREATE_PATH } from "../../data/styles";

// the defaults this studio makes with (the classic makers keep every model and setting: "More settings")
const IMAGE_MODEL = "image:nano.2", IMAGE_RES = "2k";
const VIDEO_MODEL = "video:seedance15pro", VIDEO_RES = "720p";
const SIZES = { image: [["9:16", "Tall"], ["1:1", "Square"], ["16:9", "Wide"]], video: [["9:16", "Tall"], ["16:9", "Wide"]] };
const LENGTHS = [5, 8, 10];
const IDEAS = {
  image: ["A tiny dragon sleeping in a teacup, soft morning light", "Neon city street in the rain, seen from above", "A cozy cabin made of books in a snowy forest"],
  video: ["A paper boat sailing down a rainy street, slow camera follow", "A cat astronaut floating past the moon, gentle spin", "Waves crashing in slow motion at golden hour"],
};
// the line the prompt box types out (owner 2026-11-26)
const PROMPT_LINE = ["In this town, every time you laugh you grow in size, crazy twist at the end"];
const MAX_KEEP = 40;
const keyFor = (u) => `zyvo:ai-studio-chat:${u ?? "guest"}`;
const nid = () => Math.random().toString(36).slice(2, 10);
const sizeLabel = (mode, s) => SIZES[mode].find(([k]) => k === s)?.[1] ?? s;

function loadThread(u) { try { return JSON.parse(localStorage.getItem(keyFor(u)) ?? "[]"); } catch { return []; } }

/** /ai-studio: make images and videos in a chat; results arrive in Zyvo's messages */
export default function AiStudio() {
  const location = useLocation();
  const { user } = useAuth() ?? {};
  const balance = useProfileCredits();
  const styles = useVisibleStyles();
  const [mode, setMode] = useState(location.state?.mode === "video" ? "video" : "image");
  const [size, setSize] = useState("9:16");
  const [seconds, setSeconds] = useState(5);
  const [prompt, setPrompt] = useState(location.state?.prompt ?? "");
  const [ref, setRef] = useState(location.state?.refImage ? { id: location.state.refImage.id, url: location.state.refImage.url, name: "Your image" } : null);
  const [thread, setThread] = useState(() => loadThread(user?.id));
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState(null);
  const [signIn, setSignIn] = useState(false);
  const [uploading, setUploading] = useState(false);
  const box = useRef(null);
  const file = useRef(null);
  const watchers = useRef(new Map());

  // opening AI Studio always starts at the top (the workspace scrolls inside #workspace-scroll)
  useEffect(() => {
    document.title = "AI Studio | Zyvo";
    document.getElementById("workspace-scroll")?.scrollTo({ top: 0 });
  }, []);
  useEffect(() => { setThread(loadThread(user?.id)); }, [user?.id]);
  useEffect(() => { try { localStorage.setItem(keyFor(user?.id), JSON.stringify(thread.slice(-MAX_KEEP))); } catch { /* full */ } }, [thread, user?.id]);
  useEffect(() => { if (!SIZES[mode].some(([k]) => k === size)) setSize("9:16"); }, [mode, size]);
  useEffect(() => { const el = box.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, Math.round(window.innerHeight * 0.3))}px`; }, [prompt]);

  // the price of exactly what Send makes (the server's quote), shown on the button
  const priceItems = useMemo(() => [mode === "image"
    ? imagePriceItem(IMAGE_MODEL, size, IMAGE_RES, "now")
    : videoPriceItem({ modelKey: VIDEO_MODEL, size, duration: String(seconds), resolution: VIDEO_RES, withSound: false }, "now")], [mode, size, seconds]);
  const quotes = useToolPriceQuotes(priceItems);
  const price = quotes.price("now");

  const patch = useCallback((id, p) => setThread((t) => t.map((m) => (m.id === id ? { ...m, ...p } : m))), []);

  /** follow a job until it's done (also after a reload) */
  const follow = useCallback((msgId, jobId) => {
    if (!jobId || watchers.current.has(msgId)) return;
    if (DIRECTOR_MOCK) return;
    const stop = watchJob(jobId, (row) => {
      if (row.status === "succeeded") { patch(msgId, { status: "done", url: row.result_url, progress: 100 }); stop?.(); watchers.current.delete(msgId); refreshRecent(); }
      else if (row.status === "failed" || row.status === "canceled") { patch(msgId, { status: "failed", error: row.error ? "The maker couldn't make this one." : "It didn't work." }); stop?.(); watchers.current.delete(msgId); }
      else patch(msgId, { progress: Number(row.progress ?? 0) });
    });
    watchers.current.set(msgId, stop);
  }, [patch]);
  useEffect(() => { thread.filter((m) => m.role === "zyvo" && m.status === "making" && m.jobId).forEach((m) => follow(m.id, m.jobId)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { watchers.current.forEach((stop) => stop?.()); }, []);

  const addRef = async (f) => {
    if (!f) return;
    if (!user) { setSignIn(true); return; }
    if (!/^image\//.test(f.type) || f.size > 10 * 1024 * 1024) { setError("Pick an image under 10 MB."); return; }
    setUploading(true); setError(null);
    try { const r = await uploadUserFile(f, { prefix: "ai-studio" }); setRef({ id: r.path, url: r.signedUrl, name: f.name }); setMode("video"); }
    catch { setError("That image didn't upload. Try again."); }
    finally { setUploading(false); }
  };

  const send = async (override = null) => {
    const req = override ?? { mode, size, seconds, prompt: prompt.trim(), ref: mode === "video" ? ref : null };
    if (req.prompt.length < 3) { setError("Describe what you want in a few words."); box.current?.focus(); return; }
    if (!user && !DIRECTOR_MOCK) { setSignIn(true); return; }
    setError(null);
    const credits = override?.credits ?? price;
    const userMsg = { id: nid(), role: "user", text: req.prompt, mode: req.mode, size: req.size, seconds: req.seconds, ref: req.ref?.url ?? null, at: Date.now() };
    const zyvoMsg = { id: nid(), role: "zyvo", mode: req.mode, prompt: req.prompt, size: req.size, seconds: req.seconds, ref: req.ref, credits, status: "making", progress: 0, at: Date.now() };
    if (credits == null && !DIRECTOR_MOCK) { setError("Getting the price… try again in a second."); return; }
    if (!DIRECTOR_MOCK && Number(balance) < Number(credits)) {
      setThread((t) => [...t, userMsg, { ...zyvoMsg, status: "short", have: balance }]);
      setPrompt("");
      return;
    }
    setThread((t) => [...t, userMsg, zyvoMsg]);
    if (!override) setPrompt("");
    trackCreate("ai_studio_started", { target: req.mode, size: req.size });
    if (DIRECTOR_MOCK) {
      setTimeout(() => patch(zyvoMsg.id, { status: "done", url: req.mode === "image" ? "/in-this-town/stories/milo.webp" : "/in-this-town/clips/plane-a.mp4" }), 2200);
      return;
    }
    try {
      const job = req.mode === "image"
        ? await generateImageFromUI({ modelKey: IMAGE_MODEL, prompt: req.prompt, style: undefined, size: req.size, resolution: IMAGE_RES })
        : await generateVideoFromUI({ modelKey: VIDEO_MODEL, prompt: req.prompt, size: req.size, duration: String(req.seconds), resolution: VIDEO_RES, refImages: req.ref?.url ? [req.ref.url] : [], withSound: false });
      if (!job?.id || job.ok === false || job.errors?.length) throw new Error(job?.errors?.[0]?.message || "rejected");
      patch(zyvoMsg.id, { jobId: job.id });
      refreshRecent();
      follow(zyvoMsg.id, job.id);
    } catch (e) {
      const m = String(e?.message ?? "");
      patch(zyvoMsg.id, { status: "failed", error: /INSUFFICIENT/i.test(m) ? "You don't have enough credits for this one." : /reject|safety|policy/i.test(m) ? "The maker said no to this one. Try different words." : "It didn't start. Nothing was made." });
    }
  };

  const clear = () => { watchers.current.forEach((stop) => stop?.()); watchers.current.clear(); setThread([]); };
  const typed = useTypewriter(PROMPT_LINE, { active: !prompt && !focused, fallback: PROMPT_LINE[0] });
  const empty = thread.length === 0;

  return (
    <div className="relative isolate flex min-h-full flex-col overflow-x-clip">
      <PageGlow />
      {empty ? (
        <div className="relative mx-auto w-full max-w-[1100px] flex-1 px-4 pt-10 lg:px-6">
          <SideWalls styles={styles} />
          <h1 className="relative text-center text-[32px] font-black leading-[1.05] tracking-[-0.03em] text-white sm:text-[48px]">Make an image or a video <Lime>from one line</Lime></h1>
          <p className="relative mx-auto mt-3 max-w-[520px] text-center text-[16px] text-white/80">Write what you want. Zyvo makes it right here in the chat, and you can keep changing it.</p>
          <div className="relative mx-auto mt-6 flex max-w-[640px] flex-wrap justify-center gap-2">
            {IDEAS[mode].map((t) => <button key={t} type="button" onClick={() => { setPrompt(t); box.current?.focus(); }} className="rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-[13px] font-medium text-white/85 hover:border-lime-300/40 hover:text-white">{t}</button>)}
          </div>
          <p className="relative mt-6 text-center text-[13px] text-white/65">Want a full story video? <Link to={CREATE_PATH} className="font-bold text-lime-300 hover:underline">Open Create</Link></p>
        </div>
      ) : (
        <div className="relative flex-1">
          <div className="mx-auto flex max-w-[820px] items-center justify-between px-4 pt-3">
            <p className="text-[13px] font-bold text-white/80">Your chat</p>
            <button type="button" onClick={clear} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-semibold text-white/60 hover:text-white"><Trash2 className="h-3.5 w-3.5" />Clear chat</button>
          </div>
          <ChatScroll deps={[thread.length, thread.at(-1)?.status]}>
            {thread.map((m) => m.role === "user" ? (
              <UserBubble key={m.id} meta={<><MetaChip>{m.mode === "image" ? "Image" : `Video · ${m.seconds}s`}</MetaChip><MetaChip>{sizeLabel(m.mode, m.size)}</MetaChip>{m.ref && <MetaChip>From your image</MetaChip>}</>}>{m.text}</UserBubble>
            ) : (
              <ZyvoBubble key={m.id}>
                <ResultBody m={m} onAgain={() => send({ mode: m.mode, size: m.size, seconds: m.seconds, prompt: m.prompt, ref: m.ref, credits: m.credits })}
                  onVideo={() => { setMode("video"); setRef({ id: m.id, url: m.url, name: "Your image" }); setPrompt(m.prompt); box.current?.focus(); }} />
              </ZyvoBubble>
            ))}
          </ChatScroll>
        </div>
      )}

      <ComposerDock>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-full bg-white/[0.06] p-0.5" role="radiogroup" aria-label="What to make">
            {[["image", "Image", <ImageIcon key="i" className="h-3.5 w-3.5" />], ["video", "Video", <Clapperboard key="v" className="h-3.5 w-3.5" />]].map(([id, label, icon]) => (
              <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-bold transition ${mode === id ? "bg-white text-black" : "text-white/70 hover:text-white"}`}>{icon}{label}</button>
            ))}
          </div>
          <div className="flex items-center gap-1" role="group" aria-label="Shape">
            {SIZES[mode].map(([k, label]) => <button key={k} type="button" aria-pressed={size === k} onClick={() => setSize(k)} className={`rounded-lg px-2 py-1 text-[12px] font-semibold ${size === k ? "bg-lime-300 text-[#11150D]" : "bg-white/[0.06] text-white/80 hover:bg-white/[0.12]"}`}>{label}</button>)}
          </div>
          {mode === "video" && (
            <div className="flex items-center gap-1" role="group" aria-label="Length">
              {LENGTHS.map((s) => <button key={s} type="button" aria-pressed={seconds === s} onClick={() => setSeconds(s)} className={`rounded-lg px-2 py-1 text-[12px] font-semibold ${seconds === s ? "bg-lime-300 text-[#11150D]" : "bg-white/[0.06] text-white/80 hover:bg-white/[0.12]"}`}>{s}s</button>)}
            </div>
          )}
          <Link to={mode === "image" ? "/workspace/image-generator" : "/workspace/video-generator"} state={{ prompt }} className="ml-auto text-[12px] font-semibold text-white/60 hover:text-white">More settings</Link>
        </div>
        {mode === "video" && ref && (
          <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-white/[0.06] py-1 pl-1 pr-2 text-[12px] text-white/85">
            <img src={ref.url} alt="" className="h-8 w-8 rounded-lg object-cover" />Starting from {ref.name.slice(0, 24)}
            <button type="button" onClick={() => setRef(null)} className="inline-flex items-center gap-0.5 text-white/60 hover:text-white"><X className="h-3 w-3" />Remove</button>
          </div>
        )}
        <div className="mt-2 flex items-end gap-2">
          {mode === "video" && !ref && (
            <>
              <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { addRef(e.target.files?.[0]); e.target.value = ""; }} />
              <button type="button" onClick={() => file.current?.click()} disabled={uploading} aria-label="Start from an image" title="Start from an image"
                className="mb-0.5 inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/12 px-2.5 py-2 text-[12px] font-semibold text-white/80 hover:border-white/30"><ImagePlus className="h-4 w-4" /><span className="hidden sm:inline">{uploading ? "Uploading…" : "Image"}</span></button>
            </>
          )}
          <label htmlFor="ai-studio-prompt" className="sr-only">What do you want to make?</label>
          <textarea id="ai-studio-prompt" ref={box} rows={1} value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={focused ? PROMPT_LINE[0] : typed || PROMPT_LINE[0]}
            className="min-h-[44px] flex-1 resize-none bg-transparent px-1 py-2.5 text-[16px] leading-6 text-white placeholder:text-white/45 focus:outline-none" />
          <button type="button" onClick={() => send()} className="mb-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-lime-300 px-4 py-2.5 text-[14px] font-black text-[#11150D] shadow-[0_0_24px_rgba(190,242,100,.3)] hover:bg-lime-200" data-testid="ai-studio-generate">
            <Sparkles className="h-4 w-4" />Generate{price != null && <span className="rounded-md bg-black/10 px-1.5 py-0.5 text-[12px] font-bold">{price}</span>}
          </button>
        </div>
        {error && <p className="mt-2 text-[13px] text-rose-300" role="alert">{error}</p>}
        <p className="mt-1 hidden text-[11.5px] text-white/55 sm:block">The number on the button is the price in credits. Enter sends, Shift + Enter makes a new line.</p>
      </ComposerDock>
      {signIn && <AuthModal mode="signup" title="Make your first image" subtitle="A free Zyvo account is all you need." returnTo={AI_STUDIO_PATH} onClose={() => setSignIn(false)} />}
    </div>
  );
}

/** what Zyvo's message says: making, the result, not enough credits, or didn't work */
function ResultBody({ m, onAgain, onVideo }) {
  if (m.status === "short") return (
    <div>
      <p>This costs <b className="text-white">{m.credits} credits</b>, you have <b className="text-white">{m.have}</b>. Nothing was charged.</p>
      <Link to="/pricing" className="mt-2 inline-flex rounded-lg bg-lime-300 px-3 py-1.5 text-[13px] font-black text-[#11150D]">Get credits</Link>
      <Link to="/rewards" className="ml-2 mt-2 inline-flex rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-bold text-white">Free credits</Link>
    </div>
  );
  if (m.status === "failed") return (
    <div>
      <p>{m.error ?? "It didn't work."}</p>
      <button type="button" onClick={onAgain} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-bold text-white"><RotateCcw className="h-3.5 w-3.5" />Try again</button>
    </div>
  );
  if (m.status === "making") return (
    <div>
      <Thinking label={m.mode === "image" ? "Making your image…" : "Making your video… this takes a minute or two"} />
      <div className={`mt-3 overflow-hidden rounded-2xl bg-white/[0.04] ${m.size === "16:9" ? "aspect-video" : m.size === "1:1" ? "aspect-square" : "aspect-[9/16] max-w-[240px]"}`}>
        <div className="h-full w-full animate-pulse bg-gradient-to-br from-lime-300/[0.06] via-white/[0.03] to-violet-400/[0.06]" />
      </div>
      {m.credits != null && <p className="mt-2 text-[12px] text-white/60">{m.credits} credits</p>}
    </div>
  );
  return (
    <div>
      <p className="mb-2">Here it is.</p>
      {m.mode === "image"
        ? <img src={m.url} alt={m.prompt} className={`rounded-2xl ${m.size === "9:16" ? "max-h-[420px]" : "w-full"}`} />
        : <video src={m.url} controls autoPlay muted loop playsInline className={`rounded-2xl ${m.size === "9:16" ? "max-h-[420px]" : "w-full"}`} />}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => saveMediaToDevice({ url: m.url, filename: m.mode === "image" ? "zyvo-image.png" : "zyvo-video.mp4", title: "My Zyvo creation" }).catch(() => window.open(m.url, "_blank"))}
          className="inline-flex items-center gap-1.5 rounded-lg bg-lime-300 px-3 py-1.5 text-[13px] font-black text-[#11150D]"><Download className="h-3.5 w-3.5" />Download</button>
        <button type="button" onClick={onAgain} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-bold text-white"><RotateCcw className="h-3.5 w-3.5" />Make another</button>
        {m.mode === "image" && <button type="button" onClick={onVideo} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-bold text-white"><Clapperboard className="h-3.5 w-3.5" />Turn into a video</button>}
      </div>
    </div>
  );
}

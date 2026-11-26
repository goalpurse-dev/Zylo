import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Clapperboard, Download, Image as ImageIcon, ImagePlus, Loader2, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import AuthModal from "../../components/AuthModal";
import { useAuth } from "../../context/AuthContext";
import { useProfileCredits } from "../../hooks/useProfileCredits";
import { uploadUserFile } from "../../lib/storage";
import { saveMediaToDevice } from "../../lib/downloadMedia";
import { DIRECTOR_MOCK } from "../../lib/director";
import { useTypewriter } from "../../components/create/motion";
import { useVisibleStyles } from "../../components/create/useCatalog";
import { QUICK, useQuickGenerate, useQuickPrice } from "../../components/create/useQuickGenerate";
import { Lime, PageGlow, SideWalls } from "../../components/create/PageGlow";
import Reveal from "../../components/create/Reveal";
import { CREATE_PATH, MAESTRO_PATH, QUICK_GENERATE_PATH } from "../../data/styles";

const IDEAS = {
  image: ["A tiny dragon sleeping in a teacup, soft morning light", "Neon city street in the rain, seen from above", "A cozy cabin made of books in a snowy forest"],
  video: ["A paper boat sailing down a rainy street, slow camera follow", "A cat astronaut floating past the moon, gentle spin", "Waves crashing in slow motion at golden hour"],
};
const shapeClass = (size) => (size === "16:9" ? "aspect-video" : size === "1:1" ? "aspect-square" : "aspect-[9/16]");

/** /generate: QUICK GENERATE. One image or one short clip (5-10 s) from one line; results in a grid. Not for stories. */
export default function QuickGenerate() {
  const location = useLocation();
  const { user } = useAuth() ?? {};
  const balance = useProfileCredits();
  const styles = useVisibleStyles();
  const { items, start, remove } = useQuickGenerate("quick-generate");
  const [mode, setMode] = useState(location.state?.mode === "video" ? "video" : "image");
  const [size, setSize] = useState("9:16");
  const [seconds, setSeconds] = useState(5);
  const [prompt, setPrompt] = useState(location.state?.prompt ?? "");
  const [ref, setRef] = useState(location.state?.refImage ? { id: location.state.refImage.id, url: location.state.refImage.url, name: "Your image" } : null);
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState(null);
  const [signIn, setSignIn] = useState(false);
  const [uploading, setUploading] = useState(false);
  const box = useRef(null);
  const file = useRef(null);
  const price = useQuickPrice(mode, size, seconds);

  // always opens at the top
  useEffect(() => { document.title = "Quick Generate | Zyvo"; document.getElementById("workspace-scroll")?.scrollTo({ top: 0 }); }, []);
  useEffect(() => { if (!QUICK.sizes[mode].some(([k]) => k === size)) setSize("9:16"); }, [mode, size]);
  useEffect(() => { const el = box.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, Math.round(window.innerHeight * 0.3))}px`; }, [prompt]);
  const typed = useTypewriter(IDEAS[mode], { active: !prompt && !focused, fallback: `Describe the ${mode} you want…` });

  const addRef = async (f) => {
    if (!f) return;
    if (!user) { setSignIn(true); return; }
    if (!/^image\//.test(f.type) || f.size > 10 * 1024 * 1024) { setError("Pick an image under 10 MB."); return; }
    setUploading(true); setError(null);
    try { const r = await uploadUserFile(f, { prefix: "quick-generate" }); setRef({ id: r.path, url: r.signedUrl, name: f.name }); setMode("video"); }
    catch { setError("That image didn't upload. Try again."); }
    finally { setUploading(false); }
  };

  const go = async (again = null) => {
    const req = again ?? { mode, size, seconds, prompt: prompt.trim(), ref: mode === "video" ? ref : null };
    if (req.prompt.length < 3) { setError("Describe what you want in a few words."); box.current?.focus(); return; }
    if (!user && !DIRECTOR_MOCK) { setSignIn(true); return; }
    const credits = again?.credits ?? price;
    if (credits == null && !DIRECTOR_MOCK) { setError("Getting the price… try again in a second."); return; }
    setError(null);
    await start(req, { credits, balance });
    if (!again) setPrompt("");
  };

  return (
    <div className="relative isolate min-h-full overflow-x-clip">
      <PageGlow />
      <div className="relative mx-auto w-full max-w-[1100px] px-4 pb-16 pt-8 lg:px-6">
        <SideWalls styles={styles} />
        <h1 className="relative text-center text-[32px] font-black leading-[1.05] tracking-[-0.03em] text-white sm:text-[48px]">Quick <Lime>Generate</Lime></h1>
        <p className="relative mx-auto mt-3 max-w-[560px] text-center text-[16px] text-white/85">One image or one short clip (5 to 10 seconds) from one line.</p>
        <p className="relative mx-auto mt-1 max-w-[560px] text-center text-[14px] text-white/70">
          Want a full story video with a voice, like In This Town? <Link to={MAESTRO_PATH} className="font-bold text-lime-300 hover:underline">Ask Maestro</Link> or <Link to={CREATE_PATH} className="font-bold text-lime-300 hover:underline">open Create</Link>.
        </p>

        {/* the prompt card */}
        <div className="relative mx-auto mt-6 w-full max-w-[760px] rounded-[22px] border border-white/[0.12] bg-[#141618]/95 p-3 shadow-[0_20px_60px_rgba(0,0,0,.5)]" data-testid="quick-generate-bar">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-full bg-white/[0.06] p-0.5" role="radiogroup" aria-label="What to make">
              {[["image", "Image", <ImageIcon key="i" className="h-3.5 w-3.5" />], ["video", "Short clip", <Clapperboard key="v" className="h-3.5 w-3.5" />]].map(([id, label, icon]) => (
                <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-bold transition ${mode === id ? "bg-white text-black" : "text-white/75 hover:text-white"}`}>{icon}{label}</button>
              ))}
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Shape">
              {QUICK.sizes[mode].map(([k, label]) => <button key={k} type="button" aria-pressed={size === k} onClick={() => setSize(k)} className={`rounded-lg px-2 py-1 text-[12px] font-semibold ${size === k ? "bg-lime-300 text-[#11150D]" : "bg-white/[0.06] text-white/85 hover:bg-white/[0.12]"}`}>{label}</button>)}
            </div>
            {mode === "video" && (
              <div className="flex items-center gap-1" role="group" aria-label="Length">
                {QUICK.lengths.map((s) => <button key={s} type="button" aria-pressed={seconds === s} onClick={() => setSeconds(s)} className={`rounded-lg px-2 py-1 text-[12px] font-semibold ${seconds === s ? "bg-lime-300 text-[#11150D]" : "bg-white/[0.06] text-white/85 hover:bg-white/[0.12]"}`}>{s}s</button>)}
              </div>
            )}
            <Link to={mode === "image" ? "/workspace/image-generator" : "/workspace/video-generator"} state={{ prompt }} className="ml-auto text-[12px] font-semibold text-white/70 hover:text-white">More settings</Link>
          </div>
          {mode === "video" && ref && (
            <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-white/[0.06] py-1 pl-1 pr-2 text-[12px] text-white/85">
              <img src={ref.url} alt="" className="h-8 w-8 rounded-lg object-cover" />Starting from {ref.name.slice(0, 24)}
              <button type="button" onClick={() => setRef(null)} className="inline-flex items-center gap-0.5 text-white/60 hover:text-white"><X className="h-3 w-3" />Remove</button>
            </div>
          )}
          <label htmlFor="quick-prompt" className="sr-only">What do you want to make?</label>
          <textarea id="quick-prompt" ref={box} rows={2} value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go(); }}
            placeholder={focused ? `Describe the ${mode} you want…` : typed || `Describe the ${mode} you want…`}
            className="mt-3 w-full resize-none bg-transparent px-1 text-[16px] leading-6 text-white placeholder:text-white/45 focus:outline-none" />
          <div className="mt-1 flex flex-wrap gap-2">
            {IDEAS[mode].map((t) => <button key={t} type="button" onClick={() => setPrompt(t)} className="max-w-[260px] truncate rounded-full bg-white/[0.05] px-3 py-1 text-[12px] text-white/80 hover:bg-white/[0.1] hover:text-white" title={t}>{t}</button>)}
          </div>
          <div className="mt-3 flex items-center gap-2">
            {mode === "video" && !ref && (
              <>
                <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { addRef(e.target.files?.[0]); e.target.value = ""; }} />
                <button type="button" onClick={() => file.current?.click()} disabled={uploading} className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-2 text-[12px] font-semibold text-white/85 hover:border-white/30"><ImagePlus className="h-4 w-4" />{uploading ? "Uploading…" : "Start from an image"}</button>
              </>
            )}
            <button type="button" onClick={() => go()} className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-lime-300 px-5 py-2.5 text-[14px] font-black text-[#11150D] shadow-[0_0_24px_rgba(190,242,100,.3)] hover:bg-lime-200" data-testid="quick-generate-go">
              <Sparkles className="h-4 w-4" />Generate{price != null && <span className="rounded-md bg-black/10 px-1.5 py-0.5 text-[12px] font-bold">{price} credits</span>}
            </button>
          </div>
          {error && <p className="mt-2 text-[13px] text-rose-300" role="alert">{error}</p>}
        </div>

        {/* your results */}
        {items.length > 0 && (
          <section className="relative mt-10" aria-labelledby="quick-results">
            <h2 id="quick-results" className="text-[18px] font-black text-white">Your results</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" data-testid="quick-results">
              {items.map((m, i) => (
                <Reveal key={m.id} delay={(i % 4) * 50}>
                  <article className="overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.03]">
                    <div className={`relative w-full overflow-hidden bg-black ${shapeClass(m.size)}`}>
                      {m.status === "done" ? (
                        m.mode === "image" ? <img src={m.url} alt={m.prompt} className="h-full w-full object-cover" /> : <video src={m.url} controls muted loop playsInline className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-lime-300/[0.06] via-white/[0.02] to-violet-400/[0.06] p-3 text-center">
                          {m.status === "making" && <><Loader2 className="h-6 w-6 animate-spin text-lime-300" /><p className="text-[12.5px] font-semibold text-white/85">{m.mode === "image" ? "Making your image…" : "Making your clip… about a minute"}</p></>}
                          {m.status === "failed" && <p className="text-[12.5px] text-rose-200">{m.error ?? "It didn't work."}</p>}
                          {m.status === "short" && <p className="text-[12.5px] text-white/85">This costs <b>{m.credits}</b> credits, you have <b>{m.have}</b>. Nothing was charged.<br /><Link to="/pricing" className="mt-1 inline-block font-bold text-lime-300">Get credits</Link> · <Link to="/rewards" className="font-bold text-lime-300">Free credits</Link></p>}
                        </div>
                      )}
                      <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10.5px] font-bold text-white backdrop-blur">{m.mode === "image" ? "Image" : `Clip · ${m.seconds}s`}</span>
                    </div>
                    <div className="px-3 py-2.5">
                      <p className="line-clamp-2 text-[13px] text-white/90">{m.prompt}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.status === "done" && (
                          <button type="button" onClick={() => saveMediaToDevice({ url: m.url, filename: m.mode === "image" ? "zyvo-image.png" : "zyvo-clip.mp4", title: "My Zyvo creation" }).catch(() => window.open(m.url, "_blank"))}
                            className="inline-flex items-center gap-1 rounded-lg bg-lime-300 px-2.5 py-1 text-[12px] font-black text-[#11150D]"><Download className="h-3.5 w-3.5" />Download</button>
                        )}
                        {m.status !== "making" && <button type="button" onClick={() => go({ mode: m.mode, size: m.size, seconds: m.seconds, prompt: m.prompt, ref: m.ref, credits: m.credits })} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[12px] font-bold text-white"><RotateCcw className="h-3.5 w-3.5" />Again</button>}
                        {m.status === "done" && m.mode === "image" && <button type="button" onClick={() => { setMode("video"); setRef({ id: m.id, url: m.url, name: "Your image" }); setPrompt(m.prompt); box.current?.focus(); document.getElementById("workspace-scroll")?.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[12px] font-bold text-white"><Clapperboard className="h-3.5 w-3.5" />Make it move</button>}
                        {m.status !== "making" && <button type="button" onClick={() => remove(m.id)} aria-label="Remove from this list" className="ml-auto inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[12px] text-white/60 hover:text-white"><Trash2 className="h-3.5 w-3.5" />Remove</button>}
                      </div>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          </section>
        )}
      </div>
      {signIn && <AuthModal mode="signup" title="Make your first image" subtitle="A free Zyvo account is all you need." returnTo={QUICK_GENERATE_PATH} onClose={() => setSignIn(false)} />}
    </div>
  );
}

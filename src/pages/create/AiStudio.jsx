import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Clapperboard, Image as ImageIcon, ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import AuthModal from "../../components/AuthModal";
import { useAuth } from "../../context/AuthContext";
import { uploadUserFile } from "../../lib/storage";
import { useTypewriter } from "../../components/create/motion";
import { RecentStrip } from "../../components/create/RecentList";
import { refreshRecent } from "../../components/create/useRecent";
import { trackCreate } from "../../components/create/useCatalog";
import Reveal from "../../components/create/Reveal";
import { AI_STUDIO_PATH, CREATE_PATH } from "../../data/styles";


// the two existing makers this studio opens (their models, sizes, prices and results stay as they are)
const MODES = {
  image: { label: "Image", icon: ImageIcon, path: "/workspace/image-generator", hint: "Pick the model and size on the next screen. You see the price before anything is made.",
    ideas: ["A tiny dragon sleeping in a teacup, soft morning light", "Neon city street in the rain, seen from above", "A cozy cabin made of books in a snowy forest"] },
  video: { label: "Video", icon: Clapperboard, path: "/workspace/video-generator", hint: "Pick the model and length on the next screen. You see the price before anything is made.",
    ideas: ["A paper boat sailing down a rainy street, slow camera follow", "A cat astronaut floating past the moon, gentle spin", "Waves crashing in slow motion at golden hour"] },
};
const KEY = "zyvo:ai-studio-bar";

/** /ai-studio: images and videos from one prompt bar (the old "Workspace" menu) */
export default function AiStudio() {
  const navigate = useNavigate();
  const { user } = useAuth() ?? {};
  const saved = useMemo(() => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? "null"); } catch { return null; } }, []);
  const [mode, setMode] = useState(saved?.mode === "video" ? "video" : "image");
  const [prompt, setPrompt] = useState(saved?.prompt ?? "");
  const [ref, setRef] = useState(null); // { id, url, name } (video only)
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [focused, setFocused] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const box = useRef(null);
  const file = useRef(null);
  const m = MODES[mode];
  const typed = useTypewriter(m.ideas, { active: !prompt && !focused, fallback: `Describe the ${mode} you want…` });

  useEffect(() => { document.title = "AI Studio | Zyvo"; }, []);
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify({ mode, prompt })); } catch { /* private mode */ } }, [mode, prompt]);
  useEffect(() => { const el = box.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, Math.round(window.innerHeight * 0.4))}px`; }, [prompt]);

  const addRef = async (f) => {
    if (!f) return;
    if (!user) { setSignIn(true); return; }
    if (!/^image\//.test(f.type) || f.size > 10 * 1024 * 1024) { setError("Pick an image under 10 MB."); return; }
    setBusy("upload"); setError(null);
    try { const r = await uploadUserFile(f, { prefix: "ai-studio" }); setRef({ id: r.path, url: r.signedUrl, name: f.name }); }
    catch { setError("That image didn't upload. Try again."); }
    finally { setBusy(null); }
  };

  const go = () => {
    if (prompt.trim().length < 3) { setError("Describe what you want in a few words."); box.current?.focus(); return; }
    if (!user) { setSignIn(true); return; }
    trackCreate("ai_studio_started", { target: mode });
    refreshRecent();
    try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    navigate(m.path, { state: { prompt: prompt.trim(), ...(mode === "video" && ref ? { refImage: { id: ref.id, url: ref.url } } : {}) } });
  };

  return (
    <div className="min-h-full">
      <div className="relative mx-auto w-full max-w-[1100px] px-4 pt-6 lg:px-6">
        <div className="pointer-events-none absolute left-1/2 top-24 -z-0 h-56 w-[70%] -translate-x-1/2 rounded-full bg-lime-300/[0.06] blur-3xl" aria-hidden="true" />
        <h1 className="relative text-center text-[30px] font-black tracking-[-0.03em] text-white sm:text-[40px]">Make an image or a video <span className="text-white/40">from one line</span></h1>
        <p className="relative mt-1 text-center text-[15px] text-white/60">Pick Image or Video, write what you want, press Generate.</p>

        {/* the prompt bar */}
        <div className="relative mx-auto mt-6 w-full max-w-[760px] rounded-[22px] border border-white/[0.1] bg-[#141618]/95 p-3 shadow-[0_20px_60px_rgba(0,0,0,.5)]" data-testid="ai-studio-bar">
          <div className="flex items-center gap-1 rounded-full bg-white/[0.05] p-1" role="radiogroup" aria-label="What to make">
            {Object.entries(MODES).map(([id, x]) => {
              const Icon = x.icon;
              return (
                <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => { setMode(id); setError(null); }}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold transition ${mode === id ? "bg-white text-black" : "text-white/65 hover:text-white"}`}>
                  <Icon className="h-4 w-4" />{x.label}
                </button>
              );
            })}
          </div>
          <label htmlFor="ai-studio-prompt" className="sr-only">What do you want to make?</label>
          <textarea id="ai-studio-prompt" ref={box} rows={2} value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go(); }}
            placeholder={focused ? `Describe the ${mode} you want…` : typed || `Describe the ${mode} you want…`}
            className="mt-3 w-full resize-none overflow-y-auto bg-transparent px-1 text-[16px] leading-6 text-white placeholder:text-white/35 focus:outline-none" />
          <div className="mt-1 flex flex-wrap gap-2">
            {m.ideas.map((t) => <button key={t} type="button" onClick={() => setPrompt(t)} className="max-w-[240px] truncate rounded-full bg-white/[0.05] px-3 py-1 text-[12px] text-white/65 hover:bg-white/[0.1] hover:text-white" title={t}>{t}</button>)}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {mode === "video" && (
              <>
                <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { addRef(e.target.files?.[0]); e.target.value = ""; }} />
                {ref ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1 text-[12px] text-white/80"><ImagePlus className="h-3.5 w-3.5" />{ref.name.slice(0, 22)}
                    <button type="button" onClick={() => setRef(null)} className="inline-flex items-center gap-0.5 text-white/50 hover:text-white"><X className="h-3 w-3" />Remove</button></span>
                ) : (
                  <button type="button" onClick={() => file.current?.click()} className="rounded-full border border-white/12 px-3 py-1 text-[12px] font-medium text-white/70 hover:border-white/30 hover:text-white">{busy === "upload" ? "Uploading…" : "+ Start from an image"}</button>
                )}
              </>
            )}
            <button type="button" onClick={go} className="ml-auto inline-flex items-center gap-2 rounded-xl bg-lime-300 px-5 py-2.5 text-[14px] font-black text-[#11150D] shadow-[0_0_24px_rgba(190,242,100,.25)] hover:bg-lime-200" data-testid="ai-studio-generate">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Generate
            </button>
          </div>
          {error && <p className="mt-2 text-[13px] text-rose-300" role="alert">{error}</p>}
          <p className="mt-1.5 text-[11px] text-white/35">{m.hint}</p>
        </div>

        <Reveal>
          <div className="mx-auto mt-6 flex max-w-[760px] items-center justify-center gap-2 text-[13px] text-white/50">
            Want a full story video instead? <Link to={CREATE_PATH} className="font-semibold text-lime-200 hover:underline">Open Create</Link>
          </div>
        </Reveal>
        <RecentStrip />
      </div>
      {signIn && <AuthModal mode="signup" title="Make your first image" subtitle="A free Zyvo account is all you need." returnTo={AI_STUDIO_PATH} onClose={() => setSignIn(false)} />}
    </div>
  );
}

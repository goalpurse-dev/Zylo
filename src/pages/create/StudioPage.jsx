import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronLeft, Search } from "lucide-react";
import { CATEGORIES, CREATE_PATH, MAESTRO_PATH, isWide, studioById } from "../../data/styles";
import StyleCard from "../../components/create/StyleCard";
import StudioTutorials from "../../components/create/StudioTutorials";
import { LongFormSection } from "../../components/home-v2/HomeV2Sections.jsx";
import Reveal from "../../components/create/Reveal";
import { Lime, PageGlow } from "../../components/create/PageGlow";
import StylePreviewModal from "../../components/create/StylePreviewModal";
import PromptBar from "../../components/create/PromptBar";
import TemplatePicker from "../../components/create/TemplatePicker";
import { trackCreate, useVisibleStyles } from "../../components/create/useCatalog";
import { CLIPPING_CATEGORIES, CLIPPING_STUDIO } from "../../data/clipping";
import { useClippingAccess } from "../../lib/clippingAccess";
import ClipFolder from "../../components/clipping/ClipFolder";
import ClipEditor from "../../components/clipping/editor/ClipEditor";
import ClipHome from "../../components/clipping/ClipHome";
import ClipGenerate from "../../components/clipping/ClipGenerate";
import ClipPost from "../../components/clipping/ClipPost";
import { ClipStyles } from "../../components/clipping/ui";
import { useDemos } from "../../lib/clipStudio";

// (owner 2026-12-07) Clipping Studio is not in STUDIOS (owner-only): /create/clipping exists only on the server's yes
const ALL_CATEGORIES = [...CATEGORIES, ...CLIPPING_CATEGORIES.filter((c) => !CATEGORIES.some((x) => x.id === c.id))];

/** /create/:studioId: one studio's templates (chips with counts, search, grid) + the shared prompt bar */
export default function StudioPage() {
  const { studioId } = useParams();
  const clip = useClippingAccess();
  const isClip = studioId === CLIPPING_STUDIO.id;
  const studio = studioById(studioId) ?? (isClip && clip.allowed ? CLIPPING_STUDIO : null);
  const styles = useVisibleStyles(studio?.id ?? "none");
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [preview, setPreview] = useState(null);
  const [picker, setPicker] = useState(false);
  const bar = useRef(null);
  const navigate = useNavigate();
  // ?template=<id> opens that template's popup (Home's "Make one like this")
  const [params] = useSearchParams();
  const wanted = params.get("template");
  // Clipping Studio v2: ?find=<id> = one search (a folder of clips), &edit=<clipId> = the editor on one clip
  // (UI round 2) no params = the studio home, ?new=1&t=<template> = the generate page, ?demo=<id>[&edit=] = a free demo folder
  const findId = isClip ? params.get("find") : null;
  const demoId = isClip ? params.get("demo") : null;
  const editId = findId || demoId ? params.get("edit") : null;
  const postId = findId && !editId ? params.get("post") : null; // (owner 2026-12-11) &post=<clipId> = "Ready to post"
  const newClip = isClip && params.get("new") ? params.get("t") || "find" : null;
  useEffect(() => { const s = styles.find((x) => x.id === wanted); if (s) setPreview(s); }, [wanted, styles]);
  useEffect(() => { if (studio) document.title = `${studio.name} | Zyvo`; }, [studio]);

  const chips = useMemo(() => [{ id: "all", label: "All", count: styles.length }, ...ALL_CATEGORIES.map((c) => ({ ...c, count: styles.filter((s) => s.category === c.id).length })).filter((c) => c.count > 0)], [styles]);
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    return styles.filter((s) => (cat === "all" || s.category === cat) && (!words || `${s.name} ${s.direction} ${s.hook} ${s.ideas.join(" ")}`.toLowerCase().includes(words)));
  }, [styles, cat, q]);

  // Clipping: wait for the server's answer (no flash of a redirect), then only its yes shows the page
  if (isClip && !clip.ready) return null;
  if (!studio) return <Navigate replace to={CREATE_PATH} />;

  if (isClip) {
    return (
      <div className="relative isolate min-h-full overflow-x-clip bg-[#0E1015]" data-testid="clipping-studio">
        <ClipStyles />
        {findId ? (editId ? <ClipEditor findId={findId} clipId={editId} /> : postId ? <ClipPost key={postId} findId={findId} clipId={postId} exportId={params.get("x")} /> : <ClipFolder id={findId} />)
          : demoId ? <ClipDemo id={demoId} editId={editId} />
          : newClip ? <ClipGenerate key={newClip} recipeId={newClip} />
          : <ClipHome />}
      </div>
    );
  }

  const open = (s) => { setPreview(s); trackCreate("style_previewed", { style: s.id, studio: studio.id }); };
  // (round 8) a Maestro-only template (Nightmare Wheel): "Use this template" opens Maestro with /<id> in its prompt bar
  const use = (s, variantId = null) => { setPreview(null); if (s.maestroOnly) { navigate(MAESTRO_PATH, { state: { templateId: s.id } }); return; } bar.current?.useStyle(s.id, variantId); };

  return (
    <div className="relative isolate min-h-full overflow-x-clip">
      <PageGlow />
      <div className="mx-auto w-full max-w-[1100px] px-4 pt-5 lg:px-6">
        <Link to={CREATE_PATH} className="inline-flex items-center gap-1 text-[13px] font-semibold text-white/50 hover:text-white"><ChevronLeft className="h-4 w-4" />All studios</Link>
        <h1 className="mt-2 text-[26px] font-black tracking-[-0.03em] text-white sm:text-[34px]">{studio.name.replace(/ Studio$/, "")} <Lime>Studio</Lime></h1>
        <p className="mt-1 text-[15px] text-white/80">{studio.line} Tap a template to see examples.</p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter templates">
            {chips.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${cat === c.id ? "bg-white text-black" : "bg-white/[0.06] text-white/70 hover:bg-white/[0.12]"}`}>
                {c.label} <span className={cat === c.id ? "text-black/50" : "text-white/35"}>{c.count}</span>
              </button>
            ))}
          </div>
          <label className="relative sm:ml-auto sm:w-[240px]">
            <span className="sr-only">Search templates</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" className="w-full rounded-full border border-white/10 bg-white/[0.04] py-2 pl-9 pr-3 text-[14px] text-white placeholder:text-white/35 focus:border-lime-300/40 focus:outline-none" />
          </label>
        </div>

        {shown.length ? (
          <div className={`mt-4 grid gap-3 ${studio.format === "16:9" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`} data-testid="style-grid">
            {shown.map((s, i) => <Reveal key={s.id} delay={(i % 4) * 70} className={studio.format !== "16:9" && isWide(s) ? "col-span-2" : ""}><StyleCard style={s} onOpen={open} /></Reveal>)}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-dashed border-white/10 p-8 text-center text-[14px] text-white/50">
            {styles.length ? "No template matches that search." : "Templates for this studio are coming soon."}
          </div>
        )}
        {studio.id === "long-form" && <LongFormSection />}
        <StudioTutorials studioId={studio.id} />
      </div>
      <PromptBar key={studio.id} ref={bar} studioId={studio.id} onPickTemplate={() => setPicker(true)} />
      {preview && <StylePreviewModal style={preview} onClose={() => setPreview(null)} onUse={use} />}
      {picker && <TemplatePicker studioId={studio.id} onClose={() => setPicker(false)} onPick={(s) => { setPicker(false); use(s); }} />}
    </div>
  );
}

/** a free demo folder (or one clip of it in the editor), from public/clipping/showcase/demos.json, from the showcase registry */
function ClipDemo({ id, editId }) {
  const demos = useDemos();
  if (!demos) return <div className="clip-shimmer mx-auto mt-16 h-[320px] max-w-[1100px] rounded-[28px]" />;
  const job = demos.find((d) => d.id === id);
  if (!job) return <Navigate replace to="?" />;
  return editId ? <ClipEditor findId={id} clipId={editId} demoJob={job} /> : <ClipFolder id={id} demoJob={job} />;
}

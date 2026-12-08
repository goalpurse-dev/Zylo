import { useEffect, useRef, useState } from "react";
import { AudioLines, Captions, Clapperboard, Film, ImagePlus, LayoutTemplate, Loader2, Music2, Pause, Play, Plus, Sparkles, Trash2, Type, Upload, Wand2 } from "lucide-react";
import { LAYOUTS, MUSIC, CAPTION_LANGS, HOOK_MAX } from "../../../data/clippingRequests";
import { GAMEPLAY, KOKORO_VOICES } from "../../../data/clipping";
import { uploadClipFile, checkFile, LOCAL } from "../../../lib/clippingApi";
import { useQuickGenerate, useQuickPrice } from "../../create/useQuickGenerate";
import { useAuth } from "../../../context/AuthContext";
import { Label, Seg, Toggle } from "../ui";

// eslint-disable-next-line react-refresh/only-export-components
export const TOOLS = [
  { id: "layout", label: "Layout", icon: LayoutTemplate },
  { id: "captions", label: "Captions", icon: Captions },
  { id: "text", label: "Text", icon: Type },
  { id: "upload", label: "Upload", icon: Upload },
  { id: "music", label: "Music", icon: Music2 },
  { id: "hook", label: "AI hook", icon: Wand2 },
  { id: "broll", label: "B-roll", icon: Film },
  { id: "audio", label: "Audio", icon: AudioLines },
];
const SWATCHES = ["#BEF25E", "#FFE500", "#FF5C8A", "#5CC8FF", "#FFFFFF", "#FF8A00"];

/** the right-hand tools: one panel at a time. set(patch) updates the spec; media = { path -> preview url } */
export default function Tools({ tool, spec, set, section, setSectionLayout, now, len, src, sourceFrame, media, addMedia, clipTitle }) {
  return (
    <div className="space-y-6" data-testid={`clip-tool-${tool}`}>
      {tool === "layout" && <LayoutTool spec={spec} set={set} section={section} setSectionLayout={setSectionLayout} src={src} sourceFrame={sourceFrame} />}
      {tool === "captions" && <CaptionsTool spec={spec} set={set} />}
      {tool === "text" && <TextTool spec={spec} set={set} now={now} len={len} />}
      {tool === "upload" && <UploadTool spec={spec} set={set} media={media} addMedia={addMedia} />}
      {tool === "music" && <MusicTool spec={spec} set={set} />}
      {tool === "hook" && <HookTool spec={spec} set={set} clipTitle={clipTitle} />}
      {tool === "broll" && <BrollTool spec={spec} set={set} now={now} len={len} media={media} addMedia={addMedia} />}
      {tool === "audio" && <AudioTool spec={spec} set={set} />}
    </div>
  );
}

function LayoutTool({ spec, set, section, setSectionLayout, src, sourceFrame }) {
  return (
    <>
      <div>
        <Label hint={section ? `Section ${section.i + 1}` : null}>Layout</Label>
        <div className="grid grid-cols-2 gap-2">
          {LAYOUTS.map((l) => (
            <button key={l.id} type="button" onClick={() => setSectionLayout(l.id)} title={l.hint}
              className={`rounded-[16px] border p-3 text-left transition ${section?.layout === l.id ? "border-[#BEF25E] bg-[#BEF25E]/10" : "border-white/[0.08] bg-white/[0.03] hover:border-white/25"}`}>
              <LayoutIcon id={l.id} active={section?.layout === l.id} />
              <p className="mt-2 text-[14px] font-bold text-white">{l.label}</p>
              <p className="text-[11px] leading-snug text-white/45">{l.hint}</p>
            </button>
          ))}
        </div>
        {!spec.facecam && ["split", "cutout", "gameplay", "screen"].includes(section?.layout) && <p className="mt-2 text-[12px] text-amber-200/80">Draw the facecam box below: this layout needs it.</p>}
      </div>
      {section?.layout === "gameplay" && (
        <div>
          <Label>Gameplay</Label>
          <div className="grid grid-cols-4 gap-2">
            {GAMEPLAY.map((g) => (
              <button key={g.id} type="button" onClick={() => set({ gameplay: { id: g.id } })} className={`overflow-hidden rounded-xl border-2 ${spec.gameplay?.id === g.id ? "border-[#BEF25E]" : "border-transparent"}`}>
                <img src={g.thumb} alt={g.name} className="aspect-[9/16] w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <Label hint="drag to move, corner to resize">Facecam box</Label>
        <BoxEditor src={src} frame={sourceFrame} box={spec.facecam} onChange={(b) => set({ facecam: b })} />
        <div className="mt-3"><Toggle on={spec.track} onChange={(v) => set({ track: v })} label="Track the person (Fill keeps them centred)" /></div>
      </div>
    </>
  );
}

function LayoutIcon({ id, active }) {
  const c = active ? "#BEF25E" : "rgba(255,255,255,.55)", f = active ? "rgba(190,242,94,.25)" : "rgba(255,255,255,.08)";
  const r = { fill: [[0, 0, 18, 32]], fit: [[0, 10, 18, 12]], split: [[0, 0, 18, 12], [0, 13, 18, 19]], cutout: [[0, 0, 18, 32], [4, 18, 10, 14]], gameplay: [[0, 0, 18, 32], [3, 3, 12, 9]], screen: [[0, 5, 18, 10], [4, 18, 10, 9]] }[id];
  return <svg width="22" height="36" viewBox="-1 -1 20 34">{r.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx="2" fill={i ? c : f} stroke={c} strokeWidth="1" opacity={i ? 0.9 : 1} />)}</svg>;
}

/** the facecam box on a frame of the clip (drag to move, the corner to resize) */
function BoxEditor({ src, frame, box, onChange }) {
  const el = useRef(null);
  const [drag, setDrag] = useState(null);
  const b = box ?? { x: Math.round(src.width * 0.65), y: Math.round(src.height * 0.6), w: Math.round(src.width * 0.3), h: Math.round(src.height * 0.36) };
  useEffect(() => {
    if (!drag) return undefined;
    const move = (e) => {
      const r = el.current.getBoundingClientRect(), sx = src.width / r.width, sy = src.height / r.height;
      const dx = (e.clientX - drag.x) * sx, dy = (e.clientY - drag.y) * sy;
      const n = drag.mode === "move"
        ? { ...drag.b, x: Math.max(0, Math.min(src.width - drag.b.w, drag.b.x + dx)), y: Math.max(0, Math.min(src.height - drag.b.h, drag.b.y + dy)) }
        : { ...drag.b, w: Math.max(60, Math.min(src.width - drag.b.x, drag.b.w + dx)), h: Math.max(60, Math.min(src.height - drag.b.y, drag.b.h + dy)) };
      onChange({ x: Math.round(n.x), y: Math.round(n.y), w: Math.round(n.w), h: Math.round(n.h) });
    };
    const up = () => setDrag(null);
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [drag, src, onChange]);
  const pct = (v, of) => `${(v / of) * 100}%`;
  return (
    <div ref={el} className="relative w-full overflow-hidden rounded-[14px] bg-black ring-1 ring-white/10" style={{ aspectRatio: `${src.width} / ${src.height}` }}>
      {frame ? <video src={frame} muted playsInline preload="auto" className="pointer-events-none absolute inset-0 h-full w-full object-cover" /> : <div className="clip-shimmer absolute inset-0" />}
      <div onPointerDown={(e) => setDrag({ mode: "move", x: e.clientX, y: e.clientY, b })} className={`absolute cursor-move border-2 ${box ? "border-[#BEF25E] bg-[#BEF25E]/10" : "border-dashed border-white/70 bg-white/5"}`} style={{ left: pct(b.x, src.width), top: pct(b.y, src.height), width: pct(b.w, src.width), height: pct(b.h, src.height) }}>
        <div onPointerDown={(e) => { e.stopPropagation(); setDrag({ mode: "size", x: e.clientX, y: e.clientY, b }); }} className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-full bg-[#BEF25E] ring-2 ring-black" />
      </div>
      {!box && <button type="button" onClick={() => onChange(b)} className="absolute bottom-2 left-2 rounded-full bg-white px-3 py-1 text-[12px] font-bold text-black">Use this box</button>}
    </div>
  );
}

function CaptionsTool({ spec, set }) {
  const c = spec.captions;
  const cap = (p) => set({ captions: { ...c, ...p } });
  return (
    <>
      <Toggle on={c.on} onChange={(v) => cap({ on: v })} label="Captions" />
      {c.on && (
        <>
          <div>
            <Label>Style</Label>
            <div className="grid grid-cols-2 gap-2">
              {[["bold", "Bold white"], ["yellow", "Word pop"], ["big", "Big centre"], ["pop", "Pop words"]].map(([id, label]) => (
                <button key={id} type="button" onClick={() => cap({ style: id })} className={`rounded-[14px] border px-2 py-3 text-center transition ${c.style === id ? "border-[#BEF25E] bg-[#BEF25E]/10" : "border-white/[0.08] bg-white/[0.03] hover:border-white/25"}`}>
                  {id === "pop" ? <span className="block text-[19px] text-white" style={{ fontFamily: "ClipLilita, 'Lilita One', sans-serif", WebkitTextStroke: "3px #000", paintOrder: "stroke fill" }}>so <span style={{ color: "#FF5FB4" }}>good</span></span> : <span className="block text-[18px] uppercase text-white" style={{ fontFamily: "ClipAnton, Anton, Impact, sans-serif", WebkitTextStroke: "3px #000", paintOrder: "stroke fill" }}>{id === "yellow" ? <>so <span style={{ color: "#FFE500" }}>good</span></> : id === "big" ? "WOW" : "so good"}</span>}
                  <span className="mt-1 block text-[11px] font-semibold text-white/50">{label}</span>
                </button>
              ))}
            </div>
          </div>
          <div><Label hint={`${Math.round(c.size * 100)}%`}>Size</Label><input type="range" min={0.6} max={1.6} step={0.05} value={c.size} onChange={(e) => cap({ size: Number(e.target.value) })} className="w-full accent-[#BEF25E]" /></div>
          <div><Label>Position</Label><Seg value={c.position} onChange={(v) => cap({ position: v })} options={[{ id: "top", label: "Top" }, { id: "middle", label: "Middle" }, { id: "bottom", label: "Bottom" }]} /></div>
          <div><Label>Language</Label><Seg small value={c.lang} onChange={(v) => cap({ lang: v })} options={CAPTION_LANGS.map((l) => ({ id: l.id, label: l.label }))} />{c.lang === "en" && spec.language && spec.language !== "en" && <p className="mt-1.5 text-[12px] text-white/45">Translated from {spec.language.toUpperCase()} when you export (the preview shows the spoken words).</p>}</div>
          <div><Label>Keyword colour</Label><div className="flex gap-2">{SWATCHES.map((s) => <button key={s} type="button" onClick={() => cap({ keywordColor: s })} aria-label={s} className={`h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-[#141414] ${c.keywordColor === s ? "ring-white" : "ring-transparent"}`} style={{ background: s }} />)}</div><p className="mt-1.5 text-[12px] text-white/40">{c.keywords.length ? `${c.keywords.length} keywords: ${c.keywords.slice(0, 6).join(", ").toLowerCase()}` : "Pick keywords in the transcript."}</p></div>
          <Toggle on={c.emojis} onChange={(v) => cap({ emojis: v })} label="Emojis on big words" />
        </>
      )}
    </>
  );
}

function TextTool({ spec, set, now, len }) {
  const upd = (i, p) => set({ texts: spec.texts.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <>
      <button type="button" onClick={() => set({ texts: [...spec.texts, { text: "Your text", s: +now.toFixed(2), e: +Math.min(len, now + 3).toFixed(2), y: 0.15, size: 72, color: "#FFFFFF" }] })} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white py-2.5 text-[14px] font-extrabold text-black"><Plus className="h-4 w-4" />Add text at the playhead</button>
      {spec.texts.map((x, i) => (
        <div key={i} className="rounded-[16px] bg-white/[0.04] p-3">
          <div className="flex gap-2">
            <input value={x.text} maxLength={120} onChange={(e) => upd(i, { text: e.target.value })} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-[14px] text-white focus:border-[#BEF25E]/60 focus:outline-none" />
            <button type="button" onClick={() => set({ texts: spec.texts.filter((_, j) => j !== i) })} aria-label="Remove text" className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.07] text-white/70"><Trash2 className="h-4 w-4" /></button>
          </div>
          <div className="mt-2 flex items-center gap-2">{SWATCHES.map((s) => <button key={s} type="button" onClick={() => upd(i, { color: s })} aria-label={s} className={`h-6 w-6 rounded-full ring-2 ${x.color === s ? "ring-white" : "ring-transparent"}`} style={{ background: s }} />)}</div>
          <label className="mt-2 block text-[12px] text-white/50">Height<input type="range" min={0.05} max={0.9} step={0.01} value={x.y} onChange={(e) => upd(i, { y: Number(e.target.value) })} className="w-full accent-[#BEF25E]" /></label>
          <label className="block text-[12px] text-white/50">Size<input type="range" min={30} max={160} step={2} value={x.size} onChange={(e) => upd(i, { size: Number(e.target.value) })} className="w-full accent-[#BEF25E]" /></label>
          <p className="text-[12px] text-white/40">{x.s.toFixed(1)} s – {x.e.toFixed(1)} s</p>
        </div>
      ))}
    </>
  );
}

function FilePick({ label, accept, kind, onDone, busyLabel }) {
  const inp = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const go = async (f) => {
    if (!f) return;
    setErr(null); setBusy(true);
    try { checkFile(f, kind === "image" ? "media" : "video"); const up = await uploadClipFile(f); onDone(up.path, URL.createObjectURL(f)); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <button type="button" onClick={() => inp.current?.click()} className="inline-flex w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-white/20 bg-white/[0.02] py-3 text-[14px] font-semibold text-white/85 hover:border-white/40">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{busy ? busyLabel ?? "Uploading…" : label}
      </button>
      <input ref={inp} type="file" accept={accept} className="hidden" onChange={(e) => { go(e.target.files?.[0]); e.target.value = ""; }} />
      {err && <p className="mt-1 text-[12px] text-red-300">{err}</p>}
    </div>
  );
}

function UploadTool({ spec, set, media, addMedia }) {
  return (
    <>
      <div>
        <Label>Logo</Label>
        {spec.logo ? (
          <div className="flex items-center gap-3 rounded-[14px] bg-white/[0.04] p-3">
            {media[spec.logo.path] && <img src={media[spec.logo.path]} alt="" className="h-10 w-10 rounded object-contain" />}
            <Seg small value={spec.logo.corner} onChange={(v) => set({ logo: { ...spec.logo, corner: v } })} options={[{ id: "tl", label: "↖" }, { id: "tr", label: "↗" }, { id: "bl", label: "↙" }, { id: "br", label: "↘" }]} />
            <button type="button" onClick={() => set({ logo: null })} aria-label="Remove logo" className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]"><Trash2 className="h-4 w-4 text-white/70" /></button>
          </div>
        ) : <FilePick label="Add a logo (png, jpg)" accept=".png,.jpg,.jpeg,.webp" kind="image" onDone={(path, url) => { addMedia(path, url); set({ logo: { path, corner: "tr" } }); }} />}
      </div>
      {[["intro", "Intro"], ["outro", "Outro"]].map(([k, label]) => (
        <div key={k}>
          <Label hint="up to 10 s">{label}</Label>
          {spec[k] ? (
            <div className="flex items-center gap-3 rounded-[14px] bg-white/[0.04] p-3"><Clapperboard className="h-5 w-5 text-[#BEF25E]" /><span className="text-[14px] text-white/80">{label} added</span><button type="button" onClick={() => set({ [k]: null })} aria-label={`Remove ${label}`} className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]"><Trash2 className="h-4 w-4 text-white/70" /></button></div>
          ) : <FilePick label={`Add an ${label.toLowerCase()} video`} accept=".mp4,.mov,.webm" kind="video" onDone={(path, url) => { addMedia(path, url); set({ [k]: { path } }); }} />}
        </div>
      ))}
    </>
  );
}

function MusicTool({ spec, set }) {
  const [hear, setHear] = useState(null);
  const a = useRef(null);
  useEffect(() => () => a.current?.pause(), []);
  const listen = (id) => {
    if (hear === id) { a.current?.pause(); setHear(null); return; }
    a.current?.pause(); a.current = new Audio(`/clipping/music/${id}.m4a`); a.current.volume = 0.6; a.current.play().catch(() => {}); setHear(id);
  };
  return (
    <>
      <div className="space-y-2">
        <button type="button" onClick={() => set({ music: { ...spec.music, id: null } })} className={`w-full rounded-[14px] border p-3 text-left text-[14px] font-semibold ${!spec.music.id ? "border-[#BEF25E] bg-[#BEF25E]/10 text-white" : "border-white/[0.08] text-white/70"}`}>No music</button>
        {MUSIC.map((m) => (
          <div key={m.id} className={`flex items-center gap-3 rounded-[14px] border p-2.5 ${spec.music.id === m.id ? "border-[#BEF25E] bg-[#BEF25E]/10" : "border-white/[0.08]"}`}>
            <button type="button" onClick={() => listen(m.id)} aria-label={`Listen to ${m.name}`} className="grid h-9 w-9 place-items-center rounded-full bg-white text-black">{hear === m.id ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}</button>
            <button type="button" onClick={() => set({ music: { ...spec.music, id: m.id } })} className="flex-1 text-left"><span className="block text-[14px] font-bold text-white">{m.name}</span><span className="text-[12px] text-white/45">{m.mood} · royalty-free</span></button>
          </div>
        ))}
      </div>
      {spec.music.id && <div><Label hint={`${spec.music.volume}%`}>Music volume</Label><input type="range" min={5} max={60} step={5} value={spec.music.volume} onChange={(e) => set({ music: { ...spec.music, volume: Number(e.target.value) } })} className="w-full accent-[#BEF25E]" /><p className="mt-1 text-[12px] text-white/40">It ducks under the talking automatically.</p></div>}
    </>
  );
}

function HookTool({ spec, set, clipTitle }) {
  const h = spec.hook;
  const hk = (p) => set({ hook: { ...h, ...p } });
  return (
    <>
      <Toggle on={h.on} onChange={(v) => hk({ on: v, text: h.text || clipTitle || "" })} label="Hook title card at the start" />
      <div>
        <Label hint={`${h.text.length}/${HOOK_MAX}`}>Hook text</Label>
        <textarea value={h.text} maxLength={HOOK_MAX} rows={2} onChange={(e) => hk({ text: e.target.value, on: true })} placeholder="He did NOT expect this…" className="w-full resize-none rounded-[14px] border border-white/10 bg-black/40 px-3 py-2.5 text-[15px] font-bold text-white focus:border-[#BEF25E]/60 focus:outline-none" />
        {clipTitle && h.text !== clipTitle && <button type="button" onClick={() => hk({ text: clipTitle, on: true })} className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold text-[#BEF25E]"><Sparkles className="h-3.5 w-3.5" />Use the AI title</button>}
      </div>
      <div><Label hint={`${h.seconds.toFixed(1)} s`}>Show for</Label><input type="range" min={1} max={5} step={0.5} value={h.seconds} onChange={(e) => hk({ seconds: Number(e.target.value) })} className="w-full accent-[#BEF25E]" /></div>
      <div>
        <Label>Read it out (free voice)</Label>
        <select value={h.voice ?? ""} onChange={(e) => hk({ voice: e.target.value || null })} className="w-full rounded-[14px] border border-white/10 bg-black/40 px-3 py-2.5 text-[14px] text-white">
          <option value="">No voice</option>
          {KOKORO_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
      </div>
    </>
  );
}

function BrollTool({ spec, set, now, len, media, addMedia }) {
  const { user } = useAuth() ?? {};
  const q = useQuickGenerate("clipping-broll");
  const [prompt, setPrompt] = useState("");
  const price = useQuickPrice("image", "9:16", 5);
  const add = (item) => set({ broll: [...spec.broll, { ...item, s: +now.toFixed(2), e: +Math.min(len, now + 2.5).toFixed(2), fit: "full" }] });
  const upd = (i, p) => set({ broll: spec.broll.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <>
      <FilePick label="Upload a picture or video" accept=".png,.jpg,.jpeg,.webp,.mp4,.mov,.webm" kind="any" onDone={(path, url) => { addMedia(path, url); add({ path, kind: /\.(mp4|mov|webm)$/i.test(path) ? "video" : "image" }); }} />
      <div className="rounded-[16px] bg-white/[0.04] p-3">
        <Label hint={price?.credits != null ? `${price.credits} credits` : null}>Generate with Quick Generate</Label>
        {LOCAL ? <p className="text-[12px] text-white/45">Works on the live site (local tests never call paid makers).</p> : (
          <>
            <div className="flex gap-2">
              <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="a gaming setup with neon lights" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-[14px] text-white focus:border-[#BEF25E]/60 focus:outline-none" />
              <button type="button" disabled={!prompt.trim() || !user} onClick={() => q.start({ mode: "image", prompt: prompt.trim(), size: "9:16" }, { credits: price?.credits ?? 0, balance: price?.balance ?? 0 })} className="rounded-full bg-white px-4 text-[13px] font-extrabold text-black disabled:opacity-30">Make</button>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {q.items.slice(0, 6).map((m) => (
                <button key={m.id} type="button" disabled={m.status !== "done"} onClick={() => add({ url: m.url, kind: m.mode === "video" ? "video" : "image" })} className="relative aspect-[9/16] overflow-hidden rounded-xl bg-white/[0.06]">
                  {m.status === "done" ? <img src={m.url} alt={m.prompt} className="h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center text-[11px] text-white/50">{m.status === "making" ? <Loader2 className="h-4 w-4 animate-spin" /> : m.error ?? "…"}</span>}
                  {m.status === "done" && <span className="absolute bottom-1 left-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-black">Add</span>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {spec.broll.map((b, i) => (
        <div key={i} className="flex items-center gap-3 rounded-[14px] bg-white/[0.04] p-2.5">
          <div className="h-14 w-8 shrink-0 overflow-hidden rounded-md bg-black">{(media[b.path] ?? b.url) && (b.kind === "image" ? <img src={media[b.path] ?? b.url} alt="" className="h-full w-full object-cover" /> : <video src={media[b.path] ?? b.url} muted className="h-full w-full object-cover" />)}</div>
          <div className="min-w-0 flex-1 text-[12px] text-white/60">
            {b.s.toFixed(1)}–{b.e.toFixed(1)} s
            <Seg small value={b.fit} onChange={(v) => upd(i, { fit: v })} options={[{ id: "full", label: "Full" }, { id: "top", label: "Top half" }]} className="mt-1" />
          </div>
          <button type="button" onClick={() => set({ broll: spec.broll.filter((_, j) => j !== i) })} aria-label="Remove b-roll" className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.07]"><Trash2 className="h-4 w-4 text-white/70" /></button>
        </div>
      ))}
    </>
  );
}

function AudioTool({ spec, set }) {
  return (
    <>
      <Toggle on={spec.enhance} onChange={(v) => set({ enhance: v })} label="Audio enhance" />
      <p className="text-[13px] leading-relaxed text-white/55">Removes background hiss and hum, evens out loud and quiet parts. Every export is also levelled to the loudness TikTok, Reels and Shorts expect (-14 LUFS).</p>
    </>
  );
}

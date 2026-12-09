// BRAND KIT (owner 2026-12-07): logo, intro, outro and caption style, saved once (on this device, per account) and applied
// to every clip: the generate page picks one, the editor applies it to that folder's clips (src/lib/clipStudio.js).
import { useRef, useState } from "react";
import { CaptionSample } from "./media";
import { Check, ChevronDown, Clapperboard, ImagePlus, Loader2, Palette, Pencil, Plus, Trash2 } from "lucide-react";
import { checkFile, uploadClipFile } from "../../lib/clippingApi";
import { emptyKit, imageThumb, useBrandKits } from "../../lib/clipStudio";
import { Label, MenuOption, Modal, Popover, Primary, Seg, Tile, Toggle, usePopover } from "./ui";

const SWATCHES = ["#BEF25E", "#FFE500", "#FF5C8A", "#5CC8FF", "#FFFFFF", "#FF8A00"];
const STYLES = [["pop", "Pop words"], ["bold", "Bold white"], ["yellow", "Yellow word"], ["big", "Big centre"]];

/** the "Brand kit" tile with its menu (pick / new / edit) */
export function BrandKitTile({ value, onChange }) {
  const { kits, kit } = useBrandKits();
  const [open, setOpen, toggle] = usePopover();
  const btn = useRef(null);
  const [editing, setEditing] = useState(null); // a kit (new or existing)
  const current = kit(value);
  return (
    <div className="relative min-w-0">
      <Tile as="button" ref={btn} type="button" onClick={toggle} aria-expanded={open} className="flex h-[76px] w-full min-w-0 items-center justify-between gap-3 py-2 pl-4 pr-3 text-left transition hover:bg-white/[0.1]" data-testid="clip-brandkit-tile">
        <span className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-[#BEF25E]/15 text-[#BEF25E]">{current?.logo?.thumb ? <img src={current.logo.thumb} alt="" className="h-full w-full object-contain p-1" /> : <Palette className="h-5 w-5" />}</span>
          <span className="min-w-0"><span className="block text-[12px] text-white/50">Brand kit</span><span className="block truncate text-[15px] font-medium text-white">{current?.name ?? "None"}</span></span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-white/60 transition ${open ? "rotate-180" : ""}`} />
      </Tile>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} align="end" width={300} testid="clip-brandkit-menu">
          <MenuRow active={!value} onClick={() => { onChange(null); setOpen(false); }}>No brand kit</MenuRow>
          {kits.map((k) => (
            <div key={k.id} className="flex items-center">
              <MenuRow active={value === k.id} onClick={() => { onChange(k.id); setOpen(false); }}>{k.name}</MenuRow>
              <button type="button" onClick={() => { setEditing(k); setOpen(false); }} aria-label={`Edit ${k.name}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white/50 hover:bg-white/10 hover:text-white"><Pencil className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <button type="button" onClick={() => { setEditing(emptyKit()); setOpen(false); }} className="mt-1 flex w-full items-center gap-2 rounded-[10px] px-3 py-2.5 text-left text-[14px] font-medium text-[#BEF25E] hover:bg-white/[0.06]" data-testid="clip-brandkit-new"><Plus className="h-4 w-4" />New brand kit</button>
      </Popover>
      {editing && <BrandKitModal kit={editing} onClose={() => setEditing(null)} onSaved={(k) => { onChange(k.id); setEditing(null); }} />}
    </div>
  );
}
const MenuRow = ({ active, onClick, children }) => <MenuOption active={active} onClick={onClick} className="min-w-0 flex-1"><span className="block truncate">{children}</span></MenuOption>;

/** make or change one kit */
export function BrandKitModal({ kit: start, onClose, onSaved }) {
  const { save, remove, kit } = useBrandKits();
  const [k, setK] = useState(start);
  const exists = !!kit(start.id);
  const set = (p) => setK((x) => ({ ...x, ...p }));
  const cap = (p) => setK((x) => ({ ...x, captions: { ...x.captions, ...p } }));
  return (
    <Modal title={exists ? "Edit brand kit" : "New brand kit"} sub="Set your logo, intro, outro and caption look once. Pick the kit when you make clips and every clip gets it." onClose={onClose} width={600}
      footer={(
        <div className="flex items-center justify-between gap-3">
          {exists ? <button type="button" onClick={() => { remove(k.id); onClose(); }} className="inline-flex items-center gap-1.5 text-[14px] text-white/50 hover:text-red-300"><Trash2 className="h-4 w-4" />Delete</button> : <span />}
          <Primary onClick={() => { const kitOut = { ...k, name: k.name.trim() || "My brand" }; save(kitOut); onSaved?.(kitOut); }} className="!h-11" data-testid="clip-brandkit-save">Save brand kit</Primary>
        </div>
      )}>
      <div className="space-y-5" data-testid="clip-brandkit-modal">
        <div><Label>Name</Label><input value={k.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} className="h-12 w-full rounded-[14px] border border-white/10 bg-black/20 px-4 text-[15px] text-white focus:border-white/60 focus:outline-none" /></div>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <MediaSlot label="Logo" kind="image" value={k.logo} preview={k.logo?.thumb} onChange={(logo) => set({ logo })} />
          <MediaSlot label="Intro" kind="video" value={k.intro} onChange={(intro) => set({ intro })} />
          <MediaSlot label="Outro" kind="video" value={k.outro} onChange={(outro) => set({ outro })} />
        </div>
        {k.logo && <div><Label>Logo corner</Label><Seg small value={k.corner} onChange={(corner) => set({ corner })} options={[{ id: "tl", label: "Top left" }, { id: "tr", label: "Top right" }, { id: "bl", label: "Bottom left" }, { id: "br", label: "Bottom right" }]} /></div>}
        <div>
          <Label>Caption style</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Caption style">
            {STYLES.map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={k.captions.style === id} onClick={() => cap({ style: id })} className={`overflow-hidden rounded-[14px] border text-center transition active:scale-[.98] ${k.captions.style === id ? "border-[#BEF25E] ring-2 ring-[#BEF25E]/30" : "border-white/[0.08] hover:border-white/25"}`} data-testid={`clip-kit-style-${id}`}>
                <CaptionSample style={id} accent={k.captions.keywordColor} scale={Math.min(1.25, k.captions.size)} className="h-[64px] w-full" />
                <span className="block py-1.5 text-[12px] text-white/60">{label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label hint={`${Math.round(k.captions.size * 100)}%`}>Caption size</Label><input type="range" min={0.6} max={1.6} step={0.05} value={k.captions.size} onChange={(e) => cap({ size: Number(e.target.value) })} className="w-full accent-[#BEF25E]" /></div>
          <div><Label>Position</Label><Seg small value={k.captions.position} onChange={(position) => cap({ position })} options={[{ id: "top", label: "Top" }, { id: "middle", label: "Middle" }, { id: "bottom", label: "Bottom" }]} /></div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">{SWATCHES.map((s) => <button key={s} type="button" onClick={() => cap({ keywordColor: s })} aria-label={`Keyword colour ${s}`} className={`h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-[#262626] ${k.captions.keywordColor === s ? "ring-white" : "ring-transparent"}`} style={{ background: s }} />)}</div>
          <Toggle on={k.captions.emojis} onChange={(emojis) => cap({ emojis })} label="Emojis" />
        </div>
      </div>
    </Modal>
  );
}

function MediaSlot({ label, kind, value, preview, onChange }) {
  const inp = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const take = async (f) => {
    if (!f) return;
    setErr(null); setBusy(true);
    try {
      checkFile(f, kind === "image" ? "media" : "video");
      const up = await uploadClipFile(f);
      onChange({ path: up.path, uploadId: up.uploadId ?? null, name: f.name, ...(kind === "image" ? { thumb: await imageThumb(f) } : {}) });
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div>
      <Label>{label}</Label>
      <button type="button" onClick={() => (value ? onChange(null) : inp.current?.click())} className={`group relative grid h-[92px] w-full place-items-center overflow-hidden rounded-[16px] border text-center transition ${value ? "border-white/10 bg-white/[0.05]" : "border-dashed border-white/[0.18] hover:border-white/40 hover:bg-white/[0.04]"}`}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin text-white/60" />
          : value ? (preview ? <img src={preview} alt="" className="h-full w-full object-contain p-3" /> : <span className="flex flex-col items-center gap-1 px-2 text-[12px] text-white/70"><Clapperboard className="h-5 w-5 text-[#BEF25E]" /><span className="line-clamp-2 break-all">{value.name}</span></span>)
          : <span className="flex flex-col items-center gap-1 text-[12px] text-white/55"><ImagePlus className="h-5 w-5" />{kind === "image" ? "png, jpg" : "mp4, up to 10 s"}</span>}
        {value && !busy && <span className="absolute inset-0 hidden place-items-center bg-black/60 text-[12px] font-medium text-white group-hover:grid">Remove</span>}
      </button>
      <input ref={inp} type="file" accept={kind === "image" ? ".png,.jpg,.jpeg,.webp" : ".mp4,.mov,.webm"} className="hidden" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      {err && <p className="mt-1 text-[12px] text-red-300">{err}</p>}
    </div>
  );
}

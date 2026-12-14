// VOICE PICKER (owner 2026-12-09): the free Kokoro voices as a list where every voice has a ▶ that plays a short sample.
// The samples were made once (scripts/clipping/voiceSamples.mjs -> public/clipping/voices/<id>.mp3), never per click.
// One sample plays at a time (one shared <audio>); closing the list stops it.
// (owner 2026-12-15) Reddit / Document Story: a second group, "Studio voices" (Gemini), for the accounts the server lets
// in (clipping-api price answer geminiVoices; GEMINI_TTS_ACCESS, default the owner). Their samples are the owner-approved
// test clips (public/clipping/voices/<preview>.mp3), never made per click. Same price as the free voices.
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { KOKORO_VOICES } from "../../data/clipping";
import { PillButton, Popover, usePopover } from "./ui";

const voiceSample = (id) => `/clipping/voices/${id}.mp3`;
const sampleOf = (v) => voiceSample(v.preview ?? v.id);
let shared = null; // the one sample player on the page
const player = () => { if (!shared && typeof Audio !== "undefined") { shared = new Audio(); shared.preload = "none"; } return shared; };

/** play / stop one voice's sample; returns the id that is playing (or null) */
function useSample() {
  const [playing, setPlaying] = useState(null);
  useEffect(() => {
    const a = player();
    if (!a) return undefined;
    const stop = () => setPlaying(null);
    a.addEventListener("ended", stop); a.addEventListener("pause", stop);
    return () => { a.removeEventListener("ended", stop); a.removeEventListener("pause", stop); a.pause(); };
  }, []);
  const toggle = (v) => {
    const a = player(), id = v.id;
    if (!a) return;
    if (playing === id) { a.pause(); return; }
    a.pause(); a.src = sampleOf(v); a.currentTime = 0;
    a.play().then(() => setPlaying(id)).catch(() => setPlaying(null));
  };
  const stop = () => player()?.pause();
  return { playing, toggle, stop };
}

/** extra: the Gemini voices offered to this account for this template ([] = none, the free list only) */
export default function VoicePicker({ value, onChange, extra = [] }) {
  const [open, setOpen, toggleOpen] = usePopover();
  const btn = useRef(null);
  const { playing, toggle, stop } = useSample();
  const all = [...KOKORO_VOICES, ...extra];
  const cur = all.find((v) => v.id === value) ?? KOKORO_VOICES[0];
  const studio = extra.some((v) => v.id === cur.id);
  useEffect(() => { if (!open) stop(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px] text-white/75">
      <span>{studio ? "Voice (studio)" : "Voice (free)"}</span>
      <PillButton ref={btn} open={open} onClick={toggleOpen} value={cur.label} className="!h-9 !text-[13px]" data-testid="clip-voice" />
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} width={280} role="listbox" testid="clip-voice-menu">
        {extra.length > 0 && <p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-white/40">Free voices</p>}
        {all.map((v, i) => {
          const on = v.id === value, live = playing === v.id;
          const head = extra.length > 0 && i === KOKORO_VOICES.length;
          return (
            <div key={v.id} className="contents">
            {head && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-white/40" data-testid="clip-voice-studio-head">Studio voices</p>}
            <div className={`flex items-center gap-1 rounded-[10px] pr-1 transition ${on ? "bg-white/[0.07]" : "hover:bg-white/[0.05]"}`}>
              <button type="button" onClick={() => toggle(v)} aria-label={`${live ? "Stop" : "Play"} ${v.label} sample`} data-testid={`clip-voice-play-${v.id}`}
                className={`ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-full transition active:scale-95 ${live ? "bg-[#BEF25E] text-black" : "bg-white/10 text-white hover:bg-white/20"}`}>
                {live ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
              </button>
              <button type="button" role="option" aria-selected={on} onClick={() => { onChange(v.id); setOpen(false); }} data-testid={`clip-voice-${v.id}`}
                className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2 py-2.5 text-left text-[14px] text-white/90">
                <span className="truncate">{v.label}</span>
                {live && <span className="flex h-3 items-end gap-[2px]" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="w-[3px] animate-pulse rounded-full bg-[#BEF25E]" style={{ height: `${[60, 100, 75][i]}%`, animationDelay: `${i * 0.2}s` }} />)}</span>}
                {on && !live && <svg width="16" height="16" viewBox="0 0 24 24" className="shrink-0" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#BEF25E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </button>
            </div>
            </div>
          );
        })}
        <p className="px-3 pb-1 pt-2 text-[11px] text-white/40">Press ▶ to hear a voice. Pick one to use it.</p>
      </Popover>
    </div>
  );
}

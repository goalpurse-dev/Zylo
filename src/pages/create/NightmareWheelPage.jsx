// NIGHTMARE WHEEL template page (owner 2026-12-06 round 8): /create/nightmare-wheel. Built like Scary Stories' page
// flow: examples, then every option (the nightmare and the savior from the real roster cards, a SPIN that plays the
// reels, the room, the length with its price, your own situation), then the same job card as Maestro (price before
// Start, not-enough-credits + Buy credits, the stills review with the fix round, the final video).
// ONE SWITCH: only on useNightmareWheelAccess()'s yes (NIGHTMARE_WHEEL_ACCESS); anyone else is sent to Short Form.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ChevronLeft, Dices, Loader2, Volume2, VolumeX } from "lucide-react";
import { NIGHTMARE_WHEEL, studioPath } from "../../data/styles";
import { PageGlow } from "../../components/create/PageGlow";
import NightmareWheelCard from "../../components/maestro/NightmareWheelCard";
import { call } from "../../lib/nightmareWheelApi";
import { CAST, pairInfo, spin } from "../../lib/nightmareWheelPairs";
import { useNightmareWheelAccess } from "../../lib/nightmareWheelAccess";
import { trackCreate } from "../../components/create/useCatalog";

const LENGTHS = [60, 90, 120];
const PAGE_KEY = "template-page";

function Examples() {
  const [i, setI] = useState(0);
  const [muted, setMuted] = useState(true);
  const ex = NIGHTMARE_WHEEL.examples;
  return (
    <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:thin]" data-testid="nw-examples">
      {ex.map((v, n) => (
        <div key={v.src} className={`relative aspect-[9/16] w-[150px] shrink-0 overflow-hidden rounded-2xl border bg-black sm:w-[190px] ${n === i ? "border-red-400/70" : "border-white/10"}`}>
          <video src={v.src} poster={v.poster} muted={n !== i || muted} loop playsInline autoPlay={n === i} preload={n === i ? "auto" : "none"} onClick={() => setI(n)} className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2 pt-8 text-[12px] font-bold text-white">{v.label}</div>
          {n === i && <button type="button" onClick={() => setMuted((m) => !m)} className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white" aria-label={muted ? "Sound on" : "Sound off"}>{muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>}
        </div>
      ))}
    </div>
  );
}

/** one roster card button: the real card picture (name + power on it); greyed with the reason when the pair can't work */
function CastCard({ c, on, info, onPick }) {
  const off = info && !info.ok;
  return (
    <button type="button" role="radio" aria-checked={on} disabled={off} onClick={() => onPick(c.id)} title={info?.reason || c.rule}
      className={`group relative rounded-2xl p-1 text-left transition ${on ? "bg-white/[0.14] ring-2 ring-lime-300" : info?.good ? "bg-lime-300/[0.08] ring-1 ring-lime-300/50" : "hover:bg-white/[0.06]"} ${off ? "cursor-not-allowed opacity-35 grayscale" : ""}`}
      data-testid={`nw-pick-${c.id}`}>
      <img src={c.card} alt={c.name} className="w-full" loading="lazy" />
      {info?.good && !on && <span className="absolute right-1.5 top-1.5 rounded-full bg-lime-300 px-1.5 py-0.5 text-[9.5px] font-black text-[#11150D]">GOOD PAIR</span>}
      {off && <span className="mt-0.5 block px-1 text-[10.5px] leading-tight text-white/80">{info.reason}</span>}
    </button>
  );
}

/** the two reels (like the video's hook): fast, then slowing down onto the picks */
function Reels({ result, onDone }) {
  const strip = (side, pick) => {
    const pool = CAST[side];
    const cards = Array.from({ length: 26 }, (_, k) => pool[(k * 7 + side.length) % pool.length]);
    cards[22] = pool.find((c) => c.id === pick);
    return cards;
  };
  const top = useMemo(() => strip("nightmares", result.nightmare), [result]);
  const bottom = useMemo(() => strip("saviors", result.savior), [result]);
  const [go, setGo] = useState(false);
  useEffect(() => { const a = requestAnimationFrame(() => setGo(true)); const t = setTimeout(onDone, 3600); return () => { cancelAnimationFrame(a); clearTimeout(t); }; }, [onDone]);
  const W = 120; // card + gap px
  const row = (cards, delay, color, label) => (
    <div className="relative">
      <p className={`mb-1 text-center text-[11px] font-black tracking-[0.2em] ${color}`}>{label}</p>
      <div className="relative mx-auto h-[170px] w-full max-w-[600px] overflow-hidden rounded-2xl bg-black/50">
        <div className="absolute left-1/2 top-2 flex gap-[10px]" style={{ transform: `translateX(${go ? -(22 * W + 55) : -55}px)`, transition: `transform 2.9s cubic-bezier(.08,.7,.12,1) ${delay}s` }}>
          {cards.map((c, k) => <img key={k} src={c.card} alt="" className="h-[150px] w-[110px] shrink-0 object-contain" />)}
        </div>
        <div className="pointer-events-none absolute inset-y-1 left-1/2 w-[124px] -translate-x-1/2 rounded-xl border-2 border-white/80 shadow-[0_0_30px_rgba(255,255,255,.35)]" />
      </div>
    </div>
  );
  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-gradient-to-b from-red-950/40 to-blue-950/40 p-3" data-testid="nw-reels">
      {row(top, 0, "text-red-300", "WHAT HUNTS YOU")}
      {row(bottom, 0.45, "text-sky-300", "WHAT SAVES YOU")}
    </div>
  );
}

export default function NightmareWheelPage() {
  const access = useNightmareWheelAccess();
  const [nightmare, setNightmare] = useState(null);
  const [savior, setSavior] = useState(null);
  const [room, setRoom] = useState("auto");
  const [length, setLength] = useState(60);
  const [situation, setSituation] = useState("");
  const [spinning, setSpinning] = useState(null);
  const [price, setPrice] = useState(null);
  const [cardRun, setCardRun] = useState(0);
  const cardBox = useRef(null);
  useEffect(() => { document.title = "Nightmare Wheel | Zyvo"; }, []);
  useEffect(() => { if (access.allowed) call("price").then(setPrice).catch(() => setPrice(null)); }, [access.allowed]);

  if (!access.ready) return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-white/50" /></div>;
  if (!access.allowed) return <Navigate replace to={studioPath("short-form")} />;

  const pickN = (id) => { setNightmare(id === nightmare ? null : id); if (savior && !pairInfo(id, savior).ok) setSavior(null); };
  const pickS = (id) => setSavior(id === savior ? null : id);
  const doSpin = () => { const r = spin({ keepNightmare: null, keepSavior: null }); setSpinning(r); trackCreate("nw_spin", { style: "nightmare-wheel" }); };
  const landed = () => { if (!spinning) return; setNightmare(spinning.nightmare); setSavior(spinning.savior); setSpinning(null); };
  const both = nightmare && savior;
  const params = { nightmare: nightmare ?? "spin", savior: savior ?? "spin", room, length, situation: situation.trim() || null };
  const pair = both ? pairInfo(nightmare, savior) : null;

  return (
    <div className="relative isolate min-h-full overflow-x-clip pb-24">
      <PageGlow />
      <div className="mx-auto w-full max-w-[1100px] px-4 pt-5 lg:px-6" data-testid="nw-page">
        <Link to={`${studioPath("short-form")}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-white/50 hover:text-white"><ChevronLeft className="h-4 w-4" />Short Form Studio</Link>
        <h1 className="mt-2 text-[28px] font-black tracking-[-0.03em] text-white sm:text-[36px]">Nightmare <span className="text-red-400">Wheel</span></h1>
        <p className="mt-1 max-w-[70ch] text-[15px] text-white/80">{NIGHTMARE_WHEEL.pitch} <span className="font-semibold text-lime-200">{NIGHTMARE_WHEEL.priceLabel}</span>.</p>
        <div className="mt-4"><Examples /></div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" onClick={doSpin} disabled={Boolean(spinning)} className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-5 py-3 text-[15px] font-black text-white shadow-[0_0_28px_rgba(255,60,60,.3)] hover:bg-red-400 disabled:opacity-60" data-testid="nw-spin">
            <Dices className="h-5 w-5" /> {spinning ? "Spinning…" : "SPIN both wheels"}
          </button>
          <span className="text-[13px] text-white/60">or pick them yourself below. Famous legends come up more often.</span>
        </div>
        {spinning && <Reels result={spinning} onDone={landed} />}

        <section className="mt-6">
          <h2 className="text-[13px] font-black tracking-[0.16em] text-red-300">1. YOUR NIGHTMARE <span className="font-semibold tracking-normal text-white/50">(what hunts you)</span></h2>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6" role="radiogroup" aria-label="Pick your nightmare">
            {CAST.nightmares.map((c) => <CastCard key={c.id} c={c} on={c.id === nightmare} info={savior ? pairInfo(c.id, savior) : null} onPick={pickN} />)}
          </div>
        </section>
        <section className="mt-6">
          <h2 className="text-[13px] font-black tracking-[0.16em] text-sky-300">2. YOUR SAVIOR <span className="font-semibold tracking-normal text-white/50">(what saves you: its power hits the nightmare's weakness)</span></h2>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5" role="radiogroup" aria-label="Pick your savior">
            {CAST.saviors.map((c) => <CastCard key={c.id} c={c} on={c.id === savior} info={nightmare ? pairInfo(nightmare, c.id) : null} onPick={pickS} />)}
          </div>
          {pair && <p className={`mt-2 text-[13px] ${pair.good ? "text-lime-200" : "text-white/70"}`} data-testid="nw-pair">{pair.good ? "Good pair: " : ""}{pair.reason}</p>}
        </section>

        <section className="mt-6">
          <h2 className="text-[13px] font-black tracking-[0.16em] text-white/80">3. THE PLACE</h2>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]" role="radiogroup" aria-label="Pick the place">
            <button type="button" role="radio" aria-checked={room === "auto"} onClick={() => setRoom("auto")} className={`flex h-[96px] w-[150px] shrink-0 items-center justify-center rounded-xl border text-[14px] font-bold ${room === "auto" ? "border-lime-300 bg-lime-300/[0.1] text-lime-200" : "border-white/10 bg-white/[0.04] text-white/80"}`} data-testid="nw-room-auto">Auto (best for the pair)</button>
            {CAST.rooms.map((r) => (
              <button key={r.id} type="button" role="radio" aria-checked={room === r.id} onClick={() => setRoom(r.id)} className={`relative h-[96px] w-[150px] shrink-0 overflow-hidden rounded-xl border ${room === r.id ? "border-lime-300 ring-2 ring-lime-300" : "border-white/10"}`} data-testid={`nw-room-${r.id}`}>
                <img src={r.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                <span className="absolute inset-x-0 bottom-0 bg-black/70 px-1.5 py-0.5 text-[11.5px] font-bold text-white">{r.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <h2 className="text-[13px] font-black tracking-[0.16em] text-white/80">4. LENGTH</h2>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Length">
            {LENGTHS.map((l) => (
              <button key={l} type="button" role="radio" aria-checked={length === l} onClick={() => setLength(l)} className={`rounded-xl border px-4 py-2 text-[14px] font-bold ${length === l ? "border-lime-300 bg-lime-300/[0.1] text-lime-200" : "border-white/10 bg-white/[0.04] text-white/85"}`} data-testid={`nw-length-${l}`}>
                {l} s · {price?.prices?.[l] ?? { 60: 35, 90: 45, 120: 55 }[l]} credits
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <label htmlFor="nw-situation" className="text-[13px] font-black tracking-[0.16em] text-white/80">5. YOUR SITUATION <span className="font-semibold tracking-normal text-white/50">(optional)</span></label>
          <input id="nw-situation" value={situation} maxLength={400} onChange={(e) => setSituation(e.target.value)} placeholder="e.g. I'm home alone streaming" className="mt-2 w-full max-w-[640px] rounded-xl border border-white/10 bg-black/30 p-2.5 text-[14px] text-white placeholder:text-white/40 focus:border-red-400/40 focus:outline-none" data-testid="nw-situation" />
        </section>

        <section className="mt-6 max-w-[760px]" ref={cardBox}>
          {!both && <p className="mb-1 text-[12.5px] text-white/55">No picks = both wheels spin when you start.</p>}
          <NightmareWheelCard key={cardRun} params={params} cardKey={PAGE_KEY} onReset={() => setCardRun((n) => n + 1)} />
        </section>
      </div>
    </div>
  );
}

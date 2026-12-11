// THE WHEEL (owner 2026-12-09): big, glossy, satisfying. The SERVER decides the prize (wheel-api spin: a secure roll,
// kept once per earned spin); this only shows it. Spin: a small wind-up, a fast start, a long slow stop with a tick (and
// a tiny vibration on phones) at every peg, ONE smooth slow-down that never stops and starts again (owner 2026-12-09:
// a stop on the grand prize followed by a jump felt like a scam). Most spins land cleanly inside the prize slice. About
// 1 in 4 (half of the Reddit wins: Reddit's slice sits right after the grand prize) the slow-down crawls across the
// grand prize and creeps the last few degrees over the line into Reddit, all in the same motion. Confetti and the prize
// card follow (the parent draws the card).
// The odds are real and one tap away ("i").
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Info, X } from "lucide-react";
import { PRIZES, activePrizes, oddsText, prizeById } from "../../../supabase/functions/_shared/wheel/config.js";
import { useWheelSnapshot } from "../../lib/wheel";
// (LAUNCH 2026-12-10) while the server says townPrize: false (WHEEL_TOWN_PRIZE off) the grand prize slice is grey,
// "Coming soon", it is never won, and no spin crawls across it (the near-miss is off with it).

// 15 slices clockwise from the top. The wheel turns clockwise, so the pointer meets them in falling order (1, 0, 14,
// ...). Reddit's landing slice 14 comes right after the gold 0 (the only near-miss, see above).
const LAYOUT = ["town", "reddit", "document", "reddit", "document", "scary", "reddit", "document", "reddit", "document", "nightmare", "document", "reddit", "document", "reddit"];
const LAND = { reddit: 14, document: 9, scary: 5, nightmare: 10, town: 0 };
const N = LAYOUT.length, W = 360 / N;
const STYLE = {
  reddit: { a: "#FF6A3D", b: "#E2401C", text: "Reddit", sub: "STORY", ink: "#fff" },
  document: { a: "#4F93FF", b: "#2563EB", text: "Document", sub: "STORY", ink: "#fff" },
  scary: { a: "#C81E3A", b: "#7F0D1F", text: "Scary", sub: "STORY", ink: "#fff" },
  nightmare: { a: "#8B45FF", b: "#5B1FC4", text: "Nightmare", sub: "WHEEL", ink: "#fff" },
  town: { a: "#FFE08A", b: "#E0A21B", text: "GRAND", sub: "PRIZE", ink: "#4A2A00" },
  townOff: { a: "#6E727B", b: "#3E4149", text: "COMING", sub: "SOON", ink: "#E4E6EA" },
};

// ---------------------------------------------------------------- sound (made in the browser, no files)
let ctx = null;
const audio = () => { try { ctx = ctx ?? new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; } catch { return null; } };
function tick(volume = 0.18) {
  const a = audio(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter();
  o.type = "square"; o.frequency.setValueAtTime(2300, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.025);
  f.type = "bandpass"; f.frequency.value = 2000; f.Q.value = 1.2;
  g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  o.connect(f).connect(g).connect(a.destination); o.start(t); o.stop(t + 0.05);
}
function fanfare(grand) {
  const a = audio(); if (!a) return;
  const notes = grand ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
  notes.forEach((hz, i) => {
    const t = a.currentTime + i * 0.09, o = a.createOscillator(), g = a.createGain();
    o.type = "triangle"; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.55);
  });
}
const buzz = (ms) => { try { if (window.matchMedia?.("(pointer: coarse)").matches) navigator.vibrate?.(ms); } catch { /* no vibration */ } };

// ---------------------------------------------------------------- confetti
export function Confetti({ run, grand = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!run) return undefined;
    const c = ref.current, g = c?.getContext("2d");
    if (!g) return undefined;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { c.width = c.offsetWidth * dpr; c.height = c.offsetHeight * dpr; };
    resize();
    const colors = grand ? ["#FFE08A", "#F5C542", "#FFF6D6", "#E0A21B", "#BEF25E"] : ["#BEF25E", "#FF6A3D", "#4F93FF", "#FFE08A", "#ffffff", "#8B45FF"];
    const parts = Array.from({ length: grand ? 260 : 170 }, () => ({
      x: c.width * (0.3 + Math.random() * 0.4), y: c.height * 0.42, vx: (Math.random() - 0.5) * 16 * dpr, vy: (-9 - Math.random() * 12) * dpr,
      s: (5 + Math.random() * 6) * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35, col: colors[(Math.random() * colors.length) | 0], shape: Math.random() < 0.3,
    }));
    let raf = 0; const t0 = performance.now();
    const step = (now) => {
      const age = now - t0;
      g.clearRect(0, 0, c.width, c.height);
      for (const p of parts) {
        p.vy += 0.32 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.globalAlpha = Math.max(0, 1 - age / 3200); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.col;
        if (p.shape) { g.beginPath(); g.arc(0, 0, p.s / 2, 0, Math.PI * 2); g.fill(); } else g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2 * (0.4 + Math.abs(Math.sin(p.r))));
        g.restore();
      }
      if (age < 3300) raf = requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [run, grand]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[620] h-full w-full" />;
}

// ---------------------------------------------------------------- the wheel drawing
const rad = (d) => ((d - 90) * Math.PI) / 180;
const pt = (r, d) => [180 + r * Math.cos(rad(d)), 180 + r * Math.sin(rad(d))];
function Slice({ i, id: prizeId, townOn = true }) {
  // the name fits its slice (about 46 px wide where it is drawn): long names get a smaller font
  const off = prizeId === "town" && !townOn, id = off ? "townOff" : prizeId, grand = prizeId === "town";
  const s = STYLE[id], size = grand ? (off ? 10 : 12) : Math.min(11, Math.floor((46 / (0.64 * s.text.length)) * 10) / 10), a0 = i * W, a1 = (i + 1) * W, [x0, y0] = pt(168, a0), [x1, y1] = pt(168, a1), mid = a0 + W / 2;
  return (
    <g>
      <path d={`M180 180 L${x0} ${y0} A168 168 0 0 1 ${x1} ${y1} Z`} fill={`url(#wg-${id})`} stroke="rgba(0,0,0,.28)" strokeWidth="1" />
      <g transform={`rotate(${mid} 180 180)`}>
        {grand && <path d="M180 34 l5.3 10.8 11.9 1.7 -8.6 8.4 2 11.8 -10.6 -5.6 -10.6 5.6 2 -11.8 -8.6 -8.4 11.9 -1.7z" fill="#fff" opacity={off ? ".5" : ".95"} />}
        <text x="180" y={grand ? 86 : 58} textAnchor="middle" fill={s.ink} style={{ font: `900 ${size}px system-ui, sans-serif`, letterSpacing: ".01em" }}>{s.text}</text>
        <text x="180" y={grand ? 99 : 71} textAnchor="middle" fill={s.ink} opacity=".8" style={{ font: "800 8px system-ui, sans-serif", letterSpacing: ".14em" }}>{s.sub}</text>
      </g>
    </g>
  );
}
function WheelFace({ townOn = true }) {
  return (
    <svg viewBox="0 0 360 360" className="h-full w-full" aria-hidden>
      <defs>
        {Object.entries(STYLE).map(([id, s]) => (
          <radialGradient key={id} id={`wg-${id}`} cx="180" cy="180" r="170" gradientUnits="userSpaceOnUse"><stop offset="0.25" stopColor={s.b} /><stop offset="1" stopColor={s.a} /></radialGradient>
        ))}
        <radialGradient id="wg-gloss" cx="120" cy="90" r="240" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#fff" stopOpacity=".42" /><stop offset=".45" stopColor="#fff" stopOpacity=".06" /><stop offset="1" stopColor="#000" stopOpacity=".22" /></radialGradient>
      </defs>
      {LAYOUT.map((id, i) => <Slice key={i} i={i} id={id} townOn={townOn} />)}
      {/* the pegs at every slice line (the pointer ticks on them) */}
      {LAYOUT.map((_, i) => { const [x, y] = pt(160, i * W); return <circle key={i} cx={x} cy={y} r="3.4" fill="#fff" stroke="rgba(0,0,0,.35)" strokeWidth="1" />; })}
      <circle cx="180" cy="180" r="168" fill="url(#wg-gloss)" />
    </svg>
  );
}

// ---------------------------------------------------------------- the spin
const easeOut = (t) => 1 - Math.pow(1 - t, 4.2);
const easeOutLong = (t) => 1 - Math.pow(1 - t, 5.2); // a longer crawl at the end (the near-miss)
/** where on the prize's slice the pointer ends (wheel position, degrees) and whether it crawls past the grand prize */
function landing(id, rand = Math.random, townOn = true) {
  const land = LAND[id] ?? LAND.reddit;
  // near-miss: Reddit only (its slice follows the grand prize), half the time = about 1 in 4 spins overall; never while
  // the grand prize is "Coming soon"
  if (townOn && id === "reddit" && rand() < 0.5) return { phi: 360 - W * (0.1 + 0.08 * rand()), near: true };
  return { phi: land * W + W * (0.3 + 0.4 * rand()), near: false };
}
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
/** the final wheel angle (clockwise degrees) that puts the pointer at wheel position phi */
const angleFor = (phi) => (((360 - phi) % 360) + 360) % 360;

/**
 * spin(): asks the server (onSpin -> the prize) and plays the whole thing; onWon(prize) after the confetti starts.
 * startAt: a prize already known (a spin done before: shown again, never rolled again)
 */
/**
 * (owner 2026-12-11) fitScreen: on a page (the onboarding spin) the title, the wheel AND the button fit the first screen
 * without scrolling: the wheel takes what is left below its top edge after the button and the phone's bottom bar.
 */
function useScreenFit(on, boxRef) {
  const [px, setPx] = useState(null);
  useLayoutEffect(() => {
    if (!on) return undefined;
    const measure = () => {
      const el = boxRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      // the phone's bottom bar is position: fixed (offsetParent is always null): count it when it has a size on screen
      const nav = [...document.querySelectorAll(".ftg-bottom-nav")].map((n) => n.getBoundingClientRect())
        .filter((r) => r.height > 0 && r.top < window.innerHeight).reduce((h, r) => Math.max(h, window.innerHeight - r.top), 0);
      // below the wheel: the rim (4.5 %), the gap, the button (54 px) and a little air, then the phone's bottom bar
      const free = window.innerHeight - top - nav - 20 - 54 - 22;
      setPx(Math.max(150, Math.floor(free / 1.05)));
    };
    measure();
    window.addEventListener("resize", measure);
    // the top bar, a banner or fonts arriving later move the wheel down: measure again whenever the page changes size
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => measure()) : null;
    ro?.observe(document.body);
    const ts = [300, 1200, 2500].map((ms) => setTimeout(measure, ms));
    return () => { window.removeEventListener("resize", measure); ro?.disconnect(); ts.forEach(clearTimeout); };
  }, [on, boxRef]);
  return px;
}

export default function SpinWheel({ onSpin, onWon, size = 420, label = "Spin the wheel", disabled = false, fitScreen = false }) {
  const boxRef = useRef(null);
  const fitPx = useScreenFit(fitScreen, boxRef);
  const [rot, setRot] = useState(0);
  const [phase, setPhase] = useState("idle"); // idle | spinning | won
  const [won, setWon] = useState(null);
  const [oddsOpen, setOdds] = useState(false);
  const [flap, setFlap] = useState(0);
  const [err, setErr] = useState(null);
  const w = useWheelSnapshot();
  const townOn = w.townPrize === true;
  const odds = w.odds?.length ? w.odds : activePrizes(townOn);
  const rotRef = useRef(0), raf = useRef(0), lastPeg = useRef(0);
  const reduced = useMemo(() => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const setAngle = useCallback((a) => {
    rotRef.current = a; setRot(a);
    const peg = Math.floor(a / W);
    if (peg !== lastPeg.current) { lastPeg.current = peg; tick(); buzz(4); setFlap((f) => f + 1); }
  }, []);
  const tween = (from, to, ms, ease) => new Promise((done) => {
    const t0 = performance.now();
    const step = (now) => { const t = Math.min(1, (now - t0) / ms); setAngle(from + (to - from) * ease(t)); if (t < 1) raf.current = requestAnimationFrame(step); else done(); };
    raf.current = requestAnimationFrame(step);
  });

  const spin = async () => {
    if (phase !== "idle" || disabled) return;
    setErr(null); setPhase("spinning"); audio();
    // the wind-up (and the server's answer at the same time)
    const ask = Promise.resolve().then(onSpin);
    const start = rotRef.current;
    await tween(start, start - 14, 260, easeInOut);
    let prize;
    try { prize = await ask; } catch (e) { setErr(e?.message && !/^[A-Z_]+$/.test(e.message) ? e.message : "The wheel didn't answer. Try again."); await tween(rotRef.current, start, 300, easeInOut); setPhase("idle"); return; }
    const def = prizeById(prize?.prize) ?? PRIZES[0];
    // one smooth slow-down straight to the end point: no stop, no second move
    const { phi, near } = landing(def.id, Math.random, townOn);
    const from = rotRef.current;
    const base = from + (reduced ? 2 : 7) * 360;
    const end = base + ((angleFor(phi) - (base % 360)) + 360) % 360;
    await tween(from, end, reduced ? 1800 : near ? 7600 : 6400, near && !reduced ? easeOutLong : easeOut);
    buzz([30, 40, 70]); fanfare(def.grand);
    setWon(prize); setPhase("won");
    onWon?.(prize);
  };

  const wheelPx = fitScreen && fitPx ? `min(${size}px, 86vw, ${fitPx}px)` : `min(${size}px, 86vw, calc(100dvh - 300px))`;
  return (
    <div className="relative flex flex-col items-center" data-testid="spin-wheel" data-phase={phase}>
      <div ref={boxRef} className="relative" style={{ width: wheelPx, height: wheelPx }}>
        {/* glow + rim with lights */}
        <div aria-hidden className="absolute -inset-[7%] rounded-full bg-[radial-gradient(circle,rgba(190,242,94,.28),transparent_62%)] blur-xl" />
        <div aria-hidden className="absolute -inset-[4.5%] rounded-full bg-[conic-gradient(from_0deg,#3a2a05,#F5C542,#fff1bf,#E0A21B,#3a2a05,#F5C542,#fff1bf,#E0A21B,#3a2a05)] shadow-[0_18px_60px_rgba(0,0,0,.6),inset_0_0_14px_rgba(0,0,0,.5)]" />
        <div aria-hidden className="absolute -inset-[4.5%]">
          {Array.from({ length: 20 }, (_, i) => {
            const a = (i / 20) * Math.PI * 2;
            return <span key={i} className={`absolute h-[3.2%] w-[3.2%] rounded-full bg-[#FFF6D6] shadow-[0_0_8px_2px_rgba(255,230,150,.9)] ${phase === "spinning" ? "animate-pulse" : ""}`} style={{ left: `${50 + 48.2 * Math.sin(a) - 1.6}%`, top: `${50 - 48.2 * Math.cos(a) - 1.6}%`, animationDelay: `${(i % 2) * 0.5}s` }} />;
          })}
        </div>
        <div className="absolute inset-0 rounded-full" style={{ transform: `rotate(${rot}deg)` }}><WheelFace townOn={townOn} /></div>
        {/* the hub */}
        <button type="button" onClick={spin} disabled={phase !== "idle" || disabled} data-testid="spin-wheel-go"
          className="absolute left-1/2 top-1/2 grid h-[24%] w-[24%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[#FFF1BF] bg-[radial-gradient(circle_at_35%_30%,#D9FF8F,#BEF25E_45%,#7FB82A)] text-[clamp(13px,3.4vw,19px)] font-black tracking-wide text-[#11150D] shadow-[0_6px_18px_rgba(0,0,0,.45),inset_0_2px_6px_rgba(255,255,255,.7)] transition enabled:hover:scale-105 enabled:active:scale-95 disabled:cursor-default">
          {phase === "idle" ? "SPIN" : phase === "won" ? "★" : ""}
        </button>
        {/* the pointer (it flaps back on every peg) */}
        <div aria-hidden className="absolute left-1/2 top-[-7%] z-10 h-[15%] w-[10%] -translate-x-1/2" style={{ transformOrigin: "50% 18%", transform: `rotate(${flap % 2 ? -16 : 0}deg)`, transition: "transform 60ms ease-out" }}>
          <svg viewBox="0 0 40 60" className="h-full w-full drop-shadow-[0_4px_6px_rgba(0,0,0,.55)]"><path d="M20 58 L4 14 A16 16 0 1 1 36 14 Z" fill="#fff" stroke="#E0A21B" strokeWidth="3" /><circle cx="20" cy="14" r="6" fill="#E0A21B" /></svg>
        </div>
        <button type="button" onClick={() => setOdds((v) => !v)} aria-label="The real odds" data-testid="spin-wheel-odds"
          className="absolute -right-1 bottom-0 z-10 grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-black/60 text-white/85 backdrop-blur hover:bg-black/80"><Info className="h-4 w-4" /></button>
      </div>
      {phase === "idle" && <button type="button" onClick={spin} disabled={disabled} className={`${fitScreen ? "mt-5" : "mt-8"} rounded-full bg-[#BEF25E] px-9 py-3.5 text-[17px] font-black text-[#11150D] shadow-[0_10px_30px_rgba(190,242,94,.35)] transition hover:brightness-105 active:scale-95`} data-testid="spin-wheel-button">{label}</button>}
      {phase === "spinning" && <p className={`${fitScreen ? "mt-5" : "mt-8"} h-[52px] text-[15px] font-semibold text-white/60`}>Good luck…</p>}
      {err && <p role="alert" className="mt-3 text-[14px] text-red-200">{err}</p>}
      {oddsOpen && (
        <div className="absolute bottom-16 right-0 z-20 w-[260px] rounded-2xl border border-white/15 bg-[#1b1d22] p-4 text-left shadow-2xl" data-testid="spin-wheel-odds-panel">
          <div className="mb-2 flex items-center justify-between"><p className="text-[13px] font-bold text-white">The real odds</p><button type="button" onClick={() => setOdds(false)} aria-label="Close" className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button></div>
          {odds.map((p) => <div key={p.id} className="flex justify-between py-1 text-[13px]"><span className={p.grand ? "font-bold text-[#F5C542]" : "text-white/80"}>{p.grand ? "★ " : ""}{p.name}</span><span className="tabular-nums text-white">{oddsText(p)}</span></div>)}
          {!townOn && <div className="flex justify-between py-1 text-[13px] text-white/45" data-testid="spin-wheel-coming-soon"><span>★ {prizeById("town")?.name}</span><span>Coming soon</span></div>}
          <p className="mt-2 text-[11px] leading-snug text-white/45">Each spin wins one free video. Our server picks the prize with secure randomness; spinning again never changes it.</p>
        </div>
      )}
      <Confetti run={phase === "won"} grand={prizeById(won?.prize)?.grand === true} />
    </div>
  );
}

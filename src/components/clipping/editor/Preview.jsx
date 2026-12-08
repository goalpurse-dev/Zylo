import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { layoutLayers, trackedX, toOut, toSource, outLength, wordsOut, CAPTION_POSITIONS, OUT, cleanSections } from "../../../data/clippingRequests";
import { STYLE, SAFE, groupWords, popAccent } from "../../../../supabase/functions/_shared/clipping/captionStyle.js";
import { fmt } from "../ui";

const { width: W, height: H } = OUT;

/**
 * THE LIVE PREVIEW: the clip's source video drawn into a 9:16 canvas with the SAME layout geometry the worker renders
 * (supabase/functions/_shared/clipping/geometry.js), plus captions / hook / text / logo / b-roll as overlays sized in
 * 1080x1920 units. Plays only the kept ranges (cuts are skipped). ref: { seek(outT), toggle(), video }.
 */
const Preview = forwardRef(function Preview({ spec, src, sourceUrl, trackPoints, gameplayThumb, onTime, media = {}, bare = false, onPlaying }, ref) {
  const video = useRef(null), canvas = useRef(null), wrap = useRef(null), music = useRef(null);
  const gpImg = useRef(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [k, setK] = useState(0.3);
  const keep = spec.keep, len = outLength(keep);
  const sections = useMemo(() => cleanSections(spec.sections, len), [spec.sections, len]);
  const words = useMemo(() => wordsOut(spec.words, keep), [spec.words, keep]);
  const st = STYLE[spec.captions.style] ?? STYLE.yellow;
  const groups = useMemo(() => groupWords(words.map((w) => ({ ...w, w: st.upper ? String(w.w).toUpperCase() : String(w.w) })), st.max, st.chars), [words, st]);
  const tRef = useRef(0);

  useEffect(() => { const img = new Image(); img.src = gameplayThumb ?? ""; gpImg.current = gameplayThumb ? img : null; }, [gameplayThumb]);
  useEffect(() => { if (music.current) music.current.volume = Math.min(1, spec.music.volume / 60); }, [spec.music.volume]);
  // the canvas follows its box's width (1080 units -> k px)
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setK(e.contentRect.width / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const seek = (outT) => {
    const v = video.current;
    const x = Math.max(0, Math.min(len - 0.01, outT));
    tRef.current = x; setT(x); onTime?.(x);
    if (v) v.currentTime = toSource(keep, x);
    if (music.current) music.current.currentTime = x % (music.current.duration || 60);
  };
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) { if (tRef.current >= len - 0.05) seek(0); v.play().catch(() => {}); music.current?.play().catch(() => {}); setPlaying(true); }
    else { v.pause(); music.current?.pause(); setPlaying(false); }
  };
  useImperativeHandle(ref, () => ({ seek, toggle, setMuted, get muted() { return muted; }, get video() { return video.current; }, get time() { return tRef.current; } }));
  useEffect(() => { onPlaying?.(playing); }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onPlaying?.(playing, muted); }, [muted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { seek(Math.min(tRef.current, len)); }, [len]); // eslint-disable-line react-hooks/exhaustive-deps

  // the draw loop: keep the video inside the kept ranges, draw the section's layout
  useEffect(() => {
    let raf;
    const draw = () => {
      const v = video.current, c = canvas.current;
      if (v && c && src?.width) {
        let ct = v.currentTime;
        let o = toOut(keep, ct);
        if (o == null) { // inside a cut: jump to the next kept range (or the end)
          const next = keep.find((r) => r.s > ct);
          if (next) { v.currentTime = next.s; ct = next.s; o = toOut(keep, ct); } else { v.pause(); music.current?.pause(); setPlaying(false); o = len; }
        }
        if (o >= len - 0.02 && !v.paused) { v.pause(); music.current?.pause(); setPlaying(false); }
        if (Math.abs(o - tRef.current) > 0.01) { tRef.current = o; setT(o); onTime?.(o); }
        const ctx = c.getContext("2d");
        const sec = [...sections].reverse().find((s) => s.at <= o + 1e-6) ?? sections[0];
        const layers = layoutLayers(sec.layout, src, spec.facecam);
        const s = c.width / W;
        ctx.fillStyle = "#000"; ctx.fillRect(0, 0, c.width, c.height);
        for (const L of layers) {
          const d = { x: L.dst.x * s, y: L.dst.y * s, w: L.dst.w * s, h: L.dst.h * s };
          if (L.from === "gameplay") {
            if (gpImg.current?.complete && gpImg.current.naturalWidth) {
              const im = gpImg.current, a = W / H, ia = im.naturalWidth / im.naturalHeight;
              const cw = ia > a ? im.naturalHeight * a : im.naturalWidth, ch = ia > a ? im.naturalHeight : im.naturalWidth / a;
              ctx.drawImage(im, (im.naturalWidth - cw) / 2, (im.naturalHeight - ch) / 2, cw, ch, d.x, d.y, d.w, d.h);
            } else { ctx.fillStyle = "#1d2a12"; ctx.fillRect(d.x, d.y, d.w, d.h); }
            continue;
          }
          const cr = { ...L.crop };
          if (L.offset) { cr.x += L.offset.x; cr.y += L.offset.y; }
          if (L.track && spec.track && trackPoints?.length) cr.x = trackedX(trackPoints, ct, cr, src);
          ctx.save();
          if (L.blur) ctx.filter = `blur(${Math.round(18 * s * 3)}px) brightness(${1 - (L.dim ?? 0)})`;
          if (L.mask === "person") { // the cut-out: a soft rounded window (the worker cuts the person out exactly)
            ctx.beginPath(); ctx.roundRect?.(d.x, d.y, d.w, d.h, 40 * s); ctx.clip();
          }
          try { ctx.drawImage(v, cr.x, cr.y, cr.w, cr.h, d.x, d.y, d.w, d.h); } catch { /* not ready */ }
          ctx.restore();
          if (L.border) { ctx.strokeStyle = "#fff"; ctx.lineWidth = L.border * s; ctx.strokeRect(d.x - (L.border * s) / 2, d.y - (L.border * s) / 2, d.w + L.border * s, d.h + L.border * s); }
        }
        if (sec.layout === "split" && spec.facecam) { ctx.fillStyle = "rgba(0,0,0,.9)"; ctx.fillRect(0, 765 * s, c.width, 6 * s); }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [keep, len, sections, src, spec.facecam, spec.track, trackPoints, onTime]);

  // ---- overlays (in 1080x1920 units, scaled by k)
  const g = groups.find((x, i) => t >= x[0].s - 0.02 && t < (groups[i + 1]?.[0]?.s - x.at(-1).e < 0.6 ? groups[i + 1][0].s : x.at(-1).e + 0.25));
  const capY = Math.max(SAFE.topY, Math.min(SAFE.bottomY, CAPTION_POSITIONS.find((p) => p.id === spec.captions.position)?.y ?? 1330));
  const pop = spec.captions.style === "pop";
  const gi = g ? groups.indexOf(g) : -1, accent = pop && g ? popAccent(g, gi) : null;
  const kws = new Set(spec.captions.keywords.map((x) => (pop ? String(x).toLowerCase() : String(x).toUpperCase())));
  const fit = g ? Math.max(0.62, Math.min(1, st.chars / g.map((x) => x.w).join(" ").length)) : 1;
  const hookOn = spec.hook.on && t < spec.hook.seconds;
  const broll = spec.broll.find((b) => t >= b.s && t < b.e);

  return (
    <div className={bare ? "flex h-full min-h-0 w-full items-center justify-center" : "flex flex-col items-center"}>
      <div ref={wrap} className={`relative aspect-[9/16] overflow-hidden bg-black shadow-[0_30px_80px_-20px_rgba(0,0,0,.9)] ring-1 ring-white/10 ${bare ? "h-full max-h-full rounded-[14px]" : "w-full max-w-[340px] rounded-[22px]"}`} onClick={toggle} data-testid="clip-preview">
        <video ref={video} src={sourceUrl} playsInline preload="auto" muted={muted} className="hidden" onLoadedData={() => seek(tRef.current)} onError={(e) => { const v = e.currentTarget; if (!v.dataset.retried) { v.dataset.retried = "1"; setTimeout(() => v.load(), 800); } }} />
        {spec.music.id && <audio ref={music} src={`/clipping/music/${spec.music.id}.m4a`} loop muted={muted} style={{ display: "none" }} onLoadedData={(e) => { e.currentTarget.volume = Math.min(1, spec.music.volume / 60); }} />}
        <canvas ref={canvas} width={540} height={960} className="absolute inset-0 h-full w-full" />
        {broll && (media[broll.path ?? broll.url] ?? broll.url) && (
          <div className="absolute left-0 right-0 top-0 overflow-hidden" style={{ height: broll.fit === "top" ? "50%" : "100%" }}>
            {broll.kind === "image" ? <img src={media[broll.path ?? broll.url] ?? broll.url} alt="" className="h-full w-full object-cover" /> : <video src={media[broll.path ?? broll.url] ?? broll.url} muted autoPlay loop playsInline className="h-full w-full object-cover" />}
          </div>
        )}
        {spec.texts.filter((x) => t >= x.s && t < x.e).map((x, i) => (
          <div key={i} className="pointer-events-none absolute text-center font-extrabold" style={{ left: 0, width: (W - 120) * k, top: x.y * H * k, transform: "translateY(-50%)", fontSize: x.size * k, color: x.color, fontFamily: "Inter, sans-serif", textShadow: `0 0 ${6 * k}px #000, 0 ${2 * k}px ${4 * k}px #000` }}>{x.text}</div>
        ))}
        {hookOn && (
          <div className="pointer-events-none absolute flex justify-center" style={{ left: 0, width: (W - 80) * k, top: 318 * k }}>
            <div className="rounded-[40px] bg-white text-center font-black text-[#0c0c0e] shadow-xl" style={{ width: 900 * k, padding: `${48 * k}px`, fontSize: 64 * k, borderRadius: 40 * k, lineHeight: 1.2 }}>{spec.hook.text}</div>
          </div>
        )}
        {spec.captions.on && g && (
          <div key={pop ? gi : undefined} className={`pointer-events-none absolute text-center ${pop ? "" : "uppercase"}`} style={{ left: (pop ? 40 : SAFE.left) * k, width: (pop ? W - 80 : W - SAFE.left - SAFE.right) * k, top: capY * k, transform: `translateY(-50%) scale(${fit})`, fontFamily: pop ? "ClipLilita, 'Lilita One', sans-serif" : "ClipAnton, Anton, Impact, sans-serif", fontSize: st.size * spec.captions.size * k, lineHeight: 1.12, color: "#fff", WebkitTextStroke: `${st.outline * 1.6 * k}px #000`, paintOrder: "stroke fill", letterSpacing: `${1 * k}px`, textShadow: pop ? `0 ${5 * k}px ${4 * k}px rgba(0,0,0,.45)` : undefined }} data-testid="clip-captions">
            <span style={pop ? { display: "inline-block", animation: "clipCapPop .15s ease-out" } : undefined}>
              {g.map((x, i) => {
                const now = spec.captions.style === "yellow" && t >= x.s - 0.02 && (i === g.length - 1 || t < g[i + 1].s);
                const plain = String(x.w).replace(/[^\p{L}\p{N}']/gu, "");
                const kw = kws.has(pop ? plain.toLowerCase() : plain);
                return <span key={i} style={{ color: accent?.index === i ? accent.color : now ? "#FFE500" : kw ? spec.captions.keywordColor : "#fff" }}>{x.w}{i < g.length - 1 ? " " : ""}</span>;
              })}
            </span>
          </div>
        )}
        {spec.logo && media[spec.logo.path ?? spec.logo.url] && (
          <img src={media[spec.logo.path ?? spec.logo.url]} alt="" className="pointer-events-none absolute" style={{ width: 170 * k, ...(spec.logo.corner.includes("t") ? { top: 180 * k } : { bottom: 420 * k }), ...(spec.logo.corner.includes("l") ? { left: 60 * k } : { right: 200 * k }) }} />
        )}
        {!playing && <div className="pointer-events-none absolute inset-0 grid place-items-center"><span className="grid h-16 w-16 place-items-center rounded-full bg-black/55 backdrop-blur"><Play className="ml-1 h-7 w-7 text-white" /></span></div>}
      </div>
      {!bare && <div className="mt-3 flex w-full max-w-[340px] items-center gap-2">
        <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="grid h-10 w-10 place-items-center rounded-full bg-white text-black">{playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}</button>
        <button type="button" onClick={() => seek(0)} aria-label="Back to start" className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.07] text-white hover:bg-white/15"><RotateCcw className="h-4 w-4" /></button>
        <span className="ml-1 text-[13px] font-semibold tabular-nums text-white/70">{fmt(t)} / {fmt(len)}</span>
        <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Sound on" : "Sound off"} className="ml-auto grid h-10 w-10 place-items-center rounded-full bg-white/[0.07] text-white hover:bg-white/15">{muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
      </div>}
    </div>
  );
});
export default Preview;

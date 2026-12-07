import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronLeft, Download, FolderOpen, Mail, Pencil, Play, Scissors, Sparkles } from "lucide-react";
import { STAGES, busy, useFind, useFinds } from "../../lib/clippingFinds";
import { friendly } from "../../lib/clippingApi";
import { Aurora, ErrorLine, Ghost, Panel, Primary, ScoreBars, ScoreRing, fmt } from "./ui";
import { studioPath } from "../../data/styles";

/** the account's searches ("folders"), newest first, on the Clipping Studio page */
export function ClipFolders() {
  const { jobs } = useFinds(true);
  const navigate = useNavigate();
  if (!jobs?.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-[20px] font-black tracking-[-0.02em] text-white">Your clip folders</h2>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {jobs.slice(0, 9).map((j) => {
          const clips = j.result?.clips ?? [];
          const name = j.result?.title || j.params?.source?.title || j.params?.source?.name || "Your video";
          return (
            <button key={j.id} type="button" onClick={() => navigate(`${studioPath("clipping")}?find=${j.id}`)} className="clip-rise group flex items-center gap-3 rounded-[20px] border border-white/[0.07] bg-[#141414] p-3 text-left transition hover:border-white/20 hover:bg-[#191919]">
              <div className="relative grid h-[72px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-xl bg-white/[0.06]">
                {clips[0]?.thumb_url ? <img src={clips[0].thumb_url} alt="" className="h-full w-full object-cover" /> : <FolderOpen className="h-5 w-5 text-white/50" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-white">{name}</p>
                <p className="mt-0.5 text-[13px] text-white/50">
                  {busy(j.status) ? <span className="clip-pulse text-[#BEF25E]">{STAGES[j.step] ?? "Working"} · {j.progress ?? 0}%</span> : j.status === "failed" ? <span className="text-red-300">Didn't finish (refunded)</span> : `${clips.length} ${clips.length === 1 ? "clip" : "clips"} · best ${clips[0]?.score ?? "–"}/100`}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** one search: the progress screen while it runs, then the ranked clips (best first) */
export default function ClipFolder({ id }) {
  const { job, error } = useFind(id);
  const navigate = useNavigate();
  const [showReady, setShowReady] = useState(false);
  const clips = useMemo(() => [...(job?.result?.clips ?? [])].sort((a, b) => b.score - a.score), [job]);
  const running = busy(job?.status);
  const name = job?.result?.title || job?.params?.source?.title || job?.params?.source?.name || "Your video";
  useEffect(() => { document.title = `${running ? `${job?.progress ?? 0}% · ` : ""}Clips | Zyvo`; }, [running, job?.progress]);

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pb-24 pt-5 lg:px-6" data-testid="clip-folder">
      <Link to="?" className="inline-flex items-center gap-1 text-[13px] font-semibold text-white/50 hover:text-white"><ChevronLeft className="h-4 w-4" />Clipping Studio</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-[26px] font-black tracking-[-0.03em] text-white sm:text-[32px]">{name}</h1>
          {job && <p className="mt-1 text-[14px] text-white/55">{job.params?.prompt ? <>Looking for “{job.params.prompt}” · </> : null}{fmt(job.params?.seconds ?? 0)} searched</p>}
        </div>
        {job?.status === "done" && job.zip_url && <a href={job.zip_url} download className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[14px] font-extrabold text-black hover:shadow-[0_0_28px_2px_rgba(190,242,94,.3)]"><Download className="h-4 w-4" />Export all</a>}
      </div>
      <ErrorLine>{error}</ErrorLine>
      {job?.status === "failed" && <ErrorLine>{friendly(String(job.error ?? "").split(":")[0], "This search didn't finish. Any credits it took are back in your balance.")}</ErrorLine>}

      {!job && !error && <div className="clip-shimmer mt-6 h-[320px] rounded-[28px]" />}
      {running && !showReady && <Progress job={job} onSee={() => setShowReady(true)} />}
      {(!running || showReady) && clips.length > 0 && (
        <>
          {running && <p className="clip-pulse mt-6 text-[14px] font-semibold text-[#BEF25E]">{job.result?.ready ?? clips.length} of {job.result?.total ?? "?"} clips ready · {STAGES[job.step] ?? "Working"} ({job.progress}%)</p>}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="clip-results">
            {clips.map((c, i) => <ClipCard key={c.id} clip={c} best={i === 0} delay={i * 60} onEdit={() => navigate(`?find=${id}&edit=${c.id}`)} />)}
          </div>
        </>
      )}
    </div>
  );
}

function Progress({ job, onSee }) {
  const ready = job.result?.ready ?? 0, total = job.result?.total;
  const pct = Math.max(2, job.progress ?? 0);
  const steps = ["audio", "transcribe", "spikes", "ranking", "clips"];
  const at = Math.max(0, steps.indexOf(job.step));
  return (
    <Panel className="relative mt-6 overflow-hidden p-6 sm:p-10">
      <Aurora />
      <div className="relative flex flex-col items-center text-center">
        <div className="relative grid h-[150px] w-[150px] place-items-center">
          <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
            <circle cx="60" cy="60" r="52" stroke="rgba(255,255,255,.08)" strokeWidth="8" fill="none" />
            <circle cx="60" cy="60" r="52" stroke="#BEF25E" strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={2 * Math.PI * 52} strokeDashoffset={2 * Math.PI * 52 * (1 - pct / 100)} style={{ transition: "stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)", filter: "drop-shadow(0 0 10px rgba(190,242,94,.5))" }} />
          </svg>
          <span className="text-[40px] font-black tabular-nums text-white">{pct}<span className="text-[20px] text-white/50">%</span></span>
        </div>
        <p className="mt-5 text-[20px] font-black text-white">{STAGES[job.step] ?? (job.status === "queued" ? "Getting ready" : "Working")}…</p>
        <p className="mt-1 text-[14px] text-white/55">{total ? `${ready} of ${total} clips ready` : "This takes a few minutes for a long stream."}</p>
        <ol className="mt-6 flex flex-wrap justify-center gap-2">
          {steps.map((s, i) => <li key={s} className={`rounded-full px-3 py-1 text-[12px] font-bold ${i < at ? "bg-[#BEF25E]/15 text-[#BEF25E]" : i === at ? "bg-white text-black" : "bg-white/[0.05] text-white/40"}`}>{STAGES[s]}</li>)}
        </ol>
        {ready > 0 && <div className="mt-6"><Primary onClick={onSee} icon={false}><Play className="h-4 w-4" />See ready ones</Primary></div>}
        <p className="mt-6 inline-flex items-center gap-2 text-[13px] text-white/45"><Mail className="h-4 w-4" />You can close this page: we'll email you when every clip is ready.</p>
      </div>
    </Panel>
  );
}

function ClipCard({ clip, best, delay, onEdit }) {
  const v = useRef(null);
  const [open, setOpen] = useState(false);
  return (
    <article className="clip-rise overflow-hidden rounded-[24px] border border-white/[0.07] bg-[#141414]" style={{ animationDelay: `${delay}ms` }} data-testid="clip-card">
      <div className="relative aspect-[9/16] bg-black" onMouseEnter={() => v.current?.play().catch(() => {})} onMouseLeave={() => { if (v.current) { v.current.pause(); v.current.currentTime = 0; } }}>
        <video ref={v} src={clip.video_url ?? undefined} poster={clip.thumb_url ?? undefined} muted playsInline loop preload="none" className="h-full w-full object-cover" controls={open} onClick={() => setOpen(true)} />
        <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
          <span className="rounded-full bg-black/70 px-2.5 py-1 text-[12px] font-bold text-white backdrop-blur">#{clip.rank}</span>
          {best && <span className="inline-flex items-center gap-1 rounded-full bg-[#BEF25E] px-2.5 py-1 text-[12px] font-extrabold text-black"><Sparkles className="h-3 w-3" />Top pick</span>}
        </div>
        <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-1 text-[12px] font-bold tabular-nums text-white backdrop-blur">{fmt(clip.seconds)}</span>
      </div>
      <div className="p-4">
        <div className="flex items-start gap-3">
          <ScoreRing score={clip.score} />
          <div className="min-w-0">
            <h3 className="text-[16px] font-black leading-snug text-white">{clip.title}</h3>
            <p className="mt-1 text-[13px] leading-snug text-white/60">{clip.why}</p>
          </div>
        </div>
        <div className="mt-4"><ScoreBars scores={clip.scores} /></div>
        <div className="mt-4 flex gap-2">
          <Ghost onClick={onEdit} className="flex-1 !bg-white !text-black hover:!bg-white/90"><Pencil className="h-4 w-4" />Edit</Ghost>
          {clip.video_url && <a href={clip.video_url} download={`${clip.title || clip.id}.mp4`} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white/[0.07] px-4 py-2 text-[14px] font-semibold text-white/85 hover:bg-white/[0.13]"><Download className="h-4 w-4" />Export</a>}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-white/35"><Scissors className="h-3.5 w-3.5" />{fmt(clip.start)} – {fmt(clip.end)} in the stream · {clip.layout}</p>
      </div>
    </article>
  );
}

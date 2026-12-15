import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CircleHelp, FolderOpen, Download, Mail, Pencil, Play, Sparkles, Upload } from "lucide-react";
import { STAGES, busy, useFind, useFinds } from "../../lib/clippingFinds";
import { studioPath } from "../../data/styles";
import { friendly } from "../../lib/clippingApi";
import { useTour, useTourReplay } from "../../lib/clipStudio";
import { ErrorLine, Glow, Panel, Primary, ScoreBars, ScoreNum, ShowcaseVideo, TipCard, fmt } from "./ui";
import { TipAnim } from "./media";
import { KEEP_LINE } from "../../lib/storageKeep";

/**
 * ONE FOLDER OF CLIPS (UI round 2, 2026-12-07): the progress screen while the search runs, then the clips best first,
 * as a grid of 9:16 cards (score, title, why, Edit, Download). /create/clipping?find=<id>
 * Demo folders (?demo=<id>, public/clipping/showcase/demos.json, from the showcase registry) look the same and open in the editor for free.
 */
export default function ClipFolder({ id, demoJob = null }) {
  if (demoJob) return <Folder id={id} job={demoJob} demo />;
  return <LiveFolder id={id} />;
}
function LiveFolder({ id }) {
  const { job, error } = useFind(id);
  return <Folder id={id} job={job} error={error} />;
}

function Folder({ id, job, error, demo = false }) {
  const navigate = useNavigate();
  const [showReady, setShowReady] = useState(false);
  const replay = useTourReplay();
  const tourEdit = useTour("edit");
  const clips = useMemo(() => [...(job?.result?.clips ?? [])].sort((a, b) => b.score - a.score), [job]);
  const running = busy(job?.status);
  const name = job?.result?.title || job?.params?.source?.title || job?.params?.source?.name || "Your video";
  useEffect(() => { document.title = `${running ? `${job?.progress ?? 0}% · ` : ""}${name} | Zyvo`; }, [running, job?.progress, name]);
  const editRef = useRef(null);
  const edit = (c) => { tourEdit.finish(); navigate(`?${demo ? "demo" : "find"}=${id}&edit=${c.id}`); };

  return (
    <div className="mx-auto w-full max-w-[1240px] px-3 pb-24 sm:px-6" data-testid="clip-folder">
      <header className="flex h-14 items-center gap-3">
        <button type="button" onClick={() => navigate("?")} aria-label="Back to Clipping Studio" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/75 hover:bg-white/[0.08] hover:text-white"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="min-w-0 truncate text-[16px] font-medium text-white">{name}</h1>
        {demo && <span className="shrink-0 rounded-full bg-[#BEF25E]/15 px-2.5 py-0.5 text-[12px] font-medium text-[#BEF25E]"><span className="hidden sm:inline">Demo project · free</span><span className="sm:hidden">Demo · free</span></span>}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button type="button" onClick={replay} aria-label="Show the tips again" title="Show the tips again" className="hidden h-9 w-9 place-items-center rounded-full sm:grid text-white/45 hover:bg-white/[0.08] hover:text-white"><CircleHelp className="h-5 w-5" /></button>
          {!demo && job?.status === "done" && job.zip_url && <a href={job.zip_url} download className="inline-flex h-10 items-center gap-2 rounded-[12px] bg-white px-4 text-[14px] font-medium text-black hover:bg-white/90"><Download className="h-4 w-4" />Export all</a>}
          {demo && <Primary onClick={() => navigate(`?new=1&t=${job?.template ?? "find"}`)} icon={job?.template ? Sparkles : Upload} className="!h-10 !rounded-[12px] !px-4 !text-[14px]">{job?.template ? "Make your own" : "Use your own video"}</Primary>}
        </div>
      </header>
      {job && (
        <p className="px-1 text-[14px] text-white/50">
          {clips.length > 0 && !running ? `${clips.length} ${clips.length === 1 ? "clip" : "clips"} · ` : ""}
          {job.params?.prompt ? <>looking for “{job.params.prompt}” · </> : null}{demo && job.template ? `${fmt(job.params?.seconds ?? 0)} long` : `${fmt(job.params?.seconds ?? 0)} searched`}
          {demo && " · open the clip to try the editor, nothing is charged"}
        </p>
      )}
      <ErrorLine>{error}</ErrorLine>
      {job?.status === "failed" && (String(job.error ?? "").startsWith("YOUTUBE_BLOCKED") ? (
        <div className="mt-4 rounded-[16px] border border-amber-300/25 bg-amber-300/[0.08] p-4" role="alert" data-testid="clip-folder-blocked">
          <p className="text-[14px] leading-[21px] text-amber-100">{friendly("YOUTUBE_BLOCKED")}</p>
          <button type="button" onClick={() => navigate("?new=1&t=find")} className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-white px-4 text-[14px] font-medium text-black hover:bg-white/90"><Upload className="h-4 w-4" />Upload the file instead</button>
        </div>
      ) : <ErrorLine>{friendly(String(job.error ?? "").split(":")[0], "This search didn't finish. Any credits it took are back in your balance.")}</ErrorLine>)}

      {!job && !error && <div className="clip-shimmer mt-6 h-[320px] rounded-[28px]" />}
      {running && !showReady && <Progress job={job} onSee={() => setShowReady(true)} />}
      {demo && clips.length === 1 && (
        <DemoView clip={clips[0]} onEdit={() => edit(clips[0])} editRef={editRef} />
      )}
      {demo && clips.length === 1 && tourEdit.show && <TipCard anchor={editRef} title={tourEdit.title} step={tourEdit.step} of={tourEdit.of} onDone={tourEdit.finish} side="bottom" media={<TipAnim id="edit" />}>This one is a demo: edit it for free to see how the editor works.</TipCard>}
      {(!running || showReady) && clips.length > 0 && !(demo && clips.length === 1) && (
        <>
          {running && <p className="clip-pulse mt-5 text-[14px] font-medium text-[#BEF25E]">{job.result?.ready ?? clips.length} of {job.result?.total ?? "?"} clips ready · {STAGES[job.step] ?? "Working"} ({job.progress}%)</p>}
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" data-testid="clip-results">
            {clips.map((c, i) => (
              <ClipCard key={c.id} clip={c} best={i === 0} delay={i * 50} demo={demo} onEdit={() => edit(c)} onOpen={!demo && c.video_url ? () => navigate(`?find=${id}&post=${c.id}`) : null} editRef={i === 0 ? editRef : null} />
            ))}
          </div>
          {tourEdit.show && <TipCard anchor={editRef} title={tourEdit.title} step={tourEdit.step} of={tourEdit.of} onDone={tourEdit.finish} side="right" media={<TipAnim id="edit" />}>{demo ? "This one is a demo: edit it for free to see how the editor works." : tourEdit.text}</TipCard>}
        </>
      )}
    </div>
  );
}

/**
 * (r8) a demo project (one clip): everything on one screen without scrolling. A smaller video with the score, title,
 * why and the Hook / Share / Story / Emotion grades NEXT to it on a computer (below it on a phone, compact); Edit always shows.
 */
function DemoView({ clip, onEdit, editRef }) {
  const [sound, setSound] = useState(false);
  return (
    <section className="clip-rise mt-3 flex flex-col items-center gap-4 lg:mt-5 lg:flex-row lg:items-start lg:justify-center lg:gap-10" data-testid="clip-demo-view">
      <button type="button" onClick={() => setSound((s) => !s)} aria-label={sound ? "Mute" : "Play with sound"} className="relative shrink-0 overflow-hidden rounded-[20px] ring-1 ring-white/10">
        <ShowcaseVideo poster={clip.thumb_url} src={clip.video_url} soundSrc={clip.video_url} sound={sound} auto className="aspect-[9/16] h-[clamp(240px,calc(100dvh-400px),330px)] lg:h-[clamp(320px,calc(100dvh-230px),600px)]" testid="clip-demo-video" />
        <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">{sound ? "Sound on" : "Tap for sound"}</span>
        <span className="absolute left-2.5 top-2.5 rounded-[8px] bg-black/70 px-2 py-0.5 text-[12px] font-medium tabular-nums text-white">{fmt(clip.seconds)}</span>
      </button>
      <div className="w-full max-w-[420px] lg:pt-2">
        <div className="flex items-start gap-3">
          <div className="shrink-0 text-center"><ScoreNum score={clip.score} className="!text-[30px] lg:!text-[40px]" /><p className="text-[11px] leading-none text-white/40">/100</p></div>
          <div className="min-w-0">
            <h2 className="line-clamp-2 text-[15px] font-medium leading-[20px] text-white lg:text-[18px] lg:leading-[24px]">{clip.title}</h2>
            <p className="mt-1 hidden text-[13px] leading-[18px] text-white/50 sm:line-clamp-3 lg:block">{clip.why}</p>
          </div>
        </div>
        {clip.scores && <div className="mt-3 lg:mt-5"><ScoreBars scores={clip.scores} /></div>}
        <div className="mt-4 flex gap-2 lg:mt-6">
          <button ref={editRef} type="button" onClick={onEdit} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-white text-[14px] font-semibold text-black transition hover:bg-white/90 active:scale-[.98]" data-testid="clip-card-edit"><Pencil className="h-4 w-4" />Edit this demo · free</button>
        </div>
      </div>
    </section>
  );
}

function Progress({ job, onSee }) {
  const ready = job.result?.ready ?? 0, total = job.result?.total;
  const pct = Math.max(2, job.progress ?? 0);
  const steps = ["audio", "transcribe", "spikes", "ranking", "clips"];
  const at = Math.max(0, steps.indexOf(job.step));
  return (
    <Panel className="relative mt-5 overflow-hidden p-6 sm:p-10">
      <Glow />
      <div className="relative flex flex-col items-center text-center">
        <div className="relative grid h-[150px] w-[150px] place-items-center">
          <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
            <circle cx="60" cy="60" r="52" stroke="rgba(255,255,255,.08)" strokeWidth="8" fill="none" />
            <circle cx="60" cy="60" r="52" stroke="#BEF25E" strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={2 * Math.PI * 52} strokeDashoffset={2 * Math.PI * 52 * (1 - pct / 100)} style={{ transition: "stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)", filter: "drop-shadow(0 0 10px rgba(190,242,94,.5))" }} />
          </svg>
          <span className="text-[40px] font-semibold tabular-nums text-white">{pct}<span className="text-[20px] text-white/50">%</span></span>
        </div>
        <p className="mt-5 text-[20px] font-medium text-white">{STAGES[job.step] ?? (job.status === "queued" ? "Getting ready" : "Working")}…</p>
        <p className="mt-1 text-[14px] text-white/55">{total ? `${ready} of ${total} clips ready` : "This takes a few minutes for a long stream."}</p>
        <ol className="mt-6 flex flex-wrap justify-center gap-2">
          {steps.map((s, i) => <li key={s} className={`rounded-[10px] px-3 py-1 text-[13px] font-medium ${i < at ? "bg-[#BEF25E]/15 text-[#BEF25E]" : i === at ? "bg-white text-black" : "bg-white/[0.06] text-white/40"}`}>{STAGES[s]}</li>)}
        </ol>
        {ready > 0 && <div className="mt-6"><Primary onClick={onSee} icon={Play}>See ready ones</Primary></div>}
        <p className="mt-6 inline-flex items-center gap-2 text-[13px] text-white/45"><Mail className="h-4 w-4" />You can close this page: we'll email you when every clip is ready.</p>
      </div>
    </Panel>
  );
}

function ClipCard({ clip, best, delay, demo, onEdit, onOpen = null, editRef }) {
  const v = useRef(null);
  return (
    <article className="clip-rise group min-w-0" style={{ animationDelay: `${delay}ms` }} data-testid="clip-card">
      <button type="button" onClick={onOpen ?? onEdit} aria-label={onOpen ? `Open ${clip.title}` : `Edit ${clip.title}`} className="relative block aspect-[9/16] w-full overflow-hidden rounded-[20px] bg-black ring-1 ring-white/[0.08] transition group-hover:ring-white/40"
        onMouseEnter={() => v.current?.play().catch(() => {})} onMouseLeave={() => { if (v.current) { v.current.pause(); v.current.currentTime = 0; } }}>
        {clip.expired
          ? <span className="grid h-full w-full place-items-center bg-white/[0.04]" data-testid="clip-card-expired"><span className="rounded-full bg-black/60 px-3 py-1 text-[12px] font-bold text-white/80">Expired</span></span>
          : <video ref={v} src={clip.video_url ?? undefined} poster={clip.thumb_url ?? undefined} muted playsInline loop preload="none" className="h-full w-full object-cover" />}
        <span className="absolute left-2.5 top-2.5 rounded-[8px] bg-black/70 px-2 py-0.5 text-[12px] font-medium text-white">#{clip.rank}</span>
        {best && <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-[8px] bg-[#BEF25E] px-2 py-0.5 text-[12px] font-semibold text-black"><Sparkles className="h-3 w-3" />Top pick</span>}
        <span className="absolute bottom-2.5 right-2.5 rounded-[8px] bg-black/70 px-2 py-0.5 text-[12px] font-medium tabular-nums text-white">{fmt(clip.seconds)}</span>
        <span className="absolute inset-0 hidden items-center justify-center bg-black/35 group-hover:flex"><span className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-white px-4 text-[14px] font-medium text-black"><Pencil className="h-4 w-4" />Edit</span></span>
      </button>
      <div className="mt-3 flex items-start gap-3 px-0.5">
        <div className="shrink-0 text-center"><ScoreNum score={clip.score} /><p className="text-[11px] leading-none text-white/40">/100</p></div>
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-[14px] font-medium leading-[20px] text-white">{clip.title}</h3>
          <p className="mt-0.5 line-clamp-2 text-[12px] leading-[17px] text-white/50">{clip.why}</p>
        </div>
      </div>
      {clip.scores && <div className="mt-3 px-0.5"><ScoreBars scores={clip.scores} /></div>}
      <div className="relative mt-3 flex gap-2">
        <button ref={editRef} type="button" onClick={onEdit} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-white text-[13px] font-medium text-black hover:bg-white/90" data-testid="clip-card-edit"><Pencil className="h-3.5 w-3.5" />Edit</button>
        {!demo && clip.video_url && <a href={clip.video_url} download={`${clip.title || clip.id}.mp4`} aria-label="Download" title={KEEP_LINE} className="grid h-9 w-10 place-items-center rounded-[10px] bg-white/[0.08] text-white/85 hover:bg-white/[0.14]"><Download className="h-4 w-4" /></a>}
      </div>
      {!demo && clip.video_url && <p className="mt-1.5 px-0.5 text-[11px] leading-[15px] text-white/45">{KEEP_LINE}</p>}
    </article>
  );
}

/** the account's searches ("folders"), newest first (Maestro's "show my clips") */
export function ClipFolders() {
  const { jobs } = useFinds(true);
  const navigate = useNavigate();
  if (!jobs?.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-[18px] font-medium text-white">Your projects</h2>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {jobs.slice(0, 9).map((j) => {
          const clips = j.result?.clips ?? [];
          const name = j.result?.title || j.params?.source?.title || j.params?.source?.name || "Your video";
          return (
            <button key={j.id} type="button" onClick={() => navigate(`${studioPath("clipping")}?find=${j.id}`)} className="clip-rise flex items-center gap-3 rounded-[20px] border border-white/[0.08] bg-white/[0.04] p-3 text-left transition hover:border-white/30">
              <div className="relative grid h-[72px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-[12px] bg-white/[0.06]">
                {clips[0]?.thumb_url ? <img src={clips[0].thumb_url} alt="" className="h-full w-full object-cover" /> : <FolderOpen className="h-5 w-5 text-white/50" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium text-white">{name}</p>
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

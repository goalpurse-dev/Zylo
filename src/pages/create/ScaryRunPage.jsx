// One Scary Stories episode being made, then played. Polls scary-api; when it's done and the series has more episodes,
// the next-episode popup offers the next part.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { removalDay, scaryStatus } from "../../lib/scaryStories";
import NextEpisodePopup from "../../components/scary/NextEpisodePopup";
import { pollWhileVisible } from "../../lib/visiblePoll";

const STEP = { queued: "Waiting for the studio…", writing: "Writing a fresh script…", rendering: "Drawing and voicing your episode…", done: "Ready", failed: "Not made" };

export default function ScaryRunPage() {
  const { runId } = useParams();
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [popup, setPopup] = useState(false);
  useEffect(() => {
    let live = true;
    // every 5 s while visible, stops at done/failed (lib/visiblePoll.js)
    const stop = pollWhileVisible(async () => {
      try {
        const r = await scaryStatus(runId);
        if (!live) return false;
        setS(r); setError(null);
        if (r.run.status === "done") { if (r.next) setPopup(true); return false; }
        return r.run.status !== "failed";
      } catch (e) { if (live) setError(e.message); throw e; }
    }, 5000);
    return () => { live = false; stop(); };
  }, [runId]);

  if (error) return <div className="mx-auto max-w-[560px] px-4 py-16 text-center text-rose-300">{error}</div>;
  if (!s) return <div className="grid place-items-center py-24"><Loader2 className="h-6 w-6 animate-spin text-rose-300" aria-label="Loading" /></div>;
  const { run, series, video, next, free } = s;
  return (
    <div className="mx-auto w-full max-w-[560px] px-4 py-8" data-testid="scary-run">
      <p className="text-[12px] font-black tracking-wider text-rose-300">SCARY STORIES · EPISODE {run.episode} OF {series.episodes}</p>
      <h1 className="mt-1 text-[26px] font-black text-white">{series.title}</h1>
      {run.status !== "done" && run.status !== "failed" && (
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <p className="flex items-center gap-2 text-[14px] text-white/85"><Loader2 className="h-4 w-4 animate-spin" />{STEP[run.status]}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-rose-500 transition-all" style={{ width: `${Math.max(4, run.progress)}%` }} /></div>
          <p className="mt-2 text-[12px] text-white/55">Usually 3–5 minutes. You can leave this page; it keeps going.</p>
        </div>
      )}
      {/* (owner 2026-12-04) a free episode removed at its deadline (nothing was bought) */}
      {free?.removed && (
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-[14px] text-white/80" data-testid="scary-free-removed">
          This free episode was removed after 4 days, so its episode 2 can't be made any more.
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/pricing" className="rounded-xl bg-rose-500 px-4 py-2 text-[13px] font-black text-white hover:bg-rose-400">See plans</Link>
            <Link to="/create/short-form?template=the-witness" className="rounded-xl border border-white/15 px-4 py-2 text-[13px] font-bold text-white/80 hover:text-white">New story</Link>
          </div>
        </div>
      )}
      {run.status === "failed" && <p className="mt-6 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-[14px] text-rose-100">{run.error}</p>}
      {video && (
        <div className="mt-6">
          <video src={video} controls autoPlay playsInline className="mx-auto aspect-[9/16] w-full max-w-[360px] rounded-2xl bg-black" data-testid="scary-video" />
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <a href={video} download className="rounded-xl border border-white/15 px-4 py-2 text-[13px] font-bold text-white hover:border-white/30">Download</a>
            {next && <button type="button" onClick={() => setPopup(true)} className="rounded-xl bg-rose-500 px-4 py-2 text-[13px] font-black text-white hover:bg-rose-400">{free ? `Finish episode ${next.episode}` : `Make episode ${next.episode}`}</button>}
            <Link to="/create/short-form?template=the-witness" className="rounded-xl border border-white/15 px-4 py-2 text-[13px] font-bold text-white/80 hover:text-white">New story</Link>
          </div>
          {free?.expiresAt && next && <p className="mt-3 text-center text-[13px] text-rose-200" data-testid="scary-free-deadline">Free episode: kept until {removalDay(free.expiresAt)}. Unlock a plan to keep it and make episode {next.episode}.</p>}
        </div>
      )}
      {popup && <NextEpisodePopup next={next} series={series} free={free} onClose={() => setPopup(false)} />}
    </div>
  );
}

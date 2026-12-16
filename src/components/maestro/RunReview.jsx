// ONE RUN'S REVIEW, OPENED BY ITS ID (owner 2026-11-29: the "waiting for your review" bar must open THAT review, from
// any device or chat). /maestro?review=<runId>: the run's live feed with the director review, the same as under the
// Generate card (TownLiveFeed); its actions go to blocky-worlds-api with this run id. The server says whose run it is:
// another account's run (or a gone one) shows a plain line, never someone else's shots.
import { useEffect, useState } from "react";
import { pollWhileVisible } from "../../lib/visiblePoll";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { MAESTRO_PATH } from "../../data/styles";
import { worldsCall } from "../viral-tools/blocky-worlds/api/blockyWorldsApi";
import { mergeLive, stepLine } from "../../lib/townLive";
import TownLiveFeed from "./TownLiveFeed";

export default function RunReview({ runId }) {
  const [feed, setFeed] = useState(null);
  const [run, setRun] = useState(null);   // { title, status, pct, stage, progress, url }
  const [gone, setGone] = useState(null);
  useEffect(() => {
    let live = true;
    const tick = async () => {
      try {
        const v = await worldsCall("status", { runId });
        if (!live) return;
        setFeed((prev) => mergeLive(prev, v?.live));
        setRun({ title: v?.title ?? "", status: v?.status, pct: Number(v?.pct ?? 0), stage: v?.stage, progress: v?.progress, url: v?.finalUrl ?? null });
        return !["done", "failed"].includes(v?.status);
      } catch (e) {
        if (live) setGone(e?.code === "NOT_FOUND" || e?.code === "FORBIDDEN" ? "We couldn't find this video on your account." : "We couldn't load this review right now. Try again in a moment.");
        return !(e?.code === "NOT_FOUND" || e?.code === "FORBIDDEN");
      }
    };
    // every 8 s while the tab is visible, until done / failed / not found (lib/visiblePoll.js)
    const stop = pollWhileVisible(tick, 8000);
    return () => { live = false; stop(); };
  }, [runId]);
  const onReview = (action, body = {}) => worldsCall(action, { runId, ...body });
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-8 pt-4" data-testid="run-review">
      <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-white/55">Your video</p>
      <h1 className="mt-0.5 text-[19px] font-black text-white">{run?.title || "In This Town"}</h1>
      {gone && <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[13.5px] text-white/85">{gone} <Link to={MAESTRO_PATH} className="font-bold text-lime-300">Back to Maestro</Link></p>}
      {!gone && !run && <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-lime-300" aria-label="Loading" /></div>}
      {!gone && run?.status === "done" && (
        <div className="mt-3">
          <p className="text-[13.5px] text-white/85">This video is finished.</p>
          {run.url && <video src={run.url} controls playsInline className="mt-2 block h-auto max-h-[60vh] w-auto max-w-full rounded-2xl" />}
          <Link to="/workspace/creations" className="mt-2 inline-block text-[13px] font-bold text-lime-300">In your Library</Link>
        </div>
      )}
      {!gone && run?.status === "failed" && <p className="mt-3 text-[13.5px] text-rose-200">This video didn't make it. Your credits were given back.</p>}
      {!gone && run && !["done", "failed"].includes(run.status) && (
        <TownLiveFeed runId={runId} feed={feed} line={stepLine({ status: run.status, stage: run.stage, progress: run.progress }, feed)} pct={run.pct} minutes={1} onReview={onReview} />
      )}
    </div>
  );
}

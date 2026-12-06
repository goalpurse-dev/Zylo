// NIGHTMARE WHEEL job card in Maestro (owner 2026-12-05 round 5, OWNER-ONLY: the server's nightmare-wheel-api 404s
// everyone else). Maestro's answer carries one line `NIGHTMARE_WHEEL_JOB {json}` (the brief asks for it); this card
// starts the job on Fly, shows the script's stills with a fix box per scene, then the final render and the video.
// The job id is remembered per message (localStorage), so a reload shows where it is.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

const call = async (action, body = {}) => {
  const { data, error } = await supabase.functions.invoke("nightmare-wheel-api", { body: { action, ...body } });
  if (error) {
    let msg = error.message, extra = {};
    try { extra = (await error.context?.json?.()) ?? {}; msg = extra.error ?? msg; } catch { /* keep */ }
    throw Object.assign(new Error(msg), { buy: extra.code === "INSUFFICIENT_CREDITS" ? (extra.buy_url ?? "/billing") : null });
  }
  return data;
};
const LABEL = { queued_stills: "Waking the render machine…", writing: "Writing the story + one still per scene…", review: "Ready for your review", queued_final: "Waking the render machine…", rendering: "Rendering the final video…", done: "Done", failed: "Failed" };
const busy = (s) => ["queued_stills", "writing", "queued_final", "rendering"].includes(s);

export default function NightmareWheelCard({ params, cardKey }) {
  const KEY = `nw-job:${cardKey}`;
  const [jobId, setJobId] = useState(() => { try { return localStorage.getItem(KEY); } catch { return null; } });
  const [job, setJob] = useState(null);
  const [fixes, setFixes] = useState({});
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const [buy, setBuy] = useState(null);
  // (round 7) the price before Start: tool_prices via the API (60/90/120 s + the fix round) and the balance
  const [price, setPrice] = useState(null);
  useEffect(() => { call("price").then(setPrice).catch(() => setPrice(null)); }, [job?.status]);
  const fail = (e) => { setError(e.message); setBuy(e.buy ?? null); };

  const refresh = useCallback(async () => {
    if (!jobId) return;
    try { const r = await call("status", { id: jobId }); setJob(r.job); } catch (e) { fail(e); }
  }, [jobId]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!job || !busy(job.status)) return undefined;
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [job, refresh]);

  const start = async () => {
    setSending(true); setError(null); setBuy(null);
    try { const r = await call("start", params); setJobId(r.job.id); setJob(r.job); try { localStorage.setItem(KEY, r.job.id); } catch { /* no storage */ } }
    catch (e) { fail(e); } finally { setSending(false); }
  };
  const final = async () => {
    setSending(true); setError(null); setBuy(null);
    try { const r = await call("final", { id: jobId, fixes }); setJob(r.job); } catch (e) { fail(e); } finally { setSending(false); }
  };

  const p = job?.pick ?? params ?? {};
  const len = Number(params?.length ?? 60);
  const cost = price?.prices?.[len] ?? null;
  const anyFix = Object.values(fixes).some((v) => String(v ?? "").trim());
  return (
    <div className="mt-3 rounded-2xl border border-red-400/25 bg-gradient-to-b from-red-950/30 to-blue-950/30 p-4 text-[14px]" data-testid="nw-card">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[12px] font-bold uppercase tracking-wider text-red-300">Nightmare Wheel · owner test</div>
          <div className="font-semibold text-white">{p.nightmare ?? "spin"} vs {p.savior ?? "spin"} · {params?.length ?? 60} s</div>
        </div>
        {!jobId && <button disabled={sending} onClick={start} className="rounded-xl bg-red-500 px-4 py-2 font-bold text-white disabled:opacity-50">{sending ? "Starting…" : `Start (step 1)${cost ? ` · ${cost} credits` : ""}`}</button>}
      </div>
      {!jobId && price && <div className="mt-1 text-[12.5px] text-white/60">{cost} credits for the {len} s video (charged at Start, refunded if it fails on our side) · the optional "let AI fix it" round is {price.prices.fix} more · you have {price.balance}</div>}
      {job && <div className="mt-2 text-white/80">{LABEL[job.status] ?? job.status}{busy(job.status) ? ` · ${job.progress ?? 0}%` : ""}</div>}
      {job?.status === "failed" && <div className="mt-1 text-red-300">{job.error}</div>}
      {job?.status === "review" && (
        <div className="mt-3 space-y-3">
          {job.sheet_url && <a href={job.sheet_url} target="_blank" rel="noreferrer" className="text-[12.5px] text-lime-300 underline">Open the contact sheet</a>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(job.stills ?? []).map((s) => (
              <div key={s.scene} className="rounded-xl bg-black/30 p-2">
                {s.url && <img src={s.url} alt={`scene ${s.scene}`} className="w-full rounded-lg" loading="lazy" />}
                <div className="mt-1 text-[12px] text-white/70">{s.scene}. {s.say}</div>
                <input value={fixes[s.scene] ?? ""} onChange={(e) => setFixes({ ...fixes, [s.scene]: e.target.value })} placeholder="fix (optional)" className="mt-1 w-full rounded-md bg-white/[0.06] px-2 py-1 text-[12px] text-white" />
              </div>
            ))}
          </div>
          <button disabled={sending} onClick={final} className="rounded-xl bg-blue-500 px-4 py-2 font-bold text-white disabled:opacity-50">{sending ? "Sending…" : anyFix ? `Fix it + make the final (${price?.prices?.fix ?? "?"} credits)` : "Make the final video (step 2, no extra cost)"}</button>
        </div>
      )}
      {job?.status === "done" && job.video_url && (
        <div className="mt-3">
          <video src={job.video_url} controls playsInline className="max-h-[70vh] w-full rounded-xl bg-black" />
          <div className="mt-1 text-[12px] text-white/60">{Math.round(job.duration_sec ?? 0)} s · cost ${Number(job.cost?.total ?? 0).toFixed(3)} · <a href={job.video_url} download className="underline">download</a></div>
        </div>
      )}
      {error && <div className="mt-2 text-red-300">{error} {buy && <a href={buy} className="font-bold underline">Buy credits</a>}</div>}
      {job?.status === "failed" && job.refunded_at && <div className="mt-1 text-[12.5px] text-lime-300">{job.credits_refunded} credits refunded.</div>}
    </div>
  );
}

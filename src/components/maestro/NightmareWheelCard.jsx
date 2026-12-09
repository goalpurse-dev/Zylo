// NIGHTMARE WHEEL job card in Maestro (owner 2026-12-05 round 5, OWNER-ONLY: the server's nightmare-wheel-api 404s
// everyone else). Maestro's answer carries one line `NIGHTMARE_WHEEL_JOB {json}` (the brief asks for it); this card
// starts the job on Fly, shows the script's stills with a fix box per scene, then the final render and the video.
// The job id is remembered per message (localStorage), so a reload shows where it is.
import { useCallback, useEffect, useState } from "react";
import { call } from "../../lib/nightmareWheelApi";
import { useAuth } from "../../context/AuthContext";
import { rememberAfterLogin } from "../../lib/afterLogin";
import { prizeUsed, usePrizeFor } from "../../lib/wheel";
import { nightmareById, roomById, saviorById } from "../../lib/nightmareWheelPairs";

const LABEL = { queued_stills: "Waking the render machine…", writing: "Writing the story + one still per scene…", review: "Ready for your review", queued_final: "Waking the render machine…", rendering: "Rendering the final video…", done: "Done", failed: "Failed" };
const busy = (s) => ["queued_stills", "writing", "queued_final", "rendering"].includes(s);

const nameOf = (id, find) => (id === "spin" || !id ? "Spin" : find(id)?.name ?? id);

/** params: the job's picks; cardKey: where the job id is remembered; onReset: "Make another" after a finished job */
export default function NightmareWheelCard({ params, cardKey, onReset = null }) {
  const KEY = `nw-job:${cardKey}`;
  const { user } = useAuth() ?? {};
  const [jobId, setJobId] = useState(() => { try { return localStorage.getItem(KEY); } catch { return null; } });
  const [job, setJob] = useState(null);
  const [fixes, setFixes] = useState({});
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const [buy, setBuy] = useState(null);
  // (round 7) the price before Start: tool_prices via the API (60/90/120 s + the fix round) and the balance
  const [price, setPrice] = useState(null);
  useEffect(() => { if (user) call("price").then(setPrice).catch(() => setPrice(null)); }, [job?.status, user]);
  const fail = (e) => { setError(e.message); setBuy(e.buy ?? null); };
  // (owner 2026-12-09) a won wheel prize: this video is free at the prize's length (the server checks and takes it)
  const prize = usePrizeFor("nightmare-wheel", !jobId);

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

  // (owner 2026-12-07) signed out: Start asks for the sign-in and comes back to this page afterwards
  const signIn = () => { rememberAfterLogin(window.location.pathname + window.location.search); window.location.assign("/login"); };
  const start = async () => {
    setSending(true); setError(null); setBuy(null);
    try { const r = await call("start", prize ? { ...params, length: prize.length, prizeId: prize.id } : params); if (prize) prizeUsed(); setJobId(r.job.id); setJob(r.job); try { localStorage.setItem(KEY, r.job.id); } catch { /* no storage */ } }
    catch (e) { fail(e); } finally { setSending(false); }
  };
  const final = async () => {
    setSending(true); setError(null); setBuy(null);
    try { const r = await call("final", { id: jobId, fixes }); setJob(r.job); } catch (e) { fail(e); } finally { setSending(false); }
  };

  const p = job?.pick ?? params ?? {};
  // (owner 2026-12-09) a won wheel prize: the video is free at the prize's length; the free first short is not used
  const len = prize ? prize.length : Number(params?.length ?? 60);
  // (owner 2026-12-07) the free first short: 60 s, once per account, the first 300 in total (the server decides)
  const free = !prize && Boolean(price?.free?.eligible) && len === (price?.free?.length ?? 60);
  const cost = prize || free ? 0 : price?.prices?.[len] ?? null;
  const anyFix = Object.values(fixes).some((v) => String(v ?? "").trim());
  return (
    <div className="mt-3 rounded-2xl border border-red-400/25 bg-gradient-to-b from-red-950/30 to-blue-950/30 p-4 text-[14px]" data-testid="nw-card">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[12px] font-bold uppercase tracking-wider text-red-300">Nightmare Wheel</div>
          <div className="font-semibold text-white">{nameOf(p.nightmare, nightmareById)} vs {nameOf(p.savior, saviorById)} · {params?.length ?? 60} s{p.room && p.room !== "auto" ? ` · ${roomById(p.room)?.name ?? p.room}` : ""}</div>
        </div>
        {!jobId && !user && <button onClick={signIn} className="rounded-xl bg-red-500 px-4 py-2 font-bold text-white" data-testid="nw-sign-in">Sign in to make it</button>}
        {!jobId && user && <button disabled={sending} onClick={start} className="rounded-xl bg-red-500 px-4 py-2 font-bold text-white disabled:opacity-50">{sending ? "Starting…" : prize ? "Start (step 1) · Free" : `Start (step 1)${free ? " · FREE" : cost ? ` · ${cost} credits` : ""}`}</button>}
      </div>
      {!jobId && !user && <div className="mt-1 text-[12.5px] text-white/60" data-testid="nw-sign-in-note">Sign in (free) to make your video. You come right back here.</div>}
      {!jobId && user && prize && <div className="mt-1 text-[12.5px] font-bold text-lime-300" data-testid="nw-prize">Prize · Free: your {len} s video from the wheel, nothing is charged.</div>}
      {!jobId && free && <div className="mt-1 text-[12.5px] font-semibold text-lime-200" data-testid="nw-free">Your first 60 s short is free. The optional "let AI fix it" round is {price.prices.fix} credits.</div>}
      {!jobId && price && !free && !prize && price.free?.eligible && len !== 60 && <div className="mt-1 text-[12.5px] text-lime-200/90" data-testid="nw-free-hint">Pick 60 s to make your first short for free.</div>}
      {!jobId && price && !free && !prize && <div className="mt-1 text-[12.5px] text-white/60" data-testid="nw-price">{cost} credits for the {len} s video (charged at Start, refunded if it fails on our side) · the optional "let AI fix it" round is {price.prices.fix} more · you have {price.balance}</div>}
      {/* (round 8) not enough credits: said before Start too (the server refuses it anyway and charges nothing) */}
      {!jobId && price && !free && !prize && cost != null && price.balance < cost && !error && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/30 bg-amber-300/[0.08] p-2.5 text-[13px] text-amber-100" data-testid="nw-short">
          Not enough credits: this video costs {cost} credits and you have {price.balance}.
          <a href={price.buy_url ?? "/billing"} className="rounded-lg bg-lime-300 px-3 py-1 text-[12.5px] font-black text-[#11150D]" data-testid="nw-buy">Buy credits</a>
        </div>
      )}
      {job && <div className="mt-2 text-white/80">{LABEL[job.status] ?? job.status}{busy(job.status) ? ` · ${job.progress ?? 0}%` : ""}</div>}
      {job?.status === "failed" && <div className="mt-1 text-red-300">{job.error}</div>}
      {job?.status === "review" && (
        <div className="mt-3 space-y-3">
          <p className="text-[12.5px] text-white/65">Check each scene. Write a fix under any scene and the AI rewrites it ({price?.prices?.fix ?? "?"} credits for the fix round). No fixes = no extra cost.</p>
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
          <div className="mt-1 text-[12px] text-white/60">{Math.round(job.duration_sec ?? 0)} s · <a href={job.video_url} download className="underline">download</a></div>
        </div>
      )}
      {error && <div className="mt-2 flex flex-wrap items-center gap-2 text-red-300" data-testid="nw-error">{error} {buy && <a href={buy} className="rounded-lg bg-lime-300 px-3 py-1 text-[12.5px] font-black text-[#11150D]" data-testid="nw-buy">Buy credits</a>}</div>}
      {onReset && (job?.status === "done" || job?.status === "failed") && <button type="button" onClick={() => { try { localStorage.removeItem(KEY); } catch { /* no storage */ } onReset(); }} className="mt-3 rounded-xl border border-white/15 px-4 py-2 text-[13px] font-bold text-white/85 hover:border-white/35">Make another</button>}
      {job?.status === "failed" && job.refunded_at && <div className="mt-1 text-[12.5px] text-lime-300">{job.credits_refunded} credits refunded.</div>}
    </div>
  );
}

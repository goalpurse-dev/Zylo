// THE VIDEO BEING MADE, BIG (owner 2026-12-09): on the generate page, pressing Create turns the "This is what you'll
// get" example into the live progress in that same spot: an animated "Making your video…", the four steps and a % bar.
// When it is done the finished video plays right there and the editor opens on its own (once per video; its
// "Download · Free" button is in the editor's top bar, and here too). The small "Your videos" list stays below the form.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Download, Loader2, Pencil, Plus, RotateCcw } from "lucide-react";

const STEPS = ["Writing captions", "Recording the voice", "Adding the background", "Putting it together"];
// the worker's step -> which of the four is on, and where the bar may creep to before the next real update
const STAGE = { voice: 1, transcribe: 1, card: 2, document: 2, encode: 3, zip: 3 };
const CAP = [18, 58, 78, 97];
const opened = (id) => { try { return sessionStorage.getItem(`zyvo:clip-opened:${id}`) === "1"; } catch { return false; } };
const markOpened = (id) => { try { sessionStorage.setItem(`zyvo:clip-opened:${id}`, "1"); } catch { /* private mode */ } };

export default function MakingVideo({ job, onAnother, compact = false }) {
  const navigate = useNavigate();
  const box = useRef(null);
  const done = job.status === "done", failed = job.status === "failed";
  const stage = done ? 4 : job.status === "queued" || !job.step ? 0 : STAGE[job.step] ?? 1;
  const real = Math.max(0, Math.min(100, Number(job.progress) || 0));
  const [shown, setShown] = useState(real);
  // the bar never sits still and never jumps back: it creeps toward the next step's cap, then follows the real number
  useEffect(() => {
    if (done) { setShown(100); return undefined; }
    if (failed) return undefined;
    const cap = Math.max(real, CAP[Math.min(stage, 3)]);
    const t = setInterval(() => setShown((s) => Math.min(cap, Math.max(s, real) + Math.max(0.12, (cap - s) * 0.035))), 250);
    return () => clearInterval(t);
  }, [done, failed, real, stage]);
  useEffect(() => { box.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [job.id]);

  // done: open the editor on its own, once (back from the editor, the video is still here)
  const clip = job.result?.clips?.[0] ?? null;
  const editPath = clip ? `?find=${job.id}&edit=${clip.id}` : null;
  useEffect(() => {
    if (!done || !editPath || opened(job.id)) return undefined;
    const t = setTimeout(() => { markOpened(job.id); navigate(editPath); }, 1800);
    return () => clearTimeout(t);
  }, [done, editPath, job.id, navigate]);

  const pct = Math.round(shown);
  return (
    <div ref={box} className={`clip-rise ${compact ? "mx-auto w-full max-w-[320px]" : ""}`} data-testid="clip-making" data-status={job.status}>
      <div className="relative mx-auto aspect-[9/16] w-[min(100%,calc((100dvh-250px)*0.5625))] min-w-[200px] overflow-hidden rounded-[20px] bg-[#111418] ring-1 ring-white/10">
        {done && job.video_url ? (
          <video key={job.video_url} src={job.video_url} poster={clip?.thumb_url ?? undefined} autoPlay muted playsInline controls loop className="h-full w-full bg-black object-cover" data-testid="clip-making-video" />
        ) : (
          <>
            {/* the animated "being made" frame: a slow green glow sweeping up, a pulsing ring */}
            <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_50%_at_50%_100%,rgba(190,242,94,.22),transparent_70%)]" />
            {!failed && <div aria-hidden className="clip-making-sweep absolute inset-x-0 h-1/2 bg-gradient-to-t from-transparent via-[#BEF25E]/[0.10] to-transparent" />}
            <div className="relative flex h-full flex-col justify-center px-5">
              {failed ? (
                <div className="text-center" role="alert">
                  <p className="text-[17px] font-semibold text-white">That one didn't finish</p>
                  <p className="mt-1.5 text-[13px] leading-[18px] text-white/60">{job.credits_refunded ? `Your ${job.credits_refunded} credits are back. ` : ""}Please try again.</p>
                </div>
              ) : (
                <>
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#BEF25E]/10 ring-1 ring-[#BEF25E]/40"><Loader2 className="h-7 w-7 animate-spin text-[#BEF25E]" /></span>
                  <p className="mt-4 text-center text-[18px] font-semibold text-white" aria-live="polite">Making your video<span className="clip-dots" /></p>
                  <ol className="mt-5 space-y-2.5" data-testid="clip-making-steps">
                    {STEPS.map((s, i) => (
                      <li key={s} className={`flex items-center gap-2.5 text-[13.5px] transition ${i < stage ? "text-white/55" : i === stage ? "font-semibold text-white" : "text-white/30"}`} data-on={i === stage ? "1" : undefined}>
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${i < stage ? "bg-[#BEF25E] text-black" : i === stage ? "ring-2 ring-[#BEF25E]" : "ring-1 ring-white/20"}`}>
                          {i < stage ? <Check className="h-3 w-3" strokeWidth={3} /> : i === stage ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#BEF25E]" /> : null}
                        </span>
                        {s}
                      </li>
                    ))}
                  </ol>
                  <div className="mt-6">
                    <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#BEF25E] transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} data-testid="clip-making-bar" /></div>
                    <p className="mt-1.5 flex justify-between text-[12px] text-white/50"><span>{job.status === "queued" ? "Starting the render machine" : "About a minute"}</span><span className="tabular-nums text-white/80">{pct}%</span></p>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {done && editPath && <button type="button" onClick={() => { markOpened(job.id); navigate(editPath); }} className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-white px-4 text-[14px] font-medium text-black hover:bg-white/90" data-testid="clip-making-edit"><Pencil className="h-4 w-4" />Open in editor</button>}
        {done && job.video_url && <a href={job.video_url} download className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#BEF25E] px-4 text-[14px] font-semibold text-black hover:brightness-105" data-testid="clip-making-download"><Download className="h-4 w-4" />Download · Free</a>}
        {(done || failed) && <button type="button" onClick={onAnother} className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-white/[0.08] px-4 text-[14px] font-medium text-white hover:bg-white/[0.14]" data-testid="clip-making-another">{failed ? <RotateCcw className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{failed ? "Try again" : "Make another"}</button>}
      </div>
      {done && editPath && !opened(job.id) && <p className="mt-2 text-center text-[12px] text-white/45">Opening the editor…</p>}
    </div>
  );
}

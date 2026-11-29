// In This Town, live in the chat (owner 2026-11-27; docs/in-this-town-live-feed.md): the current step, the grid that
// fills in one still at a time ("17 of 38 shots"), a repaired shot replacing its old still. The finished video is
// shown by the card itself (MaestroCards GenerateCard). Without a feed (not the owner's Three.js run) only the step
// line and the bar show.
// THE DIRECTOR REVIEW (owner 2026-11-28: "the customer is the director"): after the test shots the run waits for the
// customer, no countdown. Marked shots with plain reasons, any shot opens larger with its line and the engine's
// suggested fix in the bar, quick-fix chips, "Describe the whole scene", "Let AI fix the flagged shots", and one main
// button: "Make my video".
import { useEffect, useRef, useState } from "react";
import { Clapperboard, Loader2, Send, Sparkles, Wand2 } from "lucide-react";
import { REVIEW_HELP, REVIEW_HINT, REVIEW_NOTE_MAX, REVIEW_TUTORIAL, STALL_MS, TOWN_ETA, busyWords, fixesWords, flaggedWords } from "../../lib/townLive";

const KEY_STEPS = [
  { id: "directing", label: "Plan" },
  { id: "previews", label: "Test shots" },
  { id: "review", label: "Your review" },
  { id: "fixing", label: "Fixes" },
  { id: "rendering", label: "Final video" },
];
const ORDER = ["voice", "directing", "previews", "checking", "review", "fixing", "rendering", "finishing", "done"];
const reached = (stage, id) => ORDER.indexOf(stage) >= ORDER.indexOf(id);
/** the quick fixes when the engine sends no list of its own */
export const QUICK_DEFAULT = [
  { id: "wrong_place", label: "Wrong place" }, { id: "closer", label: "Camera closer" },
  { id: "too_dark", label: "Too dark" }, { id: "redo", label: "Redo this shot" },
];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// every frame shows its spoken line under it, readable without tapping (owner 2026-11-28); a flagged one its reason too;
// a shot being re-shot a spinner until its new still is in
function Tile({ s, now, picked, onPick, reshooting, big }) {
  const flash = s.replacedAt && now - s.replacedAt < 9000;
  const ring = reshooting ? "ring-2 ring-sky-300/80" : s.flag ? "ring-2 ring-amber-300/90" : s.state === "fail" ? "ring-2 ring-rose-400/80" : s.state === "repaired" || s.state === "safe" ? "ring-2 ring-lime-300/80" : "ring-1 ring-white/10";
  const title = `Shot ${s.n}${s.text ? `: ${s.text}` : ""}${s.flag ? ` (needs a look: ${s.flag.why})` : s.state === "fail" ? " (needs a fix)" : ""}${s.change ? ` (changed: ${s.change})` : ""}`;
  return (
    <div title={title} role={onPick ? "button" : undefined} tabIndex={onPick ? 0 : undefined} onClick={onPick ? () => onPick(s.n) : undefined} onKeyDown={onPick ? (e) => { if (e.key === "Enter") onPick(s.n); } : undefined}
      className={`min-w-0 ${onPick ? "cursor-pointer" : ""}`} data-testid="town-shot" data-state={s.state} data-v={s.v} data-flag={s.flag ? "1" : undefined} data-reshooting={reshooting ? "1" : undefined}>
      <div className={`relative aspect-[9/16] overflow-hidden rounded-lg bg-white/[0.05] ${picked ? "ring-[3px] ring-white" : ring} ${flash ? "animate-pulse" : ""}`}>
        {s.thumbUrl
          ? <img key={`${s.n}-${s.v}`} src={s.thumbUrl} alt="" loading="lazy" className={`h-full w-full object-cover opacity-0 transition-opacity duration-500 ${reshooting ? "brightness-50" : ""}`} onLoad={(e) => { e.currentTarget.style.opacity = "1"; }} />
          : <span className="absolute inset-0 grid place-items-center text-[10.5px] font-bold text-white/35">{s.n}</span>}
        {reshooting && <span className="absolute inset-0 grid place-items-center"><span className="flex flex-col items-center gap-1 text-[10px] font-black text-white"><Loader2 className="h-5 w-5 animate-spin" />Being re-shot</span></span>}
        {!reshooting && (s.state === "repaired" || s.state === "safe") && !s.flag && <span className="absolute inset-x-0 bottom-0 bg-lime-300/90 py-px text-center text-[9px] font-black text-[#11150D]">Changed</span>}
        {!reshooting && s.flag && <span className="absolute inset-x-0 bottom-0 bg-amber-300/95 py-px text-center text-[9px] font-black text-[#11150D]">Needs a look</span>}
        {!reshooting && (s.flag || s.state === "fail") && <span className={`absolute right-0.5 top-0.5 grid h-3.5 w-3.5 place-items-center rounded-full text-[9px] font-black ${s.flag ? "bg-amber-300 text-[#11150D]" : "bg-rose-400 text-white"}`}>!</span>}
        <span className="absolute left-0.5 top-0.5 rounded bg-black/55 px-1 text-[9px] font-bold text-white/85">{s.n}</span>
      </div>
      {s.frames && <FramesStrip frames={s.frames} small />}
      {s.versions?.length > 1 && <p className="mt-0.5 text-[9.5px] font-bold text-sky-200" data-testid="town-shot-versions">{s.versions.length} versions</p>}
      {s.text && <p className={`mt-1 leading-snug text-white/80 ${big ? "line-clamp-4 text-[11.5px]" : "line-clamp-2 text-[10px]"}`} data-testid="town-shot-line">{s.text}</p>}
      {big && s.flag && !reshooting && <p className="mt-0.5 line-clamp-2 text-[11px] font-semibold leading-snug text-amber-200">{s.flag.why}</p>}
    </div>
  );
}

/** a shot's start / middle / end frames side by side: the movement at a glance (owner 2026-11-29) */
function FramesStrip({ frames, small = false }) {
  const cells = [["start", "Start"], ["mid", "Middle"], ["end", "End"]];
  return (
    <div className={`mt-1 grid grid-cols-3 ${small ? "gap-px" : "gap-1.5"}`} data-testid="town-frames">
      {cells.map(([k, label]) => (
        <div key={k} className="min-w-0">
          {frames[k] ? <img src={frames[k]} alt={`${label} frame`} loading="lazy" className={`aspect-[9/16] w-full rounded-[3px] object-cover ${small ? "" : "rounded-md"}`} /> : <div className="aspect-[9/16] w-full rounded-[3px] bg-white/[0.05]" />}
          {!small && <p className="mt-0.5 text-center text-[10.5px] font-semibold text-white/60">{label}</p>}
        </div>
      ))}
    </div>
  );
}

/** shots being re-shot: the engine says so (busy, a queued note, the AI fix), or the chat just sent one and its new still isn't in yet */
export function reshootingOf(review, shots, sent = {}) {
  const out = new Set([...shots.filter((s) => s.busy).map((s) => s.n), ...(review?.busy?.shots ?? []), ...(review?.aiFix?.state === "running" ? review.aiFix.shots.filter((n) => !review.aiFix.fixed.includes(n) && !review.aiFix.failed.includes(n)) : [])]);
  for (const x of review?.notes ?? []) if (["queued", "starting"].includes(x.state)) out.add(x.n);
  for (const [k, v] of Object.entries(sent)) {
    const n = Number(k), s = shots.find((y) => y.n === n);
    // done when a newer still is in, or the engine says it couldn't (skipped: the old still stays)
    const skipped = (review?.notes ?? []).some((x) => x.n === n && x.state === "skipped");
    if (s && s.v <= v && !skipped) out.add(n);
  }
  return out;
}

/** the top of the review: one help line (+ the owner's tutorial), "6 shots need a look", "Fixes left: 12 of 15" */
function ReviewHeader({ review }) {
  const flagged = flaggedWords(review.flagged);
  const fixes = fixesWords(review.fixes, review.fixCredit);
  return (
    <div className="mt-2.5 rounded-xl border border-amber-300/30 bg-amber-300/[0.06] px-2.5 py-2" data-testid="town-review-help">
      <p className="text-[13px] font-bold text-amber-100">{REVIEW_HELP}{REVIEW_TUTORIAL && <> <a href={REVIEW_TUTORIAL} target="_blank" rel="noreferrer" className="font-semibold text-lime-200 underline">Watch how</a></>}</p>
      {(flagged || fixes) && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-[12px] font-semibold">
          {flagged && <span className="text-amber-200" data-testid="town-flagged">{flagged}</span>}
          {fixes && <span className="text-white/75" data-testid="town-fixes-left">{fixes}</span>}
        </div>
      )}
    </div>
  );
}

/** the review itself, under the grid: the opened shot, the prompt bar, quick fixes, the whole scene, the two buttons */
function DirectorReview({ review, shots, picked, setPicked, onReview, reshooting, onSent, onContinued }) {
  const shot = shots.find((s) => s.n === picked) ?? null;
  const [pickedV, setPickedV] = useState({});   // the version picked here, until the feed says so
  const [pickBusy, setPickBusy] = useState(false);
  const [pickNote, setPickNote] = useState(null);
  const pickVersion = async (n, v) => {
    setPickBusy(true); setPickNote(null);
    try { await onReview("reviewPick", { shot: n, v }); setPickedV((p) => ({ ...p, [n]: v })); setPickNote("Picked. It goes in the video when you press Make my video (picking is free and isn't a fix)."); }
    catch (e) { setPickNote(e?.message || "That didn't work. Try again in a moment."); }
    finally { setPickBusy(false); }
  };
  const [note, setNote] = useState("");
  const [mode, setMode] = useState("fix"); // "fix" | "scene"
  const [scene, setScene] = useState("");
  const [proposal, setProposal] = useState(null); // reviewScene's answer: { shows, sceneId, cant, offer }
  const [busy, setBusy] = useState(null);
  const [answer, setAnswer] = useState(null); // { text, cant, offer, error }
  // past the free fixes a fix costs review.fixCredit (1 credit); only without a price is it the end of fixes
  const outOfFixes = Boolean(review.fixes && review.fixes.used >= review.fixes.max && !review.fixCredit);
  const paidFix = Boolean(review.fixes && review.fixes.used >= review.fixes.max && review.fixCredit > 0);
  const ai = review.aiFix;
  const aiRunning = ai?.state === "running";

  // opening a shot pre-fills the bar with the engine's suggested fix (the customer sends, edits or replaces it)
  const prefill = useRef(null); // an offer to put in the bar once the shot opens ("Use that")
  const useOffer = (n, offer) => { setMode("fix"); if (picked === n) setNote(offer); else { prefill.current = offer; setPicked(n); } };
  useEffect(() => { setNote(prefill.current ?? shot?.flag?.suggest ?? ""); prefill.current = null; setMode("fix"); setProposal(null); setScene(""); }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps

  const call = async (kind, action, body, after) => {
    setBusy(kind); setAnswer(null);
    try {
      const r = await onReview(action, body);
      if (after) after(r);
      return r;
    } catch (e) { setAnswer({ error: e?.message || "That didn't go through. Try again." }); return null; }
    finally { setBusy(null); }
  };
  // a change (a note, a quick fix, or a described scene): the engine says what it does, what it can't, and its closest offer
  const change = (kind, body) => call(kind, "reviewChange", body, (r) => {
    setAnswer({ text: r?.reply || (body.shot ? `Shot ${body.shot}: on it. It's shot again before the final video.` : "On it. The shots you described are shot again before the final video."), cant: r?.cant ?? null, offer: r?.offer ?? null });
    if (r?.ok !== false) {
      // those shots show "being re-shot" until their new stills are in (the shots the engine applied it to, else the one sent)
      const ns = Array.isArray(r?.applied) && r.applied.length ? r.applied.map((a) => Number(a.n)).filter(Number.isInteger) : body.shot ? [body.shot] : [];
      onSent(ns);
      setNote(""); setPicked(null); setProposal(null); setScene("");
    }
  });
  const sendNote = () => { if (note.trim()) change("note", { ...(picked ? { shot: picked } : {}), note: note.trim() }); };
  const describe = () => call("scene", "reviewScene", { shot: picked, scene: scene.trim() }, (r) => {
    if (r?.ok === false || !r?.sceneId) setAnswer({ text: r?.reply || "I can't make that scene.", cant: r?.cant ?? null, offer: r?.offer ?? null });
    else setProposal({ shows: r.shows, sceneId: r.sceneId, cant: r.cant ?? null, offer: r.offer ?? null });
  });
  // the shot's own quick fixes first (the engine's list for that shot), then the review's, then ours
  const quick = shot?.quick?.length ? shot.quick : review.quick.length ? review.quick : QUICK_DEFAULT;
  const working = busyWords(review.busy);
  // a re-shoot checked against the customer's words that still doesn't show it: the why, the shot stays flagged
  const missed = review.notes.filter((x) => x.check && !x.check.ok && x.check.why);
  // a fix that couldn't be done at all (not counted): the why + the closest offer
  const couldnt = review.notes.filter((x) => x.why && !(x.check && !x.check.ok));
  // more than one round: while re-shoots run, Make my video waits; when the new stills are in, fix again or make it
  const waiting = reshooting.size > 0 || aiRunning || Boolean(review.busy);

  return (
    <div className="mt-2.5 space-y-2.5" data-testid="town-review">
      {shot && (
        <div className="flex gap-3 rounded-xl border border-white/12 bg-black/30 p-2.5" data-testid="town-shot-open">
          {(shot.stillUrl || shot.thumbUrl) ? <img src={shot.stillUrl || shot.thumbUrl} alt={`Shot ${shot.n}`} className="h-56 w-auto shrink-0 rounded-lg object-cover sm:h-72" /> : <div className="grid h-56 w-32 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-white/40">{shot.n}</div>}
          <div className="min-w-0 flex-1 text-[13px]">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 font-black text-white">Shot {shot.n}</p>
              <button type="button" onClick={() => setPicked(null)} className="shrink-0 text-[12px] font-semibold text-white/60 hover:text-white">Close</button>
            </div>
            {shot.flag && <p className="mt-1 font-semibold text-amber-200">{shot.flag.why}</p>}
            {reshooting.has(shot.n) && <p className="mt-1 flex items-center gap-1.5 font-semibold text-sky-200"><Loader2 className="h-3.5 w-3.5 animate-spin" />Being re-shot</p>}
            {shot.change && <p className="mt-2 text-white/65">{shot.change}</p>}
            {shot.frames && <div className="mt-2 max-w-[260px]"><FramesStrip frames={shot.frames} /></div>}
            {shot.versions?.length > 0 && (
              <div className="mt-2.5" data-testid="town-versions">
                <p className="text-[11.5px] font-bold uppercase tracking-wide text-white/55">Versions · pick the one to use</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {shot.versions.map((x) => {
                    const on = (pickedV[shot.n] ?? shot.chosen ?? shot.versions.at(-1)?.v) === x.v;
                    return (
                      <button key={x.v} type="button" onClick={() => pickVersion(shot.n, x.v)} disabled={on || pickBusy} title={x.note ? `${x.label}: ${x.note}` : x.label}
                        className={`w-[74px] rounded-lg border p-1 text-left transition ${on ? "border-lime-300 bg-lime-300/10" : "border-white/12 hover:border-white/35"}`} data-testid="town-version" data-chosen={on ? "1" : undefined}>
                        {x.thumbUrl ? <img src={x.thumbUrl} alt="" className="aspect-[9/16] w-full rounded-md object-cover" /> : <div className="aspect-[9/16] w-full rounded-md bg-white/[0.05]" />}
                        <span className="mt-0.5 block truncate text-[11px] font-bold text-white">{x.label}</span>
                        <span className={`block truncate text-[10px] font-semibold ${on ? "text-lime-200" : x.ok ? "text-white/55" : "text-amber-200"}`}>{on ? "In the video" : x.ok ? "Tap to use" : "Not what you asked"}</span>
                      </button>
                    );
                  })}
                </div>
                {pickNote && <p className="mt-1 text-[11.5px] text-white/65">{pickNote}</p>}
              </div>
            )}
            <div className="mt-3 flex gap-1.5 text-[12px] font-bold">
              <button type="button" onClick={() => setMode("fix")} className={`rounded-full px-2.5 py-1 ${mode === "fix" ? "bg-white text-[#11150D]" : "bg-white/[0.07] text-white/80"}`}>Fix this shot</button>
              <button type="button" onClick={() => setMode("scene")} className={`rounded-full px-2.5 py-1 ${mode === "scene" ? "bg-white text-[#11150D]" : "bg-white/[0.07] text-white/80"}`} data-testid="town-scene-mode">Describe the whole scene</button>
            </div>
          </div>
        </div>
      )}

      {/* the opened shot's full spoken line, right above the prompt bar */}
      {shot?.text && <p className="rounded-lg bg-white/[0.04] px-2.5 py-2 text-[13.5px] leading-snug text-white" data-testid="town-open-line"><span className="mr-1 text-[11px] font-bold uppercase tracking-wide text-white/50">Shot {shot.n} says</span>"{shot.text}"</p>}

      {shot && mode === "scene" ? (
        <div className="rounded-xl bg-black/30 p-2.5" data-testid="town-scene">
          {proposal ? (
            <>
              <p className="text-[13px] text-white/90"><b>Shot {shot.n} will show:</b> {proposal.shows}</p>
              {proposal.cant && <p className="mt-1 text-[12.5px] text-amber-200">{proposal.cant}{proposal.offer ? ` Closest I can do: ${proposal.offer}` : ""}</p>}
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={Boolean(busy) || outOfFixes} onClick={() => change("make", { shot: shot.n, sceneId: proposal.sceneId })} className="inline-flex items-center gap-1.5 rounded-lg bg-lime-300 px-3 py-1.5 text-[13px] font-black text-[#11150D] disabled:opacity-50" data-testid="town-scene-yes">{busy === "make" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Yes, make it</button>
                <button type="button" disabled={Boolean(busy)} onClick={() => setProposal(null)} className="rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-bold text-white">Edit</button>
              </div>
            </>
          ) : (
            <div className="flex items-end gap-2">
              <textarea value={scene} onChange={(e) => setScene(e.target.value)} maxLength={REVIEW_NOTE_MAX} rows={2} placeholder="Describe the whole shot from scratch: who is where, doing what, and from where we see it."
                className="min-w-0 flex-1 resize-none rounded-lg bg-black/30 px-2.5 py-1.5 text-[13px] text-white placeholder:text-white/40 focus:outline-none" data-testid="town-scene-text" />
              <button type="button" disabled={!scene.trim() || Boolean(busy)} onClick={describe} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-[13px] font-bold text-white disabled:opacity-40" data-testid="town-scene-send">{busy === "scene" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}Show me</button>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="flex items-center gap-2">
            {picked && <span className="shrink-0 rounded-md bg-amber-300/15 px-1.5 py-0.5 text-[12px] font-bold text-amber-100">Shot {picked}</span>}
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={REVIEW_NOTE_MAX} disabled={outOfFixes}
              placeholder={outOfFixes ? "No fixes left for this video." : paidFix ? `Each fix now costs ${review.fixCredit} ${review.fixCredit === 1 ? "credit" : "credits"}. ${picked ? REVIEW_HINT : "Tap a shot to change it."}` : picked ? REVIEW_HINT : "Tap a shot, or tell me what to change, e.g. redo the darker ones"}
              onKeyDown={(e) => { if (e.key === "Enter") sendNote(); }}
              className="min-w-0 flex-1 rounded-lg bg-black/30 px-2.5 py-2 text-[13px] text-white placeholder:text-white/45 focus:outline-none disabled:opacity-50" data-testid="town-review-note" />
            <button type="button" onClick={sendNote} disabled={!note.trim() || Boolean(busy) || outOfFixes} aria-label="Send the change" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 text-white disabled:opacity-40" data-testid="town-review-send">
              {busy === "note" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </div>
          {picked && !outOfFixes && (
            <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="town-quick">
              {quick.map((q) => <button key={q.id} type="button" disabled={Boolean(busy)} onClick={() => change(`q:${q.id}`, { shot: picked, quick: q.id })} className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[12px] font-semibold text-white/90 hover:border-amber-200/50 disabled:opacity-50">{busy === `q:${q.id}` ? "…" : paidFix ? `${q.label} · ${review.fixCredit} cr` : q.label}</button>)}
            </div>
          )}
        </div>
      )}

      {answer && (
        <div className="rounded-lg bg-white/[0.05] px-2.5 py-2 text-[12.5px]" role="status" data-testid="town-review-answer">
          {answer.error ? <p className="text-rose-200">{answer.error}</p> : <p className="text-white/90">{answer.text}</p>}
          {answer.cant && <p className="mt-1 text-amber-200">{answer.cant}</p>}
          {answer.offer && (
            <p className="mt-1 text-white/80">Closest I can do: <b>{answer.offer}</b>{" "}
              <button type="button" onClick={() => { setMode("fix"); setNote(answer.offer); setAnswer(null); }} className="font-bold text-lime-200 underline" data-testid="town-use-offer">Use that</button>
            </p>
          )}
        </div>
      )}

      {working && <p className="flex items-center gap-2 text-[12.5px] font-semibold text-amber-100" data-testid="town-review-busy"><Loader2 className="h-3.5 w-3.5 animate-spin" />{working}</p>}
      {missed.length > 0 && (
        <ul className="space-y-0.5 text-[12px] text-amber-200" data-testid="town-review-missed">
          {missed.map((x) => <li key={`${x.n}-${x.note}`}><button type="button" onClick={() => setPicked(x.n)} className="text-left hover:underline"><b>Shot {x.n}</b> still isn't what you asked: {x.check.why}</button></li>)}
        </ul>
      )}
      {couldnt.length > 0 && (
        <ul className="space-y-0.5 text-[12px] text-amber-200" data-testid="town-review-couldnt">
          {couldnt.map((x) => (
            <li key={`c-${x.n}-${x.note}`}><b>Shot {x.n}:</b> {x.why}{x.offer && <> Closest I can do: <b>{x.offer}</b>{" "}
              <button type="button" onClick={() => useOffer(x.n, x.offer)} className="font-bold text-lime-200 underline">Use that</button></>} (not counted as a fix)</li>
          ))}
        </ul>
      )}

      {ai && ai.state !== "ready" && (
        <div className="rounded-lg bg-white/[0.05] px-2.5 py-2 text-[12.5px]" data-testid="town-aifix">
          <p className="font-bold text-white">{aiRunning ? "AI is fixing the flagged shots" : "AI fixes done"}</p>
          <ul className="mt-1 space-y-0.5 text-white/80">
            {ai.shots.map((n) => <li key={n}>Shot {n}: {ai.fixed.includes(n) ? "fixed" : ai.failed.includes(n) ? "couldn't be improved, kept as it was" : ai.fixing.includes(n) ? <span className="text-amber-200">fixing…</span> : "waiting"}</li>)}
          </ul>
          {ai.refunded > 0 && <p className="mt-1 font-semibold text-lime-200" data-testid="town-aifix-refund">{ai.refunded} credits came back for {plural(ai.failed.length || 1, "shot", "shots")} it couldn't improve.</p>}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={() => call("continue", "reviewContinue", {}, () => { setAnswer({ text: "Making your video now." }); onContinued?.(); })} disabled={Boolean(busy) || waiting}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-lime-300 px-4 py-3 text-[15px] font-black text-[#11150D] shadow-[0_0_26px_rgba(190,242,100,.3)] hover:bg-lime-200 disabled:opacity-60" data-testid="town-review-continue">
          {busy === "continue" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}Make my video
        </button>
        {ai?.state === "ready" && ai.shots.length > 0 && (
          <button type="button" onClick={() => call("ai", "reviewAiFix", {}, () => { onSent(ai.shots); setAnswer({ text: `Fixing ${plural(ai.shots.length, "shot", "shots")}. You can watch each one below.` }); })} disabled={Boolean(busy) || waiting}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-lime-300/40 px-4 py-3 text-[13.5px] font-bold text-lime-100 hover:bg-lime-300/10 disabled:opacity-60" data-testid="town-aifix-button">
            {busy === "ai" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}Let AI fix the flagged shots · {ai.credits} credits{ai.full > ai.credits ? <span className="ml-1 font-semibold text-lime-200/70" data-testid="town-aifix-capped">(capped, was {ai.full})</span> : null}
          </button>
        )}
      </div>
      {waiting && <p className="text-center text-[11.5px] text-white/55" data-testid="town-review-waiting">Make my video opens again when the new shots are in. Then you can fix more, or make it.</p>}
    </div>
  );
}

/** after "Make my video": the engine's own status line (its busy text, else its step words once past the review), or null */
export function makingLine(busy, feed) {
  const b = busyWords(busy);
  if (b) return b;
  const engineStep = feed && feed.stage && feed.stage !== "review" && !feed.review?.open ? String(feed.words || "").trim() : "";
  return engineStep ? `${engineStep}${feed.detail ? ` · ${feed.detail}` : ""}` : null;
}

// "Make my video" was pressed for this run (kept 3 h: the engine may keep the review "open" while its GPU stays warm)
const continuedKey = (runId) => `zyvo:town-continued:${runId}`;
const readContinued = (runId) => { try { const t = Number(localStorage.getItem(continuedKey(runId))); return runId && t && Date.now() - t < 3 * 3600e3 ? t : null; } catch { return null; } };

export default function TownLiveFeed({ feed, line, pct, minutes = null, now = Date.now(), onReview, runId = null }) {
  const [picked, setPicked] = useState(null);
  // (owner 2026-11-29) the moment "Make my video" is pressed the whole card is the final render, never "Waiting for you"
  const [continued, setContinuedState] = useState(() => readContinued(runId));
  const setContinued = (t) => { setContinuedState(t); try { if (runId) localStorage.setItem(continuedKey(runId), String(t)); } catch { /* no storage */ } };
  const reviewing = Boolean(feed?.review?.open && onReview) && !continued;
  // the shots the chat just sent a fix for, with the still version at that moment (re-shooting until a newer one is in)
  const [sent, setSent] = useState({});
  useEffect(() => { if (!reviewing) { setPicked(null); setSent({}); } }, [reviewing]);
  const reshooting = reviewing ? reshootingOf(feed.review, feed.shots, sent) : new Set();
  const onSent = (ns) => setSent((prev) => { const next = { ...prev }; for (const n of ns) next[n] = feed.shots.find((s) => s.n === n)?.v ?? 0; return next; });
  // AFTER "MAKE MY VIDEO" (2026-11-29): the engine's own line (review.busy.text, e.g. "Starting the video machine (try 2
  // of 3)"); when nothing moves for 30 s (no new line, no new busy.at, no progress) it's said, with Make my video again
  const [tick, setTick] = useState(0);
  const moved = useRef({ sig: "", at: 0 });
  const busy = feed?.review?.busy ?? null;
  const sig = `${busy?.text ?? ""}|${busy?.at ?? ""}|${pct ?? ""}|${line?.words ?? ""}|${line?.detail ?? ""}|${feed?.stage ?? ""}`;
  if (sig !== moved.current.sig) moved.current = { sig, at: Date.now() };
  useEffect(() => { if (!continued) return undefined; const t = setInterval(() => setTick((x) => x + 1), 5000); return () => clearInterval(t); }, [continued]);
  // (owner 2026-11-29: "show the engine's status line as soon as it arrives, the 30-second note only when there is no
  // status at all") the engine's line (busy.text, else its own step words once the review is closed); none = stalled after 30 s
  const status = makingLine(busy, feed);
  const stalled = Boolean(continued) && !status && Date.now() - Math.max(moved.current.at, continued) > STALL_MS;
  const [retrying, setRetrying] = useState(false);
  const again = async () => { setRetrying(true); try { await onReview?.("reviewContinue", {}); setContinued(Date.now()); } catch { /* the line below stays */ } finally { setRetrying(false); } };
  void tick;
  return (
    <div className="mt-3" data-testid="town-live">
      <div className="flex items-center gap-2 text-[13.5px]">
        {reviewing ? <Sparkles className="h-4 w-4 shrink-0 text-amber-200" /> : <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-200" />}
        <span className="min-w-0 flex-1 truncate font-semibold text-amber-100" data-testid="town-step">{reviewing ? "Waiting for you" : continued ? "Final video" : line.words}</span>
        {!reviewing && (continued ? pct > 0 && <span className="shrink-0 font-bold text-white" data-testid="town-count">{Math.round(pct)}%</span> : line.detail && <span className="shrink-0 font-bold text-white" data-testid="town-count">{line.detail}</span>)}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-lime-300 transition-all" style={{ width: `${Math.max(4, pct ?? 0)}%` }} /></div>
      {feed && (
        <>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {KEY_STEPS.map((k) => {
              const at = reviewing ? "review" : continued ? "rendering" : feed.stage;
              const on = at === k.id || (k.id === "previews" && at === "checking");
              return <span key={k.id} className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${on ? "bg-lime-300 text-[#11150D]" : reached(at, k.id) ? "bg-lime-300/15 text-lime-200" : "bg-white/[0.05] text-white/45"}`}>{k.label}</span>;
            })}
          </div>
          {reviewing && <ReviewHeader review={feed.review} />}
          {feed.shots.length > 0 && (
            <div className={`mt-2.5 grid gap-2 ${reviewing ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-4 sm:grid-cols-6"}`} data-testid="town-grid">
              {feed.shots.map((s) => <Tile key={s.n} s={s} now={now} big={reviewing} reshooting={reshooting.has(s.n)} picked={reviewing && picked === s.n} onPick={reviewing ? (n) => setPicked((p) => (p === n ? null : n)) : null} />)}
            </div>
          )}
          {!reviewing && feed.shots.some((s) => s.change && !s.flag) && (
            <ul className="mt-2 space-y-0.5 text-[12px] text-white/70" data-testid="town-changes">
              {feed.shots.filter((s) => s.change && !s.flag).map((s) => <li key={s.n}><b className="text-white/85">Shot {s.n}:</b> {s.change}</li>)}
            </ul>
          )}
          {reviewing && <DirectorReview review={feed.review} shots={feed.shots} picked={picked} setPicked={setPicked} onReview={onReview} reshooting={reshooting} onSent={onSent} onContinued={() => setContinued(Date.now())} />}
          {continued && (
            <div className="mt-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[12.5px]" data-testid="town-making">
              <p className="font-bold text-white">Making your video now.</p>
              {status && <p className="mt-0.5 flex items-center gap-1.5 text-amber-100" data-testid="town-making-line"><Loader2 className="h-3 w-3 shrink-0 animate-spin" />{status}</p>}
              {stalled && (
                <div className="mt-1.5 text-white/80" data-testid="town-stalled">
                  <p>Nothing has moved for 30 seconds.</p>
                  {onReview && <button type="button" onClick={again} disabled={retrying} className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-lime-300/40 px-3 py-1 text-[12.5px] font-bold text-lime-100 hover:bg-lime-300/10 disabled:opacity-60" data-testid="town-continue-again">{retrying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clapperboard className="h-3.5 w-3.5" />}Make my video again</button>}
                </div>
              )}
            </div>
          )}
        </>
      )}
      {!reviewing && <p className="mt-2 text-[11.5px] text-white/55" data-testid="town-eta">{minutes ? `${TOWN_ETA} ` : ""}You can leave this page. The video keeps going and shows up in your Library.</p>}
    </div>
  );
}

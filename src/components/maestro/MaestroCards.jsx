import { useEffect, useRef, useState } from "react";
import { pollWhileVisible } from "../../lib/visiblePoll";
import { Link, useNavigate } from "react-router-dom";
import { Clapperboard, Coins, Download, ExternalLink, Image as ImageIcon, Loader2, Maximize2, RotateCcw, Sparkles, X } from "lucide-react";
import { createPortal } from "react-dom";

/** the finished video, large (owner 2026-11-29): over the page, Esc or the button closes it */
export function BigVideo({ src, title, onClose }) {
  useEffect(() => { const k = (e) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-black/90 p-3" role="dialog" aria-label={title || "Your video"} data-testid="video-large">
      <button type="button" onClick={onClose} className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-[13px] font-bold text-white hover:bg-white/20"><X className="h-4 w-4" />Close</button>
      <video src={src} controls autoPlay playsInline className="max-h-[92dvh] max-w-full rounded-2xl" />
    </div>,
    document.body,
  );
}
import { directorPath, styleById } from "../../data/styles";
import { getDraft, spellCheck, spellFix } from "../../lib/director";
import { handoffToZyvo } from "../../lib/directorHandoff";
import { saveMediaToDevice } from "../../lib/downloadMedia";
import { useProfileCredits } from "../../hooks/useProfileCredits";
import { MAESTRO_MOCK } from "../../lib/maestro";
import { worldsCall } from "../viral-tools/blocky-worlds/api/blockyWorldsApi";
import { cutawayServer } from "../viral-tools/cutaway-explainer/api/cutawayApi";
import { useQuickGenerate, useQuickPrice } from "../create/useQuickGenerate";
import { refreshRecent } from "../create/useRecent";
import { trackCreate } from "../create/useCatalog";
import { prepareTown, startTown, townLines } from "../../lib/townHandover";
import { TOWN_ETA, queueWords, mergeLive, noteReview, readReviews, stepLine, titleFilename, townMinutes, warningsOf, writeReviews } from "../../lib/townLive";
import { creditsFor, townPrice } from "../../../supabase/functions/_shared/director/styles.js";
import { narrationOf } from "../../../supabase/functions/_shared/director/storyboard.js";
import { lengthProblem, plainProblem } from "../../lib/townProblems";
import { LOCAL_TEST } from "../../lib/localTest";
import { browserId, freeAvailable, freeFunnel, refreshFreeVideo, useFreeVideo } from "../../lib/freeVideo";
import usePlanCode from "../../hooks/usePlanCode";

/** the free video's stop at second 10 (owner 2026-11-29): the next line on the lock, one plans button, close */
function FreePaywall({ run, onClose, onResumeTest = null }) {
  const navigate = useNavigate();
  const [locked, setLocked] = useState(false);
  const next = run.previewInfo?.nextLine ? String(run.previewInfo.nextLine) : null;
  // (owner 2026-11-29) the engine's own line about the preview ("made with our quick v2 engine ..."), shown as written
  const engineNote = run.previewInfo?.engineNote ? String(run.previewInfo.engineNote).slice(0, 200) : null;
  useEffect(() => { freeFunnel("stop_seen"); }, []);
  return (
    <div className="mt-3" data-testid="free-paywall">
      <div className="relative inline-block max-w-full">
        <video src={run.url} controls playsInline onEnded={() => setLocked(true)} className="block h-auto max-h-[min(calc(100dvh-440px),520px)] min-h-[200px] w-auto max-w-full rounded-2xl" />
        {locked && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-black/80 p-4 text-center" data-testid="free-lock">
            <p className="text-[12px] font-bold uppercase tracking-wide text-lime-200">That was your free 10 seconds</p>
            {next && <p className="max-w-[280px] text-[14px] font-semibold text-white">Next: “{next}”</p>}
            {engineNote && <p className="max-w-[280px] text-[12px] text-white/75" data-testid="free-engine-note-lock">{engineNote}</p>}
            <button type="button" onClick={() => { freeFunnel("plan_clicked"); navigate("/pricing?from=free-video"); }} className="rounded-xl bg-lime-300 px-4 py-2 text-[14px] font-black text-[#11150D]" data-testid="free-plans">Pick a plan to finish it, free</button>
            <button type="button" onClick={() => { setLocked(false); onClose?.(); }} className="text-[12.5px] font-semibold text-white/70 hover:text-white" data-testid="free-close">Close</button>
          </div>
        )}
      </div>
      {engineNote && <p className="mt-1.5 text-[12px] font-semibold text-white/80" data-testid="free-engine-note">{engineNote}</p>}
      <p className="mt-1.5 text-[12px] text-white/65">The rest of this video is made for free as soon as you're on a plan, from the same script.</p>
      {onResumeTest && <button type="button" onClick={onResumeTest} className="mt-1.5 rounded-lg border border-lime-300/40 px-3 py-1 text-[12.5px] font-bold text-lime-100" data-testid="free-resume-test">Owner test: finish it as after a purchase</button>}
    </div>
  );
}

// the page is on this laptop (a dev server): an order from here is LOCAL TEST (the engine on the laptop) or LIVE (real
// credits); production pages never show the marker
const ON_LAPTOP = typeof window !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
import { mcpTemplatePath } from "../../data/studioKit";
import TownLiveFeed from "./TownLiveFeed";
import { LIVE } from "../../../supabase/functions/_shared/liveFeatures.js";

const fmt = (s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
const runKey = (draftId) => `zyvo:maestro-run:${draftId}`;
// the engine's pace, asked once per page load (blocky-worlds-api access: owner only; anyone else gets null = our copy)
let accessAsk = null;
const engineAccess = () => (accessAsk ??= worldsCall("access").catch(() => { accessAsk = null; return null; }));
/** today's count, when the engine publishes it ({ used, max } or { count, limit }) -> "Videos today: 4 of 20" */
// (the engine, 2026-11-29: access.today = { used, max }; used = finished videos in the last 24 h; max null = no limit)
export const todayLine = (a) => {
  const d = a?.today ?? a?.daily ?? a?.videosToday ?? null; if (!d) return null;
  const used = Number(d.used ?? d.count), rawMax = d.max ?? d.limit, max = rawMax == null ? null : Number(rawMax);
  if (!Number.isFinite(used)) return null;
  return max == null ? `Videos today: ${used}` : Number.isFinite(max) && max > 0 ? `Videos today: ${used} of ${max}` : null;
};
const readRun = (draftId) => { try { return JSON.parse(localStorage.getItem(runKey(draftId)) ?? "null"); } catch { return null; } };
const writeRun = (draftId, run) => { try { localStorage.setItem(runKey(draftId), JSON.stringify(run)); window.dispatchEvent(new CustomEvent("zyvo:maestro-run", { detail: { draftId } })); } catch { /* full */ } };
/** a video of this plan is being made or is made (not a failure, not only a check refusal) */
const madeRun = (r) => Boolean(r?.runId) && r.status !== "failed";

/** the plan's spelling check: asked once per version of its lines (kept in this browser), "Leave as is" remembered */
const SPELL_KEY = "zyvo:plan-spelling";
const linesKey = (draftId, scenes) => { let h = 2166136261; for (const ch of `${draftId}|${scenes.map((x) => x?.narration ?? "").join("\n")}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
const spellMemo = () => { try { return JSON.parse(localStorage.getItem(SPELL_KEY) || "{}"); } catch { return {}; } };
const spellRemember = (k, v) => { try { const m = spellMemo(); m[k] = v; const keys = Object.keys(m); for (const x of keys.slice(0, Math.max(0, keys.length - 60))) delete m[x]; localStorage.setItem(SPELL_KEY, JSON.stringify(m)); } catch { /* no storage */ } };
function useSpelling(draftId, scenes, on) {
  const key = linesKey(draftId, scenes ?? []);
  const [state, setState] = useState({ key: null, fixes: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!on || !draftId) return undefined;
    const memo = spellMemo()[key];
    if (memo) { setState({ key, fixes: memo === "kept" ? [] : memo }); return undefined; }
    let live = true;
    spellCheck(draftId).then((r) => { if (!live || r?.checked === false) return; const fixes = Array.isArray(r?.fixes) ? r.fixes : []; spellRemember(key, fixes.length ? fixes : "kept"); setState({ key, fixes }); }).catch(() => {});
    return () => { live = false; };
  }, [draftId, key, on]);
  const fixes = on && state.key === key ? state.fixes : [];
  return {
    fixes, busy, error,
    dismiss: () => { spellRemember(key, "kept"); setState({ key, fixes: [] }); },
    fix: async () => {
      setBusy(true); setError(null);
      try { const r = await spellFix(draftId, fixes); spellRemember(key, "kept"); return r; }
      catch (e) { setError(e?.message || "That didn't work. Try again in a moment."); return null; }
      finally { setBusy(false); }
    },
  };
}

/** the plan, right in the chat: title, hook, every scene; quick changes go back to Maestro */
export function PlanCard({ card, onAsk }) {
  const style = styleById(card.styleId);
  const [generate, setGenerate] = useState(false);
  const how = style?.engine?.direct ?? "page";
  const genCard = { type: "generate", draftId: card.draftId, styleId: card.styleId, title: card.title, seconds: card.seconds, how, credits: how === "town" ? townPrice(card.seconds) : creditsFor(style, card.seconds), exact: how === "town", autoStart: true };
  // (owner 2026-12-18) the price AND the balance on the plan card itself; too few credits -> "Get credits" (pricing),
  // the plan stays on screen. The balance counts only once it was really read (never a "0" flash while loading).
  // ?mock=1 on localhost: ?balance=N sets the balance the card shows (screenshots; dev only)
  const bal = useProfileCredits({ withKnown: true });
  const balance = MAESTRO_MOCK ? Number(new URLSearchParams(window.location.search).get("balance") ?? 500) : bal.known ? bal.credits : null;
  const fvPlan = useFreeVideo();
  const freePlan = how === "town" && !MAESTRO_MOCK && freeAvailable(fvPlan, card.styleId);
  const shortPlan = !freePlan && balance != null && Number(balance) < Number(genCard.credits);
  const version = style?.variants?.find((v) => v.id === card.variant);
  // (owner 2026-11-29) the script chips and Edit scenes belong to the script stage: gone once a video is being made
  const [made, setMade] = useState(() => madeRun(readRun(card.draftId)));
  useEffect(() => {
    const on = (e) => { if (e.detail?.draftId === card.draftId) setMade(madeRun(readRun(card.draftId))); };
    window.addEventListener("zyvo:maestro-run", on);
    return () => window.removeEventListener("zyvo:maestro-run", on);
  }, [card.draftId]);
  // (owner 2026-11-29) a spelling check before Generate: likely typos in the lines, fixed only on "Fix them" (only those words)
  const [scenes, setScenes] = useState(card.scenes);
  const spell = useSpelling(card.draftId, scenes, !made && !MAESTRO_MOCK);
  const fixSpelling = async () => {
    const r = await spell.fix();
    if (r?.draft?.scenes) { setScenes(r.draft.scenes); window.dispatchEvent(new CustomEvent("zyvo:draft-changed", { detail: { draftId: card.draftId } })); }
  };
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-lime-300/25 bg-gradient-to-br from-lime-300/[0.07] to-transparent" data-testid="maestro-plan">
      <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-3.5 py-2.5">
        {style && <img src={version?.poster ?? style.poster} alt="" className="h-9 w-9 rounded-xl object-cover" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-black text-white">{card.title}</p>
          <p className="text-[12px] text-white/70">{style?.name}{version ? ` · ${version.name}` : ""}{card.episodes ? ` · Episode ${card.episode} of ${card.episodes}` : ""} · {scenes.length} scenes · {fmt(card.seconds)} · {card.format === "16:9" ? "Wide" : "Tall"}</p>
        </div>
      </div>
      <div className="px-3.5 py-3">
        <p className="text-[11px] font-bold uppercase tracking-wide text-lime-200/80">Hook</p>
        <p className="text-[14px] text-white">{card.hook}</p>
        <ol className="mt-2.5 space-y-1.5">
          {scenes.map((s, i) => (
            <li key={i} className="flex gap-2 text-[13.5px] text-white/90">
              <span className="mt-0.5 h-5 shrink-0 rounded-md bg-lime-300/15 px-1.5 text-[11px] font-black leading-5 text-lime-200">{i + 1}</span>
              <span className="min-w-0 flex-1">{s.narration}</span>
              <span className="shrink-0 text-[11.5px] text-white/55">{s.seconds}s</span>
            </li>
          ))}
        </ol>
        {spell.fixes.length > 0 && !generate && (
          <div className="mt-3 rounded-xl border border-sky-300/30 bg-sky-300/[0.07] p-2.5 text-[13px] text-sky-50" data-testid="plan-spelling">
            <p className="font-bold">Possible typos in your script</p>
            <ul className="mt-1 space-y-0.5">
              {spell.fixes.map((x) => <li key={`${x.line}-${x.from}`}>Line {x.line + 1}: <span className="text-rose-200 line-through">{x.from}</span> → <b>{x.to}</b></li>)}
            </ul>
            <p className="mt-1 text-[12px] text-sky-100/75">Only these words change. Everything else stays as you wrote it.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={fixSpelling} disabled={spell.busy} className="inline-flex items-center gap-1.5 rounded-lg bg-sky-200 px-3 py-1.5 text-[12.5px] font-black text-[#0D1420] disabled:opacity-60" data-testid="plan-spelling-fix">{spell.busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Fix them</button>
              <button type="button" onClick={spell.dismiss} className="rounded-lg border border-white/15 px-3 py-1.5 text-[12.5px] font-bold text-white" data-testid="plan-spelling-keep">Leave as is</button>
            </div>
            {spell.error && <p className="mt-1.5 text-rose-200">{spell.error}</p>}
          </div>
        )}
        {!generate && !style?.planningOnly && !made && shortPlan && (
          <div className="mt-3 rounded-xl border border-white/12 bg-black/20 p-3" data-testid="plan-short">
            <p className="text-[13.5px] text-white/90">This video costs <b>{how === "page" ? "about " : ""}{genCard.credits} credits</b>. You have <b>{balance}</b>.</p>
            <div className="mt-2 flex gap-2">
              <Link to="/pricing" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-[14.5px] font-black text-[#11150D] hover:bg-lime-200" data-testid="plan-get-credits"><Coins className="h-4 w-4" />Get credits</Link>
              {LIVE.rewards && <Link to="/rewards" className="inline-flex items-center rounded-xl border border-white/15 px-3 py-2.5 text-[13px] font-bold text-white" data-testid="plan-free-credits">Free credits</Link>}
            </div>
            <p className="mt-1.5 text-center text-[11.5px] text-white/55">Your plan stays here. Nothing is charged until you press Generate.</p>
          </div>
        )}
        {!generate && !style?.planningOnly && !(shortPlan && !made) && (
          <>
            <button type="button" onClick={() => setGenerate(true)} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-[14.5px] font-black text-[#11150D] hover:bg-lime-200" data-testid="plan-generate">
              <Sparkles className="h-4 w-4" />{freePlan ? "Make my free video" : how === "page" ? `Open ${style?.name ?? "the template"} with this plan` : `Generate · ${genCard.credits} credits`}
            </button>
            {balance != null && !freePlan && <p className="mt-1.5 text-center text-[12px] text-white/60" data-testid="plan-balance">{how === "page" ? `About ${genCard.credits} credits` : `${genCard.credits} credits`} · you have {balance}</p>}
          </>
        )}
        {generate && !style?.planningOnly && <GenerateCard card={genCard} onAsk={onAsk} />}
        {style?.planningOnly && <Link to={directorPath(card.draftId)} className="mt-3 inline-flex rounded-xl bg-lime-300 px-4 py-2 text-[14px] font-black text-[#11150D] hover:bg-lime-200">Open episode plan</Link>}
        {!made && <div className="mt-3 flex flex-wrap gap-1.5" data-testid="plan-script-chips">
          {["Make the hook better", "Make it shorter", "Change the ending"].map((t) => <button key={t} type="button" onClick={() => onAsk(t)} className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[12.5px] font-semibold text-white/90 hover:border-lime-300/40">{t}</button>)}
          {!style?.planningOnly && <Link to={directorPath(card.draftId)} className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12.5px] font-semibold text-lime-200 hover:underline">Edit scenes<ExternalLink className="h-3 w-3" /></Link>}
        </div>}
      </div>
    </div>
  );
}

/** GENERATE NOW: the price on the button; pressing it charges the balance and starts the template (here or its page) */
/** the plans whose start is on its way right now (this page): another tap waits for the first answer */
const STARTING = new Set();
export function GenerateCard({ card, onAsk }) {
  const navigate = useNavigate();
  const balance = useProfileCredits();
  const style = styleById(card.styleId);
  const [run, setRun] = useState(() => readRun(card.draftId)); // { kind, runId, status, pct, url, error }
  const [credits, setCredits] = useState(card.credits);
  const [exact, setExact] = useState(card.exact);
  const [busy, setBusy] = useState(false);
  // In This Town: the lines saved as written + the exact price for that length (nothing charged yet)
  // (owner 2026-11-29) no cached In This Town draft: every press saves the plan's CURRENT lines (a fixed script was sent
  // as the old one three times). The length lives here so "Make it a 90 s video" changes it (and the price) in place.
  const [seconds, setSeconds] = useState(card.seconds);
  const [big, setBig] = useState(false);   // the finished video opened large
  const [liveAsk, setLiveAsk] = useState(null);   // { draftId, credits }: a localhost order waiting for "Order on the live site"
  const orderLive = async () => {
    const a = liveAsk; setLiveAsk(null); setBusy(true);
    try { const r = await startTown(worldsCall, a.draftId, { confirmLive: true }); save({ kind: "town", runId: r.id, status: "making", pct: 0, startedAt: Date.now(), draftAt: a.draftAt, seconds }); refreshRecent(); }
    catch (e) { save({ status: "failed", error: e?.message || "It didn't start.", errorCode: e?.code ?? null, draftAt: a.draftAt }); }
    finally { setBusy(false); }
  };
  const [draft, setDraft] = useState(null);
  // In This Town's live feed (docs/in-this-town-live-feed.md): the stills as they come, and the last step line
  const [feed, setFeed] = useState(null);
  const [lastStatus, setLastStatus] = useState(null);
  const cutawayLen = seconds > 45 ? 60 : 30;

  // Cutaway: the server's exact price for this topic + length
  useEffect(() => {
    if (card.how !== "cutaway" || MAESTRO_MOCK) return;
    let live = true;
    getDraft(card.draftId).then((r) => cutawayServer.quote(String(r.draft.idea || r.draft.title).slice(0, 80), cutawayLen)).then((q) => { if (live && q?.credits) { setCredits(q.credits); setExact(true); } }).catch(() => {});
    return () => { live = false; };
  }, [card.how, card.draftId, cutawayLen]);

  // In This Town: the engine's free check before payment (showCheck, owner only, nothing charged). checked:false or an
  // error = no warning; a problem shows in plain words above Generate, with its tweak as a one-tap change for Maestro
  const [check, setCheck] = useState(null);
  // owner-only service warnings (RunPod low/empty, Anthropic empty): sent by blocky-worlds-api on status and list
  const [warnings, setWarnings] = useState([]);
  useEffect(() => {
    if (card.how !== "town" || MAESTRO_MOCK) return undefined;
    let live = true;
    worldsCall("list", {}).then((v) => { if (live) setWarnings(warningsOf(v)); }).catch(() => {});
    return () => { live = false; };
  }, [card.how]);
  const [planV, setPlanV] = useState(0);
  useEffect(() => {
    if (card.how !== "town") return undefined;
    const on = (e) => { if (!e.detail?.draftId || e.detail.draftId === card.draftId) setPlanV((v) => v + 1); };
    window.addEventListener("zyvo:draft-changed", on);
    return () => window.removeEventListener("zyvo:draft-changed", on);
  }, [card.how, card.draftId]);
  useEffect(() => {
    if (card.how !== "town" || MAESTRO_MOCK) return undefined;
    let live = true;
    getDraft(card.draftId).then((r) => {
      if (!live || !r?.draft) return;
      setDraft(r.draft);
      // a refusal from before the plan last changed is old news: the card starts fresh
      const cur = readRun(card.draftId);
      if (cur?.status === "failed" && cur.draftAt !== r.draft.updated_at) { setRun(null); writeRun(card.draftId, null); }
      if (cur && cur.status !== "failed") return;
      setCheck(null);
      worldsCall("showCheck", { lines: townLines(r.draft) }).then((c) => { if (live && c?.checked !== false && c?.ok === false && c?.problems?.length) setCheck(c); }).catch(() => {});
    }).catch(() => {});
    return () => { live = false; };
  }, [card.how, card.draftId, planV]);
  useEffect(() => { if (card.how === "town") { setCredits(townPrice(seconds)); setExact(true); } }, [card.how, seconds]);
  // the script against the chosen length, in plain words with its fixes (before anything is charged)
  const [pace, setPace] = useState(null);   // the engine's own numbers (blocky-worlds-api access.pace, owner)
  const [today, setToday] = useState(null); // "Videos today: 4 of 20", once the engine publishes the count
  useEffect(() => { if (card.how === "town" && !MAESTRO_MOCK) engineAccess().then((a) => { setPace(a?.pace ?? null); setToday(todayLine(a)); }).catch(() => {}); }, [card.how, run?.status]);
  const lenProblem = card.how === "town" && draft ? lengthProblem(narrationOf(draft), seconds, style, pace) : null;
  const blocked = Boolean(lenProblem?.blocks);
  const fixNow = (fx) => { if (fx.seconds) setSeconds(fx.seconds); else if (fx.retry) go(); else if (fx.link) navigate(fx.link); else if (fx.ask && onAsk) onAsk(fx.ask); };

  const save = (next) => { setRun(next); writeRun(card.draftId, next); };
  // the director review's actions (docs/in-this-town-live-feed.md "The director review"): reviewContinue ("Make my
  // video"), reviewChange { shot?, note? | quick? | sceneId? }, reviewScene { shot, scene }, reviewAiFix (charged on press)
  const reviewCall = async (action, body = {}) => (import.meta.env.DEV && MAESTRO_MOCK
    ? (await import("../../lib/maestroMock.js")).mockTownReview(action, body)
    : worldsCall(action, { runId: run.runId, ...body }));
  // follow a started video until it's done (also after a reload)
  useEffect(() => {
    if (!run?.runId || ["done", "failed"].includes(run.status)) return undefined;
    const tick = async () => {
      try {
        const v = import.meta.env.DEV && MAESTRO_MOCK && run.kind === "town" ? (await import("../../lib/maestroMock.js")).mockTownStatus(run.startedAt)
          : MAESTRO_MOCK ? { status: Date.now() - run.startedAt > 6000 ? "done" : "render", pct: Math.min(99, Math.round((Date.now() - run.startedAt) / 60)), finalUrl: "/in-this-town/stories/milo.mp4" }
          : run.kind === "town" ? await worldsCall("status", { runId: run.runId }) : await cutawayServer.status(run.runId);
        if (run.kind === "town") {
          if (Array.isArray(v?.warnings)) setWarnings(warningsOf(v));
          setFeed((prev) => mergeLive(prev, v?.live)); setLastStatus({ status: v?.status, stage: v?.stage, progress: v?.progress });
          // the 24-hour reminder: note an open review (and forget it once it closes)
          writeReviews(noteReview(readReviews(), run.runId, v?.live?.review?.open === true, { openedAt: v?.live?.review?.openedAt, path: window.location.pathname, title: card.title }));
        }
        const done = v?.status === "done", failed = v?.status === "failed";
        save({ ...run, status: done ? "done" : failed ? "failed" : "making", pct: Number(v?.pct ?? v?.renderPct ?? 0), url: v?.finalUrl ?? v?.downloadUrl ?? null, dl: v?.downloadUrl ?? null, previewInfo: v?.preview ?? run.previewInfo ?? null, queue: v?.queue ?? null, etaSec: Number.isFinite(Number(v?.etaSec)) ? Number(v.etaSec) : run.etaSec ?? null, error: failed ? v?.reason ?? null : null, cause: failed ? v?.cause ?? null : null, failKind: failed ? v?.failKind ?? null : null });
        if (done) refreshRecent();
      } catch { /* keep trying */ }
    };
    // every 8 s while the tab is visible (lib/visiblePoll.js); done/failed ends this effect
    return pollWhileVisible(tick, 8000);
  }, [run?.runId, run?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const fv = useFreeVideo(), fvRaw = useFreeVideo({ raw: true }), planNow = usePlanCode(run?.status);
  // the owner's test of the free video (a paid account otherwise never sees it): an explicit button, never the default
  const [freeTest, setFreeTest] = useState(false);
  const canFreeTest = card.how === "town" && !MAESTRO_MOCK && fvRaw?.owner === true && freeAvailable(fvRaw, card.styleId) && !run;
  const freeHere = card.how === "town" && !MAESTRO_MOCK && ((freeAvailable(fv, card.styleId) && (!run || (run.status === "failed" && !run.runId))) || (freeTest && canFreeTest));
  const short = !freeHere && !MAESTRO_MOCK && credits != null && Number(balance) < Number(credits);
  // after a plan is bought: the rest of the free video, by itself (a new full run, credits 0; asked once)
  const resumed = useRef(false);
  useEffect(() => {
    if (!run?.preview || run.status !== "done" || !planNow.isPaid || resumed.current || run.noAutoResume) return;
    resumed.current = true;
    worldsCall("previewResume", { runId: run.runId }).then((r) => { if (r?.runId) { freeFunnel("resumed"); save({ kind: "town", runId: r.runId, status: "making", pct: 0, startedAt: Date.now(), fromPreview: true, seconds }); refreshFreeVideo(); } }).catch(() => { resumed.current = false; });
  }, [run?.preview, run?.status, planNow.isPaid]); // eslint-disable-line react-hooks/exhaustive-deps
  const started = useRef(false);
  const doneRef = useRef(null);
  useEffect(() => {
    if (!card.autoStart || started.current || run || short || balance == null) return;
    started.current = true;
    go();
  }, [card.autoStart, run, short, balance]); // eslint-disable-line react-hooks/exhaustive-deps
  // the finished video: in view with its Download button (owner 2026-11-27: no scrolling)
  // the chat scrolls so the Download row sits just above the chat bar (which floats over the page); again once the video
  // knows its size
  const fitDone = () => {
    const row = doneRef.current, sc = document.getElementById("workspace-scroll");
    if (!row || !sc) return;
    const bar = document.querySelector('[data-testid="maestro-composer"]');
    const limit = (bar ? bar.getBoundingClientRect().top : window.innerHeight) - 16;
    const over = row.getBoundingClientRect().bottom - limit;
    if (over > 0) sc.scrollBy({ top: over, behavior: "smooth" });
  };
  useEffect(() => { if (run?.status === "done") requestAnimationFrame(fitDone); }, [run?.status]);

  const go = async () => {
    // (2026-11-29: three runs of one story within a minute) ONE start per plan at a time, locked at the first tap and kept
    // across the card opening again (a double tap, the auto start, a retry); a run already on its way is followed, never doubled
    if (STARTING.has(card.draftId)) return;
    const cur = readRun(card.draftId);
    if (cur?.runId && !["failed", "done"].includes(cur.status)) { setRun(cur); return; }
    STARTING.add(card.draftId);
    setBusy(true);
    try {
      const { draft } = await getDraft(card.draftId);
      setDraft(draft);
      const draftAt = draft.updated_at ?? null;
      trackCreate("video_started", { style: card.styleId, where: "zyvo", target: "maestro" });
      if (card.how === "page") { navigate(handoffToZyvo(draft, style, card.inputs ?? null)); return; }
      if (MAESTRO_MOCK) { save({ kind: card.how, runId: "mock", status: "making", pct: 0, startedAt: Date.now() }); return; }
      if (card.how === "town") {
        // ONE press (owner 2026-11-27): the plan's lines go to In This Town word for word (no rewrite), then it starts at
        // the price on the button (townPrice = the server's row for that length)
        // THE FREE VIDEO: the whole script saved, then only its first 10 seconds made (previewStart), nothing charged
        if (freeHere) {
          const tf = await prepareTown(worldsCall, draft, seconds, { preview: true });
          if (tf.problems?.length) { save({ status: "failed", error: String(tf.problems[0]), draftAt }); return; }
          const r = await worldsCall("previewStart", { draftId: tf.draftId, browserId: browserId() });
          freeFunnel("started", { style: card.styleId });
          save({ kind: "town", runId: r.runId, status: "making", pct: 0, startedAt: Date.now(), draftAt, seconds, preview: true, etaSec: Number(r.estimateSec) || null, ...(freeTest ? { noAutoResume: true } : {}) });
          refreshFreeVideo();
          return;
        }
        const t = await prepareTown(worldsCall, draft, seconds);
        if (t.problems?.length) { save({ status: "failed", error: String(t.problems[0]), draftAt }); return; }
        // the press is the moment to ask for notifications (the review reminder after 24 hours); asked once by the browser
        try { if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {}); } catch { /* none */ }
        let r;
        try { r = await startTown(worldsCall, t.draftId); } catch (e) {
          // the live API refused a start from this laptop's page: ask, and only a clear "Order on the live site" sends it
          if (e?.localPage && !LOCAL_TEST) { setLiveAsk({ draftId: t.draftId, credits: t.credits, draftAt }); return; }
          throw e;
        }
        save({ kind: "town", runId: r.id, status: "making", pct: 0, startedAt: Date.now(), draftAt, seconds });
      } else {
        const r = await cutawayServer.start({ topic: String(draft.idea || draft.title).slice(0, 80), lengthSec: cutawayLen });
        save({ kind: "cutaway", runId: r.id, status: "making", pct: 0, startedAt: Date.now() });
      }
      refreshRecent();
    } catch (e) {
      save({ status: "failed", error: e?.message || "It didn't start.", errorCode: e?.code ?? null, draftAt: draft?.updated_at ?? null });
    } finally { STARTING.delete(card.draftId); setBusy(false); }
  };

  return (
    <div className="mt-3 rounded-2xl border border-white/12 bg-black/25 p-3.5" data-testid="maestro-generate">
      <div className="flex items-center gap-2.5">
        {style && <img src={style.poster} alt="" className="h-10 w-10 rounded-xl object-cover" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-black text-white">{card.title}</p>
          <p className="text-[12px] text-white/70">{style?.name} · {fmt(seconds)}{card.how === "page" ? " · made on its own page" : " · made right here"}</p>
        </div>
      </div>
      {warnings.length > 0 && (
        <div className="mt-2.5 rounded-xl border border-rose-300/30 bg-rose-400/[0.08] p-2.5 text-[13px] text-rose-50" data-testid="town-warnings" role="status">
          {warnings.map((w, i) => <p key={i}>{w}</p>)}
        </div>
      )}
      {!run || run.status === "failed" ? (
        <>
          {(() => {
            const fail = run?.status === "failed" ? plainProblem({ text: run.error, cause: run.cause, kind: run.failKind, code: run.errorCode }, { seconds: run.seconds ?? seconds, charged: Boolean(run.runId) }) : null;
            const len = lenProblem && !(fail && fail.kind === lenProblem.kind) ? lenProblem : null;
            // a failure about the length takes the length problem's exact fixes (words now, words needed, the length that fits)
            const failFixes = fail && lenProblem && fail.kind === lenProblem.kind ? lenProblem.fixes : fail?.fixes ?? [];
            const box = (key, cls, text, fixes, tid) => (
              <div key={key} className={`mt-2.5 rounded-xl border p-2.5 text-[13px] ${cls}`} data-testid={tid}>
                <p>{text}</p>
                {fixes.some((x) => !x.ask || onAsk) && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {fixes.filter((x) => !x.ask || onAsk).map((x) => <button key={x.label} type="button" onClick={() => fixNow(x)} className="rounded-full border border-current/30 px-3 py-1 text-[12.5px] font-bold hover:bg-white/[0.06]" data-testid="town-fix">{x.label}{x.credits ? ` · ${x.credits} credits` : ""}</button>)}
                  </div>
                )}
              </div>
            );
            return <>
              {fail && box("fail", "border-rose-300/30 bg-rose-400/[0.07] text-rose-50", fail.text, failFixes, "town-failed")}
              {len && box("len", "border-amber-300/30 bg-amber-300/[0.07] text-amber-50", len.text, len.fixes, "town-length")}
            </>;
          })()}
          {check && !run && (
            <div className="mt-2.5 rounded-xl border border-amber-300/30 bg-amber-300/[0.07] p-2.5 text-[13px] text-amber-50" data-testid="town-check">
              {check.problems.map((p, i) => <p key={i}>{p.plain}{p.tweak ? <> Try: <b>{p.tweak}</b></> : null}</p>)}
              {onAsk && check.problems.some((p) => p.tweak) && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {check.problems.filter((p) => p.tweak).map((p, i) => <button key={i} type="button" onClick={() => onAsk(`Change the story so it can be shown: ${p.tweak}`)} className="rounded-full border border-amber-200/30 px-3 py-1 text-[12.5px] font-semibold text-amber-50 hover:border-amber-200/60">Use: {p.tweak}</button>)}
                </div>
              )}
            </div>
          )}
          {today && card.how === "town" && <p className="mt-2.5 text-[12.5px] font-semibold text-white/70" data-testid="town-today">{today}</p>}
          {canFreeTest && !freeHere && <button type="button" onClick={() => setFreeTest(true)} className="mt-2 text-[12px] font-semibold text-lime-200 underline-offset-2 hover:underline" data-testid="free-test">Test: make it as a free video (owner)</button>}
          {freeTest && canFreeTest && <p className="mt-2 text-[12px] text-lime-200" data-testid="free-test-on">Owner test: this makes the free 10 seconds and stops on the paywall (nothing charged). <button type="button" onClick={() => setFreeTest(false)} className="font-bold underline">Back to a normal order</button></p>}
          {ON_LAPTOP && card.how === "town" && (LOCAL_TEST
            ? <p className="mt-2.5 inline-flex rounded-full bg-amber-300 px-2.5 py-0.5 text-[11.5px] font-black text-[#11150D]" data-testid="town-order-where">LOCAL TEST · the engine on this laptop · no credits</p>
            : <p className="mt-2.5 inline-flex rounded-full bg-rose-600 px-2.5 py-0.5 text-[11.5px] font-black text-white" data-testid="town-order-where">LIVE · this order uses real credits on the live engine</p>)}
          {liveAsk && (
            <div className="mt-2.5 rounded-xl border-2 border-rose-400/60 bg-rose-500/10 p-3 text-[13px] text-rose-50" role="alertdialog" aria-label="Order on the live site?" data-testid="town-live-confirm">
              <p className="font-bold">This page runs on your laptop, but the order would go to the LIVE engine.</p>
              <p className="mt-1">It uses {liveAsk.credits ?? credits} real credits. For a free test, start local test mode (npm run dev:local) instead.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={orderLive} className="rounded-lg bg-rose-500 px-3 py-1.5 text-[12.5px] font-black text-white hover:bg-rose-400" data-testid="town-order-live">Order on the live site</button>
                <button type="button" onClick={() => setLiveAsk(null)} className="rounded-lg border border-white/20 px-3 py-1.5 text-[12.5px] font-bold text-white">Cancel</button>
              </div>
            </div>
          )}
          {short ? (
            <div className="mt-3 text-[13.5px] text-white/90">
              This costs <b>{credits} credits</b>, you have <b>{balance}</b>. Nothing was charged.
              <div className="mt-2 flex gap-2"><Link to="/pricing" className="rounded-lg bg-lime-300 px-3 py-1.5 text-[13px] font-black text-[#11150D]">Get credits</Link>{LIVE.rewards && <Link to="/rewards" className="rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-bold text-white">Free credits</Link>}</div>
            </div>
          ) : (
            <button type="button" onClick={go} disabled={busy || blocked} title={blocked ? "Fix the length first" : undefined} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-lime-300 px-4 py-3 text-[15px] font-black text-[#11150D] shadow-[0_0_26px_rgba(190,242,100,.3)] hover:bg-lime-200 disabled:opacity-70" data-testid="generate-now">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {freeHere ? "Make my free video" : card.how === "page" ? `Open ${style?.name ?? "the template"} with this plan` : `Generate now · ${credits} credits`}
            </button>
          )}
          <p className="mt-1.5 text-center text-[11.5px] text-white/55">
            {freeHere ? "Free: we write the whole script and make the first 10 seconds now, in about 3 minutes. The rest is made free once you're on a plan." : card.how === "town" ? `${TOWN_ETA} If the video fails, every credit comes back.` : card.how === "page" ? `About ${credits} credits. You see the exact price on the next screen before anything is charged.` : exact ? "Taken from your balance when you press it. If the video fails, every credit comes back." : `About ${credits} credits.`}
          </p>
        </>
      ) : run.status === "done" && run.preview ? (
        <FreePaywall run={run} onResumeTest={run.noAutoResume ? () => { resumed.current = true; worldsCall("previewResume", { runId: run.runId }).then((r) => { if (r?.runId) save({ kind: "town", runId: r.runId, status: "making", pct: 0, startedAt: Date.now(), fromPreview: true, seconds }); }).catch(() => { resumed.current = false; }); } : null} />
      ) : run.status === "done" ? (
        <div className="mt-3" ref={doneRef} data-testid="maestro-video-done">
          <video src={run.url} controls playsInline onLoadedMetadata={fitDone} className="block h-auto max-h-[min(calc(100dvh-440px),520px)] min-h-[200px] w-auto max-w-full rounded-2xl" />
          {/* the whole result (Download + the free way) is scrolled to just above the chat bar (owner 2026-11-27) */}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => saveMediaToDevice({ url: run.dl ?? run.url, filename: titleFilename(card.title), title: card.title }).catch(() => window.open(run.dl ?? run.url, "_blank"))} className="inline-flex items-center gap-1.5 rounded-lg bg-lime-300 px-3 py-1.5 text-[13px] font-black text-[#11150D]"><Download className="h-3.5 w-3.5" />Download</button>
            <button type="button" onClick={() => setBig(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-bold text-white" data-testid="video-open-large"><Maximize2 className="h-3.5 w-3.5" />Open large</button>
            <Link to="/workspace/creations" className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[13px] font-bold text-white">In your Library</Link>
          </div>
          {big && <BigVideo src={run.url} title={card.title} onClose={() => setBig(false)} />}
          {card.how === "town" && <Link to={mcpTemplatePath("in-this-town")} className="mt-2 block text-[12.5px] font-semibold text-lime-200 hover:underline" data-testid="free-way">Can't afford a plan? There's a free way to make these</Link>}
        </div>
      ) : (
        card.how === "town" ? <>{queueWords(run.queue) && <p className="mt-3 rounded-lg bg-amber-300/10 px-2.5 py-1.5 text-[13px] font-semibold text-amber-100" data-testid="town-queue">{queueWords(run.queue)}</p>}{run.preview && run.etaSec > 0 && <p className="mt-3 text-[13px] font-semibold text-lime-200" data-testid="free-eta">Your free 10 seconds: about {Math.max(1, Math.round(run.etaSec / 60))} {Math.round(run.etaSec / 60) <= 1 ? "minute" : "minutes"} left</p>}<TownLiveFeed runId={run.runId} feed={feed} line={stepLine(lastStatus, feed)} pct={run.pct} minutes={townMinutes(seconds)}
          onReview={reviewCall} /></> : <div className="mt-3">
          <p className="flex items-center gap-2 text-[13.5px] font-semibold text-amber-100"><Loader2 className="h-4 w-4 animate-spin" />Making your video… {card.how === "town" ? "usually 10-25 minutes" : "a few minutes"}. You can leave this page.</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-lime-300 transition-all" style={{ width: `${Math.max(4, run.pct ?? 0)}%` }} /></div>
        </div>
      )}
    </div>
  );
}

/** a quick image or short clip from the chat (the exact price on the button) */
export function QuickCard({ card, cardKey }) {
  const balance = useProfileCredits();
  const price = useQuickPrice(card.mode, card.size, card.seconds);
  const { items, start } = useQuickGenerate("maestro-quick");
  const mapKey = `zyvo:maestro-quick-map:${cardKey}`;
  const [itemId, setItemId] = useState(() => { try { return localStorage.getItem(mapKey); } catch { return null; } });
  const item = items.find((m) => m.id === itemId);
  const go = async () => {
    const id = await start({ mode: card.mode, prompt: card.prompt, size: card.size, seconds: card.seconds }, { credits: price, balance });
    setItemId(id);
    try { localStorage.setItem(mapKey, id); } catch { /* full */ }
  };
  return (
    <div className="mt-3 rounded-2xl border border-white/12 bg-black/25 p-3.5" data-testid="maestro-quick">
      <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-lime-200/80">{card.mode === "image" ? <ImageIcon className="h-3.5 w-3.5" /> : <Clapperboard className="h-3.5 w-3.5" />}{card.mode === "image" ? "Quick image" : `Quick clip · ${card.seconds}s, no voice`}</p>
      <p className="mt-1 text-[14px] text-white">{card.prompt}</p>
      {!item || item.status === "failed" ? (
        <>
          {item?.status === "failed" && <p className="mt-2 text-[13px] text-rose-200">{item.error}</p>}
          <button type="button" onClick={go} disabled={price == null && !MAESTRO_MOCK} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-[14px] font-black text-[#11150D] disabled:opacity-60">
            {item ? <RotateCcw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}{item ? "Try again" : "Generate"}{price != null && ` · ${price} credits`}
          </button>
        </>
      ) : item.status === "short" ? (
        <p className="mt-2 text-[13.5px] text-white/90">This costs <b>{item.credits}</b> credits, you have <b>{item.have}</b>. Nothing was charged. <Link to="/pricing" className="font-bold text-lime-300">Get credits</Link></p>
      ) : item.status === "making" ? (
        <p className="mt-3 flex items-center gap-2 text-[13.5px] text-amber-100"><Loader2 className="h-4 w-4 animate-spin" />Making it…</p>
      ) : (
        <div className="mt-3">
          {card.mode === "image" ? <img src={item.url} alt={card.prompt} className="max-h-[420px] rounded-2xl" /> : <video src={item.url} controls muted loop playsInline className="max-h-[420px] rounded-2xl" />}
          <button type="button" onClick={() => saveMediaToDevice({ url: item.url, filename: card.mode === "image" ? "zyvo-image.png" : "zyvo-clip.mp4", title: "My Zyvo creation" }).catch(() => window.open(item.url, "_blank"))} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-lime-300 px-3 py-1.5 text-[13px] font-black text-[#11150D]"><Download className="h-3.5 w-3.5" />Download</button>
        </div>
      )}
    </div>
  );
}

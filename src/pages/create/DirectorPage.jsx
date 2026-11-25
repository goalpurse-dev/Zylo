import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, ChevronLeft, Clapperboard, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { CREATE_PATH, DIRECTOR_LIMITS, QUICK_ASKS, creditsFor, newSceneId, speakSeconds, studioPath, styleById } from "../../data/styles";
import { getDraft, reviseDraft, saveDraft } from "../../lib/director";
import { trackCreate } from "../../components/create/useCatalog";
import MakeChoice from "../../components/create/MakeChoice";
import ClaudeOption from "../../components/create/ClaudeOption";

const fmt = (s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
const field = "w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[14px] text-white placeholder:text-white/30 focus:border-lime-300/40 focus:outline-none";

function Grow({ value, onChange, max, label, rows = 2, className = "" }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (!el) return; el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; }, [value]);
  return <textarea ref={ref} aria-label={label} rows={rows} value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} className={`${field} resize-none overflow-hidden ${className}`} />;
}

/** /create/director/:draftId: plan first, render last */
export default function DirectorPage() {
  const { draftId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(null);
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState("saved"); // saved | dirty | saving | error
  const [ask, setAsk] = useState("");
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState(null);
  const [choose, setChoose] = useState(false);
  const timer = useRef(null);
  const latest = useRef(null);
  const editedOnce = useRef(false);
  const autoAsked = useRef(false);

  useEffect(() => {
    let live = true;
    getDraft(draftId).then((r) => { if (live) { setDraft(r.draft); setPlan(r.plan ?? null); latest.current = r.draft; document.title = `${r.draft.title || "Your plan"} | Zyvo`; } })
      .catch((e) => live && setError(e.code === "SIGN_IN" ? "Sign in to see this plan." : e.message));
    return () => { live = false; };
  }, [draftId]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const d = latest.current;
    if (!d) return d;
    setSaving("saving");
    try { const r = await saveDraft(d.id, { title: d.title, hook: d.hook, scenes: d.scenes }); setSaving("saved"); return r.draft; }
    catch { setSaving("error"); return d; }
  }, []);

  /** a local edit: shown at once, saved a moment later */
  const edit = (fn) => {
    setDraft((d) => { const next = fn(d); latest.current = next; return next; });
    setSaving("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 900);
    if (!editedOnce.current) { editedOnce.current = true; trackCreate("plan_edited", { style: latest.current?.style_id }); }
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const setScene = (i, patch) => edit((d) => ({ ...d, scenes: d.scenes.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const move = (i, by) => edit((d) => { const s = [...d.scenes]; const [x] = s.splice(i, 1); s.splice(i + by, 0, x); return { ...d, scenes: s }; });
  const remove = (i) => edit((d) => ({ ...d, scenes: d.scenes.filter((_, j) => j !== i) }));
  const add = () => edit((d) => ({ ...d, scenes: [...d.scenes, { id: newSceneId(), narration: "", visual: "", camera: "", seconds: 3 }] }));

  const send = useCallback(async (text, chip = null) => {
    const t = String(text ?? "").trim();
    if (!t || asking) return;
    setAsking(true); setError(null); setReply(null);
    try {
      await flush();
      const r = await reviseDraft(draftId, t);
      setDraft(r.draft); latest.current = r.draft; setReply(r.reply); setAsk("");
      trackCreate("plan_chat_used", { style: r.draft.style_id, chip: chip ?? "free_text" });
    } catch (e) { setError(e.message); }
    finally { setAsking(false); }
  }, [asking, draftId, flush]);

  // "Change something" from a results page arrives as ?ask=: sent once, then taken off the address
  useEffect(() => {
    const a = params.get("ask");
    if (!draft || !a || autoAsked.current) return;
    autoAsked.current = true;
    setParams({}, { replace: true });
    setAsk(a);
    send(a, "from_result");
  }, [draft, params, setParams, send]);

  if (error && !draft) return <div className="mx-auto max-w-[720px] px-4 py-16 text-center text-white/70"><p>{error}</p><Link to={CREATE_PATH} className="mt-4 inline-block font-semibold text-lime-300">Back to Create</Link></div>;
  if (!draft) return <div className="grid place-items-center py-24"><Loader2 className="h-6 w-6 animate-spin text-lime-300" aria-label="Loading" /></div>;

  const style = styleById(draft.style_id);
  const total = draft.scenes.reduce((a, s) => a + (Number(s.seconds) || 0), 0);
  const credits = style ? creditsFor(style, total) : null;
  const target = draft.length_sec;

  return (
    <div className="min-h-full pb-28">
      <div className="mx-auto w-full max-w-[820px] px-4 pt-5 lg:px-6">
        <Link to={draft.studio_id ? studioPath(draft.studio_id) : CREATE_PATH} className="inline-flex items-center gap-1 text-[13px] font-semibold text-white/50 hover:text-white"><ChevronLeft className="h-4 w-4" />Back</Link>
        <div className="mt-2 flex items-center gap-2">
          {style && <img src={style.poster} alt="" className="h-8 w-8 rounded-lg object-cover" />}
          <p className="text-[13px] font-semibold text-white/60">{style?.name ?? "Template"} · {draft.format === "16:9" ? "Wide 16:9" : "Tall 9:16"}</p>
          <span className="ml-auto text-[12px] text-white/40" aria-live="polite">{saving === "saving" ? "Saving…" : saving === "dirty" ? "Not saved yet" : saving === "error" ? "Couldn't save. We'll try again." : "Saved"}</span>
        </div>

        <h1 className="sr-only">Your video plan</h1>
        <label className="mt-4 block text-[11px] font-semibold uppercase tracking-wide text-white/40" htmlFor="dir-title">Title</label>
        <input id="dir-title" value={draft.title} maxLength={DIRECTOR_LIMITS.titleMax} onChange={(e) => edit((d) => ({ ...d, title: e.target.value }))} className={`${field} mt-1 text-[20px] font-black`} />
        <label className="mt-3 block text-[11px] font-semibold uppercase tracking-wide text-white/40" htmlFor="dir-hook">Hook (the first thing people hear)</label>
        <input id="dir-hook" value={draft.hook} maxLength={DIRECTOR_LIMITS.hookMax} onChange={(e) => edit((d) => ({ ...d, hook: e.target.value }))} className={`${field} mt-1`} />

        <div className="sticky top-0 z-20 -mx-4 mt-5 flex items-center justify-between gap-3 bg-[#090A0A]/90 px-4 py-2 backdrop-blur lg:-mx-6 lg:px-6" data-testid="director-totals">
          <p className="text-[14px] text-white/75"><span className="font-bold text-white">{draft.scenes.length} scenes</span> · {fmt(total)}{Math.abs(total - target) > 3 ? <span className="text-amber-300"> (you picked {fmt(target)})</span> : null}</p>
          {credits != null && <p className="text-[14px] text-white/75">about <span className="font-bold text-white">{credits}</span> credits on Zyvo</p>}
        </div>

        <ol className="mt-3 space-y-3" data-testid="scene-list">
          {draft.scenes.map((s, i) => (
            <li key={s.id} className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3" data-testid="scene-card">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[12px] font-bold text-white">Scene {i + 1}</span>
                <label className="flex items-center gap-1 text-[12px] text-white/50">
                  <input type="number" min={1} max={DIRECTOR_LIMITS.sceneSecMax} value={s.seconds} onChange={(e) => setScene(i, { seconds: Math.max(1, Math.min(DIRECTOR_LIMITS.sceneSecMax, Number(e.target.value) || 1)) })} className="w-12 rounded-md border border-white/10 bg-black/30 px-1.5 py-0.5 text-center text-[12px] text-white" aria-label={`Scene ${i + 1} seconds`} />
                  seconds
                </label>
                {s.narration && speakSeconds(s.narration) > s.seconds + 1 && <span className="text-[11px] text-amber-300">a bit long to say in {s.seconds}s</span>}
                <div className="ml-auto flex items-center gap-1">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-white/60 hover:bg-white/[0.08] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" />Up</button>
                  <button type="button" disabled={i === draft.scenes.length - 1} onClick={() => move(i, 1)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-white/60 hover:bg-white/[0.08] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" />Down</button>
                  <button type="button" disabled={draft.scenes.length <= 1} onClick={() => remove(i)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-white/60 hover:bg-rose-400/10 hover:text-rose-300 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" />Delete</button>
                </div>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-white/40">The voice says</p>
                  <Grow label={`Scene ${i + 1}: the voice says`} value={s.narration} max={DIRECTOR_LIMITS.narrationMax} onChange={(v) => setScene(i, { narration: v })} />
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-white/40">We see</p>
                  <Grow label={`Scene ${i + 1}: we see`} value={s.visual} max={DIRECTOR_LIMITS.visualMax} onChange={(v) => setScene(i, { visual: v })} />
                  <input aria-label={`Scene ${i + 1}: camera`} value={s.camera} maxLength={DIRECTOR_LIMITS.cameraMax} onChange={(e) => setScene(i, { camera: e.target.value })} placeholder="Camera, e.g. slow push in" className={`${field} mt-2 py-1.5 text-[13px]`} />
                </div>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" onClick={add} disabled={draft.scenes.length >= DIRECTOR_LIMITS.scenesMax} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 py-3 text-[14px] font-semibold text-white/70 hover:border-lime-300/40 hover:text-lime-200"><Plus className="h-4 w-4" />Add scene</button>

        {/* the chat box */}
        <section className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3" aria-labelledby="dir-chat">
          <h2 id="dir-chat" className="text-[15px] font-bold text-white">Ask the Director to change it</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {QUICK_ASKS.map((q) => <button key={q.id} type="button" disabled={asking} onClick={() => send(q.ask, q.id)} className="rounded-full bg-white/[0.07] px-3 py-1.5 text-[13px] font-semibold text-white/80 hover:bg-white/[0.13] disabled:opacity-50">{q.label}</button>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(ask); }} className="mt-2 flex gap-2">
            <label htmlFor="dir-ask" className="sr-only">What should change?</label>
            <input id="dir-ask" value={ask} maxLength={DIRECTOR_LIMITS.askMax} onChange={(e) => setAsk(e.target.value)} placeholder='e.g. "change scene 2 so he finds a door"' className={field} />
            <button type="submit" disabled={asking || !ask.trim()} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-[13px] font-bold text-black disabled:opacity-50">{asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{asking ? "Changing…" : "Change it"}</button>
          </form>
          {reply && <p className="mt-2 text-[13px] text-lime-200" aria-live="polite">{reply}</p>}
          {error && <p className="mt-2 text-[13px] text-rose-300" role="alert">{error}</p>}
          <p className="mt-2 text-[11px] text-white/35">Changes are free. Only what you ask for changes.</p>
        </section>
      </div>

      {/* Make video */}
      <div className="fixed inset-x-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-40 border-t border-white/[0.08] bg-[#0f1112]/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-[220px]">
        <div className="mx-auto flex max-w-[820px] items-center gap-3">
          <p className="min-w-0 flex-1 truncate text-[13px] text-white/60">{draft.title}</p>
          <button type="button" onClick={async () => { await flush(); setChoose(true); }} className="inline-flex items-center gap-2 rounded-xl bg-lime-300 px-5 py-2.5 text-[15px] font-black text-[#11150D] hover:bg-lime-200" data-testid="make-video">
            <Clapperboard className="h-4 w-4" />Make video
          </button>
        </div>
      </div>
      {choose && style && <MakeChoice draft={latest.current ?? draft} style={style} plan={plan} onClose={() => setChoose(false)} navigate={navigate} ClaudeOption={ClaudeOption} />}
    </div>
  );
}

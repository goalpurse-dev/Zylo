import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import RunReview from "../../components/maestro/RunReview";
import { FREE_FIRST_MESSAGE, freeAvailable, freeFunnel, useFreeVideo } from "../../lib/freeVideo";
import { ArrowUp, Coins, FileText, Film, ImagePlus, Loader2, Menu, PanelLeftClose, PanelLeftOpen, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { BreakdownCard, ScanProgress } from "../../components/reference/ReferenceInputs";
import { useReferenceScan } from "../../components/reference/useReferenceScan";
import { REFERENCE_IMAGES_UI, REFERENCE_MOCK, REFERENCE_UI, uploadReferenceImage } from "../../lib/references";
import { REFERENCE as REF_LIMITS, referenceLink } from "../../../supabase/functions/_shared/reference/breakdown.js";
import { useProfileCredits } from "../../hooks/useProfileCredits";
import { clearPendingPrompt, peekPendingPrompt, savePendingPrompt } from "../../lib/pendingPrompt";
import SignUpOffer from "../../components/create/SignUpOffer";
import { useAuth } from "../../context/AuthContext";
import { MAESTRO_AVATAR } from "../../components/maestro/avatar";
import { MAESTRO_PATH, maestroChatPath, styleById, nightmareWheelStyle } from "../../data/styles";
import { CLAUDE_FIRST_VIDEO_PATH } from "../../data/studioKit";
import { MAESTRO_MOCK, compactChat, deleteChat, getChat, listChats, maestroStatus, sendToMaestro } from "../../lib/maestro";
import { useTypewriter } from "../../components/create/motion";
import { PageGlow } from "../../components/create/PageGlow";
import { useVisibleStyles, trackCreate } from "../../components/create/useCatalog";
import Markdown from "../../components/maestro/Markdown";
import { GenerateCard, PlanCard, QuickCard } from "../../components/maestro/MaestroCards";
import { CreditsCard, PlanOfferCard } from "../../components/maestro/MaestroSellCards";
import LimitNotice from "../../components/maestro/LimitNotice";
import { suggestTemplates } from "../../components/maestro/suggest";
import ScaryNextCard from "../../components/scary/ScaryNextCard";
import ScaryStartCard from "../../components/scary/ScaryStartCard";
import PrizeCard from "../../components/rewards/PrizeCard";
import NightmareWheelCard from "../../components/maestro/NightmareWheelCard";
import { nightmareWheelParams, withoutJobLine } from "../../lib/nightmareWheel";
import ClippingCard from "../../components/maestro/ClippingCard";
import { clippingJobParams, withoutClipLine, clipFindParams, withoutFindLine } from "../../lib/clippingJob";
import ClipFindCard from "../../components/maestro/ClipFindCard";
import { clippingTemplate } from "../../data/clipping";
import { refreshMaestroChats } from "../../components/maestro/useMaestroChats";

const STARTS = [
  { label: "Suggest ideas for my next viral video", text: "Suggest ideas for my next viral video" },
  { label: "Make an In This Town story", text: "Make an In This Town story", templateId: "in-this-town" },
  { label: "Explain how something works in 3D", text: "I want a video that explains how something works", templateId: "cutaway-explainer" },
  { label: "Make a quick image", text: "Make me a quick image of " },
];
// owner 2026-11-26: the line the box types out
const PROMPT_LINES = ["In this town, every time you laugh you grow in size, crazy twist at the end", "Suggest ideas for my next viral video", "Make the hook better"];
const greeting = () => { const h = new Date().getHours(); return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };

/** the template tag in blue, like a slash command */
function TemplateTag({ id, onRemove }) {
  const s = styleById(id) ?? nightmareWheelStyle(id) ?? clippingTemplate(id);
  if (!s) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-sky-400/15 px-2 py-0.5 font-mono text-[13px] font-semibold text-sky-300" data-testid="template-tag">
      /{s.id}
      {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${s.name}`} className="inline-flex items-center text-sky-300/70 hover:text-sky-200"><X className="h-3.5 w-3.5" /></button>}
    </span>
  );
}

/** one Maestro answer; the newest one appears word by word */
function Answer({ m, reveal, onAsk, onShown }) {
  const [shown, setShown] = useState(reveal ? 0 : Infinity);
  // (owner 2026-12-05) an owner-only Nightmare Wheel job line becomes a card (the line itself is not shown)
  const nwParams = useMemo(() => nightmareWheelParams(m.text), [m.text]);
  // (owner 2026-12-07) an owner-only Clipping Studio job line becomes the Clipping card
  const clipParams = useMemo(() => clippingJobParams(m.text), [m.text]);
  // (v2) the AI clip finder line becomes the finder card (or the clip folders)
  const findParams = useMemo(() => clipFindParams(m.text), [m.text]);
  const text = useMemo(() => { let t = nwParams ? withoutJobLine(m.text) : String(m.text ?? ""); if (clipParams) t = withoutClipLine(t); if (findParams) t = withoutFindLine(t); return t; }, [m.text, nwParams, clipParams, findParams]);
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  useEffect(() => {
    if (!reveal) return undefined;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setShown(Infinity); return undefined; }
    const t = setInterval(() => setShown((n) => { if (n >= words.length) { clearInterval(t); return n; } return n + 2; }), 18);
    return () => clearInterval(t);
  }, [reveal, words.length]);
  const done = shown >= words.length;
  // the newest answer is fully shown (its cards too): follow it down
  useEffect(() => { if (reveal && done) onShown?.(); }, [reveal, done]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex items-start gap-3" data-role="assistant">
      <img src={MAESTRO_AVATAR} alt="Maestro" width="32" height="32" className="mt-0.5 h-8 w-8 shrink-0 rounded-full border border-violet-400/40 object-cover shadow-[0_0_18px_rgba(139,92,246,.25)]" />
      <div className="min-w-0 flex-1 pt-1 text-[15.5px] leading-relaxed text-white/90">
        <Markdown text={done ? text : words.slice(0, shown).join("")} />
        {done && nwParams && <NightmareWheelCard params={nwParams} cardKey={String(m.id)} />}
        {done && clipParams && <ClippingCard params={clipParams} />}
        {done && findParams && <ClipFindCard params={findParams} />}
        {done && (m.cards ?? []).map((c, i) => c.type === "plan" ? <PlanCard key={i} card={c} onAsk={onAsk} />
          : c.type === "generate" ? <GenerateCard key={i} card={c} onAsk={onAsk} />
          : c.type === "quick" ? <QuickCard key={i} card={c} cardKey={`${m.id}-${i}`} />
          : c.type === "reference" ? <div key={i} className="mt-3"><BreakdownCard card={c.card} copy={c.copy} /></div>
          : c.type === "plan_offer" ? <PlanOfferCard key={i} card={c} />
          : c.type === "credits" ? <CreditsCard key={i} card={c} />
          : c.type === "scary" ? <ScaryStartCard key={i} card={c} />
          : c.type === "prize" ? <div key={i} className="mt-3 max-w-[460px]"><PrizeCard prize={{ id: c.prizeId, prize: c.prize, template: c.template, label: c.label, length: c.length }} compact testid="maestro-prize" /></div>
          : c.type === "limit" ? <LimitNotice key={i} text={c.text} upgradeUrl={c.upgradeUrl} />
          : c.type === "compacted" ? <details key={i} className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12.5px] text-white/70" data-testid="maestro-compacted"><summary className="cursor-pointer font-semibold text-white/80">What I kept</summary><p className="mt-1.5 whitespace-pre-wrap">{c.summary}</p></details> : null)}
      </div>
    </div>
  );
}

const PANEL_KEY = "zyvo:maestro-chats-panel";
export default function MaestroPage() {
  const { chatId } = useParams();
  const freeVideo = useFreeVideo();
  useEffect(() => { if (freeAvailable(freeVideo)) freeFunnel("maestro_opened"); }, [freeVideo?.available]); // eslint-disable-line react-hooks/exhaustive-deps
  // (2026-11-29) /maestro?review=<runId>: that video's review (the reminder bar opens it from anywhere)
  const [search] = useSearchParams();
  const reviewRun = /^[0-9a-f-]{36}$/i.test(search.get("review") ?? "") ? search.get("review") : null;
  const navigate = useNavigate();
  const { user } = useAuth() ?? {};
  const styles = useVisibleStyles();
  const [messages, setMessages] = useState([]);
  const [chat, setChat] = useState(null);
  const [chats, setChats] = useState([]);
  const location = useLocation();
  const credits = useProfileCredits();
  // Home's prompt box sends the text here, ready to send
  const [text, setText] = useState(() => String(location.state?.text ?? peekPendingPrompt("maestro")));
  // (owner 2026-12-03) opened from the Scary Stories next-episode popup: the story loaded, the price, "make episode N"
  const [scaryNext, setScaryNext] = useState(() => location.state?.scary?.seriesId ?? null);
  // (owner 2026-12-03) opened from the first-video question ("Scary Story"): the Scary Stories card ready on top
  const [scaryStart, setScaryStart] = useState(() => Boolean(location.state?.scaryStart));
  // a guest's idea from Home waits through sign-up; once signed in it is in the box, so it can go
  useEffect(() => { if (user) clearPendingPrompt("maestro"); }, [user]);
  // (round 8) the template card's "Use this template" (Nightmare Wheel) arrives with its tag in the prompt bar
  const [tag, setTag] = useState(() => location.state?.templateId ?? null);
  const [sending, setSending] = useState(null); // the message being sent (shown as yours)
  const [error, setError] = useState(null);
  const [limitUp, setLimitUp] = useState(undefined);   // today's limit: the friendly notice (+ Upgrade unless there's nothing higher)
  const [left, setLeft] = useState(null);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const [newest, setNewest] = useState(null);
  const created = useRef(null); // a chat this page just created: don't reload it on the address change
  const box = useRef(null);
  const end = useRef(null);
  const signedIn = Boolean(user) || MAESTRO_MOCK;

  useEffect(() => { document.title = "Maestro | Zyvo"; document.getElementById("workspace-scroll")?.scrollTo({ top: 0 }); }, []);
  useEffect(() => {
    if (!signedIn) return;
    listChats().then((r) => setChats(r.chats ?? [])).catch(() => {});
    maestroStatus().then((s) => setLeft(s.left)).catch(() => {});
  }, [signedIn, chatId]);
  // open a chat from the address (not one this page just made)
  useEffect(() => {
    if (!chatId) { setChat(null); setMessages([]); return; }
    if (created.current === chatId) return;
    if (!signedIn) return;
    setLoading(true);
    getChat(chatId).then((r) => { setChat(r.chat); setMessages(r.messages ?? []); setNewest(null); })
      .catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [chatId, signedIn]);
  useEffect(() => { const el = box.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.max(52, Math.min(el.scrollHeight, Math.round(window.innerHeight * 0.3)))}px`; }, [text]);
  // a new message: down to it
  useEffect(() => {
    if (!messages.length && !sending) return;
    requestAnimationFrame(() => { const sc = document.getElementById("workspace-scroll"); sc?.scrollTo({ top: sc.scrollHeight, behavior: "smooth" }); });
  }, [messages.length, sending]);

  // reference video + images attached to the next message (paperclip, drag and drop, or a pasted link)
  const rs = useReferenceScan("maestro");
  const [refImages, setRefImages] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [attachError, setAttachError] = useState(null);
  const attachInput = useRef(null);
  const imageInput = useRef(null);
  // "+" (owner 2026-11-27): reference images, or the user's own script (kept word for word)
  const [plusOpen, setPlusOpen] = useState(false);
  const [script, setScript] = useState("");
  const [scriptOpen, setScriptOpen] = useState(false);
  const scriptWords = script.trim() ? script.trim().split(/\s+/).length : 0;
  const scanning = Boolean(rs.scan && rs.scan.status !== "done" && rs.scan.status !== "failed");
  const attach = async (files) => {
    if (!REFERENCE_UI && !REFERENCE_IMAGES_UI) return;
    if (!signedIn) { setSignIn(true); return; }
    setAttachError(null);
    for (const file of [...files]) {
      if (/^video\//.test(file.type) || /\.(mp4|mov|webm)$/i.test(file.name)) { if (REFERENCE_UI && !rs.scan) rs.fromFile(file); }
      else if (REFERENCE_IMAGES_UI && /^image\//.test(file.type) && refImages.length < REF_LIMITS.maxImages) {
        try { const im = await uploadReferenceImage(file); setRefImages((l) => [...l, im].slice(0, REF_LIMITS.maxImages)); }
        catch (e) { setAttachError(e.message || "That image didn't upload."); }
      }
    }
  };
  // a pasted TikTok / Shorts / Instagram link starts the scan by itself
  const onPaste = (e) => {
    if (!REFERENCE_UI) return;
    const link = referenceLink(e.clipboardData?.getData("text") ?? "");
    if (link && !rs.scan) { if (!signedIn) { setSignIn(true); return; } rs.fromLink(link.url); }
  };

  const toBottom = () => requestAnimationFrame(() => { const sc = document.getElementById("workspace-scroll"); sc?.scrollTo({ top: sc.scrollHeight, behavior: "smooth" }); });
  const suggestions = useMemo(() => (tag ? [] : suggestTemplates(text, styles)), [text, styles, tag]);
  const typed = useTypewriter(PROMPT_LINES, { active: !text && !focused, fallback: "Ask Maestro anything" });

  // retryOf: the id of a kept message that failed ("Try again" under it): the server replaces it with this send
  const send = useCallback(async (raw, templateId = tag, { retryOf = null } = {}) => {
    const t = String(raw ?? "").trim();
    if (!t || sending) return;
    // a visitor: the offer, and what they typed waits through sign-up (back in this box after it)
    if (!signedIn) { savePendingPrompt("maestro", t); setSignIn(true); return; }
    setError(null); setLimitUp(undefined);
    setSending({ text: t, templateId });
    setText(""); setTag(null);
    try {
      const reference = rs.ready;
      const r = await sendToMaestro({
        chatId: chat?.id ?? chatId, text: t, templateId, ...(freeAvailable(freeVideo) ? { freeVideo: true } : {}),
        ...(reference ? { reference, ...(REFERENCE_MOCK ? { referenceCard: rs.scan.card } : {}) } : {}),
        ...(refImages.length ? { referenceImages: refImages.map(({ path, role }) => ({ path, role })) } : {}),
        ...(script.trim() ? { script: script.trim() } : {}),
        ...(retryOf != null ? { retryOf } : {}),
      });
      if (reference) rs.clear();
      setRefImages([]);
      setScript(""); setScriptOpen(false);
      setMessages((list) => [...list.filter((m) => retryOf == null || m.id !== retryOf), ...r.messages]);
      setNewest(r.messages[1]?.id ?? null);
      // (owner 2026-11-29) a plan Maestro changed: its open Generate cards load the new lines (they never send the old ones)
      for (const m of r.messages ?? []) for (const c of m.cards ?? []) if (c?.type === "plan" && c.draftId) window.dispatchEvent(new CustomEvent("zyvo:draft-changed", { detail: { draftId: c.draftId } }));
      setLeft(r.left);
      if (!chat && !chatId) { created.current = r.chat.id; setChat(r.chat); navigate(maestroChatPath(r.chat.id), { replace: true }); refreshMaestroChats(); }
      trackCreate("maestro_message", { target: templateId ?? null });
    } catch (e) {
      // (2026-12-18) Claude didn't answer: the server kept the message in the chat, marked failed; it shows with its
      // Try again button (the words are not put back in the box)
      if (e.code === "BUSY" && e.kept?.id != null) {
        const kept = e.kept;
        setMessages((list) => [...list.filter((m) => m.id !== kept.id && (retryOf == null || m.id !== retryOf)), kept]);
        if (!chat && !chatId && e.chat?.id) { created.current = e.chat.id; setChat(e.chat); navigate(maestroChatPath(e.chat.id), { replace: true }); refreshMaestroChats(); }
        toBottom();
        return;
      }
      setError(e.code === "DAILY_LIMIT" ? e.message : e.code === "SIGN_IN" ? "Sign in to chat with Maestro." : e.message || "We're having a short outage, try again soon.");
      setLimitUp(e.code === "DAILY_LIMIT" ? (e.upgrade_url ?? null) : undefined);
      setText(t); setTag(templateId);
    } finally { setSending(null); }
  }, [chat, chatId, navigate, sending, signedIn, tag, rs, refImages, script]);

  const pick = (s) => { setTag(s.id); setText((v) => v.replace(/^\/\S*\s*/, "")); requestAnimationFrame(() => box.current?.focus()); trackCreate("style_selected", { style: s.id, placement: "maestro" }); };
  // "Tidy up this chat" (owner 2026-11-27): a long chat is summarized so it keeps working (also done by itself at 40)
  const [tidying, setTidying] = useState(false);
  const sinceTidy = (() => { const i = messages.map((m) => (m.cards ?? []).some((c) => c?.type === "compacted")).lastIndexOf(true); return messages.length - (i + 1); })();
  const tidy = async () => {
    if (!chat?.id || tidying) return;
    setTidying(true); setError(null);
    try { const r = await compactChat(chat.id); setMessages((l) => [...l, ...r.messages]); toBottom(); }
    catch (e) { setError(e.message || "That didn't work. Try again."); }
    finally { setTidying(false); }
  };
  // the chats panel: open unless closed on this device (remembered); the phone drawer
  const [panelOpen, setPanelOpen] = useState(() => { try { return localStorage.getItem(PANEL_KEY) !== "closed"; } catch { return true; } });
  const setPanel = (on) => { setPanelOpen(on); try { localStorage.setItem(PANEL_KEY, on ? "open" : "closed"); } catch { /* no storage */ } };
  const [drawer, setDrawer] = useState(false);
  useEffect(() => { setDrawer(false); }, [chatId]);
  const chatsList = (onClose, closeLabel, CloseIcon, onPick = null) => (
    <>
      <div className="flex items-center gap-1.5 px-3 pb-2 pt-4">
        <button type="button" onClick={onClose} aria-label={closeLabel} title={closeLabel} className="grid h-7 w-7 place-items-center rounded-lg text-white/60 hover:bg-white/[0.06] hover:text-white" data-testid="maestro-panel-toggle"><CloseIcon className="h-4 w-4" /></button>
        <h2 className="flex-1 text-[12px] font-bold uppercase tracking-[0.12em] text-white/55">Your chats</h2>
        <Link to={MAESTRO_PATH} onClick={onPick ?? undefined} className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2 py-1 text-[12px] font-semibold text-white/85 hover:border-white/30" data-testid="maestro-panel-new"><Plus className="h-3.5 w-3.5" />New chat</Link>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-4">
        {chats.map((c) => {
          const on = c.id === (chat?.id ?? chatId);
          return (
            <li key={c.id} className="group flex items-center">
              <Link to={maestroChatPath(c.id)} onClick={onPick ?? undefined} aria-current={on ? "page" : undefined} className={`min-w-0 flex-1 truncate rounded-lg px-2.5 py-2 text-[13.5px] transition lg:py-1.5 lg:text-[13px] ${on ? "bg-white/[0.08] font-semibold text-lime-200" : "text-white/75 hover:bg-white/[0.04] hover:text-white"}`} data-testid="maestro-panel-chat">{c.title || "New chat"}</Link>
              <button type="button" onClick={() => remove(c.id)} aria-label={`Delete ${c.title || "this chat"}`} className="ml-0.5 shrink-0 rounded-md p-1 text-white/40 transition hover:text-rose-300 lg:text-white/0 lg:group-hover:text-white/40 focus:text-white/60"><Trash2 className="h-3.5 w-3.5" /></button>
            </li>
          );
        })}
      </ul>
    </>
  );
  // the open buttons: the panel's (when it is closed, on a computer) and the phone's three-line button
  const openers = signedIn && chats.length > 0 && (
    <div className="flex shrink-0 items-center">
      {!panelOpen && <button type="button" onClick={() => setPanel(true)} aria-label="Open the chats panel" title="Your chats" className="hidden h-8 w-8 place-items-center rounded-lg text-white/70 hover:bg-white/[0.06] hover:text-white lg:grid" data-testid="maestro-panel-open"><PanelLeftOpen className="h-[18px] w-[18px]" /></button>}
      <button type="button" onClick={() => setDrawer(true)} aria-label="Your chats" className="grid h-8 w-8 place-items-center rounded-lg text-white/80 hover:bg-white/[0.06] lg:hidden" data-testid="maestro-chats-menu"><Menu className="h-5 w-5" /></button>
    </div>
  );
  const remove = async (id) => { setChats((l) => l.filter((c) => c.id !== id)); await deleteChat(id).catch(() => {}); refreshMaestroChats(); if (id === (chat?.id ?? chatId)) navigate(MAESTRO_PATH); };
  const empty = !chatId && !messages.length && !sending;

  const composer = (
    <div className={`${empty ? "" : "sticky bottom-[calc(78px+env(safe-area-inset-bottom))] z-40 px-3 pb-3 lg:bottom-0 lg:px-6 lg:pb-5"}`}>
      <div className="relative mx-auto w-full max-w-[760px]">
        {/* template suggestions: their row is reserved on the start screen (nothing jumps); in a chat they float above the box */}
        <div className={empty ? "mb-2 h-[64px]" : "pointer-events-none absolute inset-x-0 bottom-full mb-2"}>
          {suggestions.length > 0 && (
            <div className="pointer-events-auto flex gap-2 overflow-x-auto pb-1" data-testid="template-suggestions">
              {suggestions.map((s) => (
                <button key={s.id} type="button" onClick={() => pick(s)} className="flex h-[58px] w-[240px] shrink-0 items-center gap-2.5 rounded-2xl border border-sky-400/30 bg-[#141618] p-1.5 pr-3 text-left shadow-[0_8px_24px_rgba(0,0,0,.4)] hover:border-sky-300">
                  <img src={s.poster} alt="" className="h-full w-[38px] shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-[13.5px] font-bold text-white"><span className="truncate">{s.name}</span><span className="font-mono text-[11px] text-sky-300">/{s.id}</span></span>
                    <span className="block truncate text-[11.5px] text-white/65">{String(s.direction ?? s.hook ?? "").split(/(?<=\.)\s/)[0]}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div
          className={`relative rounded-[22px] border bg-[#16181a]/95 p-3 shadow-[0_-10px_50px_rgba(0,0,0,.5)] backdrop-blur-md ${dragOver ? "border-lime-300" : "border-white/[0.12]"}`}
          onDragOver={(e) => { if (!REFERENCE_UI && !REFERENCE_IMAGES_UI) return; e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { if (!REFERENCE_UI && !REFERENCE_IMAGES_UI) return; e.preventDefault(); setDragOver(false); attach(e.dataTransfer?.files ?? []); }}
          data-testid="maestro-composer"
        >
          {dragOver && <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[22px] bg-lime-300/10 text-[14px] font-bold text-lime-200">Drop a video or images</div>}
          {tag && <div className="mb-1.5"><TemplateTag id={tag} onRemove={() => setTag(null)} /></div>}
          {(rs.scan || rs.error || refImages.length > 0 || attachError || scriptOpen) && (
            <div className="mb-2 space-y-2" data-testid="maestro-attachments">
              {scriptOpen && (
                <div className="rounded-2xl border border-white/10 bg-black/25 p-2.5" data-testid="maestro-script">
                  <div className="mb-1.5 flex items-center gap-2 text-[12.5px] font-bold text-white/85"><FileText className="h-3.5 w-3.5 text-lime-300" />My script<span className="font-semibold text-white/50">· Maestro keeps every word{scriptWords ? ` · ${scriptWords} words` : ""}</span>
                    <button type="button" aria-label="Remove the script" onClick={() => { setScript(""); setScriptOpen(false); }} className="ml-auto text-white/55 hover:text-white"><X className="h-3.5 w-3.5" /></button></div>
                  <textarea value={script} onChange={(e) => setScript(e.target.value)} maxLength={4000} rows={4} autoFocus placeholder="Paste your script here. Then tell Maestro which template and length." className="w-full resize-y rounded-xl bg-white/[0.05] px-2.5 py-2 text-[14px] leading-snug text-white placeholder:text-white/40 focus:outline-none" />
                </div>
              )}
              {scanning && <ScanProgress scan={rs.scan} />}
              {rs.scan?.status === "done" && (
                <div className="relative">
                  <BreakdownCard card={rs.scan.card} copy={rs.copy} onCopy={rs.setCopy} compact />
                  <button type="button" aria-label="Remove the video" onClick={rs.clear} className="absolute right-2 top-2 rounded-full p-1 text-white/60 hover:text-white"><X className="h-4 w-4" /></button>
                </div>
              )}
              {rs.scan?.status === "failed" && <p className="text-[12.5px] text-rose-300">{rs.scan.error} <button type="button" onClick={rs.clear} className="font-bold text-white underline">OK</button></p>}
              {(rs.error || attachError) && <p className="text-[12.5px] text-rose-300" role="alert">{rs.error || attachError}</p>}
              {refImages.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {refImages.map((im, k) => (
                    <span key={im.path} className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.07] py-1 pl-1 pr-2 text-[11.5px] text-white/85">
                      {im.url && <img src={im.url} alt="" className="h-7 w-7 rounded-lg object-cover" />}
                      <button type="button" title="Tap to change" onClick={() => setRefImages((l) => l.map((x, j) => (j === k ? { ...x, role: REF_LIMITS.imageRoles[(REF_LIMITS.imageRoles.indexOf(x.role) + 1) % REF_LIMITS.imageRoles.length] } : x)))} className="font-bold text-lime-300">{{ style: "Style", character: "Character", place: "Place", product: "Product/Logo" }[im.role]}</button>
                      <button type="button" aria-label="Remove" onClick={() => setRefImages((l) => l.filter((_, j) => j !== k))} className="text-white/55 hover:text-white"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex items-end gap-2">
            <label htmlFor="maestro-box" className="sr-only">Message Maestro</label>
            <input ref={imageInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { attach(e.target.files ?? []); e.target.value = ""; }} />
            <div className="relative mb-1.5 shrink-0">
              <button type="button" onClick={() => (signedIn ? setPlusOpen((o) => !o) : setSignIn(true))} aria-label="Add a script or reference images" aria-expanded={plusOpen} title="Add a script or reference images" className="grid h-9 w-9 place-items-center rounded-full text-white/75 hover:bg-white/[0.08] hover:text-white" data-testid="maestro-plus">
                <Plus className="h-5 w-5" />
              </button>
              {plusOpen && (
                <div className="absolute bottom-11 left-0 z-20 w-56 rounded-2xl border border-white/12 bg-[#1b1d20] p-1.5 shadow-xl" role="menu" data-testid="maestro-plus-menu">
                  {REFERENCE_IMAGES_UI && <button type="button" role="menuitem" onClick={() => { setPlusOpen(false); imageInput.current?.click(); }} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-semibold text-white hover:bg-white/[0.07]"><ImagePlus className="h-4 w-4 text-lime-300" />Reference images<span className="ml-auto text-[11px] text-white/45">up to {REF_LIMITS.maxImages}</span></button>}
                  <button type="button" role="menuitem" onClick={() => { setPlusOpen(false); setScriptOpen(true); }} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-semibold text-white hover:bg-white/[0.07]" data-testid="maestro-add-script"><FileText className="h-4 w-4 text-lime-300" />My script</button>
                  {REFERENCE_UI && <button type="button" role="menuitem" onClick={() => { setPlusOpen(false); attachInput.current?.click(); }} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-semibold text-white hover:bg-white/[0.07]"><Film className="h-4 w-4 text-lime-300" />Reference video</button>}
                </div>
              )}
            </div>
            {REFERENCE_UI && <><input ref={attachInput} type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,image/*" multiple className="hidden" onChange={(e) => { attach(e.target.files ?? []); e.target.value = ""; }} />
            </>}
            <textarea id="maestro-box" ref={box} rows={2} value={text} maxLength={4000} onPaste={onPaste}
              onChange={(e) => setText(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (suggestions.length && text.startsWith("/")) pick(suggestions[0]); else send(text); }
              }}
              placeholder={focused ? "Ask Maestro anything, or type / for a template" : typed || "Ask Maestro anything"}
              className="min-h-[52px] flex-1 resize-none bg-transparent px-1 py-1 text-[16px] leading-6 text-white placeholder:text-white/45 focus:outline-none" />
            <button type="button" onClick={() => send(text)} disabled={!text.trim() || Boolean(sending) || scanning} title={scanning ? "Waiting for the video scan" : undefined} aria-label="Send" className="mb-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lime-300 text-[#11150D] shadow-[0_0_20px_rgba(190,242,100,.35)] transition hover:bg-lime-200 disabled:opacity-40" data-testid="maestro-send">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-5 w-5" strokeWidth={2.6} />}
            </button>
          </div>
          <div className="mt-1 flex items-center justify-between px-1 text-[11.5px] text-white/55">
            <span>Type <span className="font-mono text-sky-300">/</span> for a template · Enter sends</span>
            <span className="flex items-center gap-3">
              {left != null && left < 3 && <span className="text-amber-200/90">{left} {left === 1 ? "message" : "messages"} left today</span>}
              {user && credits != null && <Link to="/pricing" className="inline-flex items-center gap-1 font-semibold text-white/80 hover:text-white" title="Your credits"><Coins className="h-3.5 w-3.5 text-lime-300" />{Number(credits).toLocaleString()} credits</Link>}
            </span>
          </div>
        </div>
        {chat?.id && sinceTidy >= 24 && !sending && (
          <p className="mt-2 px-1 text-[12.5px] text-white/60">This chat is getting long. <button type="button" onClick={tidy} disabled={tidying} className="font-bold text-lime-200 hover:underline disabled:opacity-60" data-testid="maestro-tidy">{tidying ? "Tidying up…" : "Tidy up this chat"}</button> (Maestro keeps your plan and choices.)</p>
        )}
        {error && (limitUp !== undefined ? <LimitNotice text={error} upgradeUrl={limitUp} /> : <p className="mt-2 px-1 text-[13px] text-rose-300" role="alert">{error}</p>)}
      </div>
    </div>
  );

  return (
    <div className="relative isolate flex min-h-full overflow-x-clip">
      <PageGlow />
      {/* (owner 2026-11-29) every chat, newest first, beside the main menu (the menu itself shows only the 3 latest);
          it closes and opens with the icon at its top (remembered); on a phone the three-line button opens it as a drawer */}
      {signedIn && chats.length > 0 && panelOpen && (
        <aside className="sticky top-0 z-10 hidden max-h-[100dvh] w-[244px] shrink-0 flex-col self-start border-r border-white/[0.07] bg-black/25 lg:flex" aria-label="Your chats" data-testid="maestro-chats-panel">
          {chatsList(() => setPanel(false), "Close the chats panel", PanelLeftClose)}
        </aside>
      )}
      {signedIn && chats.length > 0 && drawer && (
        <div className="fixed inset-0 z-[120] lg:hidden" role="dialog" aria-label="Your chats" data-testid="maestro-chats-drawer">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-[320px] flex-col border-r border-white/10 bg-[#101213] pt-[env(safe-area-inset-top)]">
            {chatsList(() => setDrawer(false), "Close", X, () => setDrawer(false))}
          </div>
        </div>
      )}
      <div className="relative flex min-w-0 flex-1 flex-col">
      {scaryNext && signedIn && <div className="px-4 pt-3"><ScaryNextCard seriesId={scaryNext} onDismiss={() => setScaryNext(null)} /></div>}
      {scaryStart && signedIn && (
        <div className="mx-auto w-full max-w-[720px] px-4 pt-3" data-testid="maestro-scary-start">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[14.5px] text-white/80">Pick a story and a twist, then press Make. Ask me anything below if you're not sure which one.</p>
            <button type="button" onClick={() => setScaryStart(false)} className="shrink-0 text-[12px] text-white/50 hover:text-white">Close</button>
          </div>
          <ScaryStartCard card={{ scenario: "under-the-bed", twist: "surprise", episodes: 3 }} />
        </div>
      )}
      {reviewRun && signedIn ? <RunReview runId={reviewRun} /> : empty ? (
        <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col px-4 pb-10 pt-3">
          {openers && <div className="-ml-1">{openers}</div>}
          <div className="h-[7vh]" aria-hidden="true" />
          <h1 className="flex items-center justify-center gap-3 text-center text-[30px] font-black tracking-[-0.02em] text-white sm:text-[44px]">
            <img src={MAESTRO_AVATAR} alt="Maestro" width="56" height="56" className="h-11 w-11 rounded-full border border-violet-400/40 object-cover shadow-[0_0_30px_rgba(139,92,246,.35)] sm:h-14 sm:w-14" />{greeting()}{user?.user_metadata?.full_name ? `, ${user.user_metadata.full_name.split(" ")[0]}` : ""}
          </h1>
          <p className="mt-2 text-center text-[15.5px] text-white/80">I'm Maestro. Tell me your idea and I'll plan it, make it and change anything you want.</p>
          {/* (2026-11-29) the free first video: Maestro's first message is already written */}
          {freeAvailable(freeVideo) && (
            <div className="mx-auto mt-5 flex max-w-[760px] items-start gap-3 rounded-2xl border border-lime-300/30 bg-lime-300/[0.07] px-4 py-3" data-testid="free-first-message">
              <img src={MAESTRO_AVATAR} alt="" width="32" height="32" className="h-8 w-8 shrink-0 rounded-full border border-violet-400/40 object-cover" />
              <p className="text-[15px] leading-snug text-white">{FREE_FIRST_MESSAGE}</p>
            </div>
          )}
          <div className="mt-7">{composer}</div>
          <div className="mx-auto mt-4 flex max-w-[760px] flex-wrap justify-center gap-2">
            {signedIn && <Link to={CLAUDE_FIRST_VIDEO_PATH} className="rounded-full border border-lime-300/30 bg-lime-300/[0.08] px-3.5 py-1.5 text-[13px] font-semibold text-lime-100 hover:border-lime-300/60">Make a video with Claude</Link>}
            {STARTS.map((s) => <button key={s.label} type="button" onClick={() => { if (s.text.endsWith(" ")) { setText(s.text); box.current?.focus(); } else send(s.text, s.templateId ?? null); }} className="rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-[13px] font-medium text-white/90 hover:border-lime-300/40">{s.label}</button>)}
          </div>
        </div>
      ) : (
        <>
          <div className="mx-auto flex w-full max-w-[760px] items-center gap-2 px-4 pt-3">
            {openers}
            <p className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-white/85">{chat?.title ?? "Chat"}</p>
            <Link to={MAESTRO_PATH} className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1 text-[12.5px] font-semibold text-white/85 hover:border-white/30"><Plus className="h-3.5 w-3.5" />New chat</Link>
          </div>
          <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-6 px-4 pb-6 pt-4" data-testid="maestro-thread">
            {loading && <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-lime-300" /></div>}
            {messages.map((m) => m.role === "user" ? (
              <div key={m.id} className="flex justify-end" data-role="user">
                <div className="max-w-[85%] rounded-[20px] rounded-br-md bg-white/[0.09] px-4 py-2.5 text-[15.5px] leading-snug text-white">
                  {m.templateId && <div className="mb-1"><TemplateTag id={m.templateId} /></div>}
                  {(() => { const a = m.cards?.find((c) => c?.type === "attached"); return a ? <div className="mb-1 flex flex-wrap gap-1.5 text-[11.5px] font-bold text-lime-200">{a.script && <span className="inline-flex items-center gap-1 rounded-full bg-lime-300/10 px-2 py-0.5"><FileText className="h-3 w-3" />My script · {a.words} words</span>}{a.images?.length > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-lime-300/10 px-2 py-0.5"><ImagePlus className="h-3 w-3" />{a.images.length} picture{a.images.length > 1 ? "s" : ""}</span>}</div> : null; })()}
                  <span className="whitespace-pre-wrap">{m.text}</span>
                  {(() => { const f = m.cards?.find((c) => c?.type === "failed"); return f ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2 text-[12.5px] text-rose-200" data-testid="maestro-failed" role="status">
                      <span>{f.text || "We're having a short outage, try again soon."}</span>
                      <button type="button" disabled={Boolean(sending)} onClick={() => send(m.text, m.templateId ?? null, { retryOf: m.id })} className="inline-flex items-center gap-1 rounded-full bg-lime-300 px-2.5 py-0.5 text-[12px] font-black text-[#11150D] hover:bg-lime-200 disabled:opacity-60" data-testid="maestro-retry"><RotateCcw className="h-3 w-3" />Try again</button>
                    </div>
                  ) : null; })()}
                </div>
              </div>
            ) : <Answer key={m.id} m={m} reveal={m.id === newest} onAsk={(t) => send(t, null)} onShown={toBottom} />)}
            {sending && (
              <>
                <div className="flex justify-end"><div className="max-w-[85%] rounded-[20px] rounded-br-md bg-white/[0.09] px-4 py-2.5 text-[15.5px] text-white">{sending.templateId && <div className="mb-1"><TemplateTag id={sending.templateId} /></div>}{sending.text}</div></div>
                <div className="flex items-center gap-3"><img src={MAESTRO_AVATAR} alt="" width="32" height="32" className="h-8 w-8 rounded-full border border-violet-400/40 object-cover" />
                  <span className="flex gap-1" aria-label="Maestro is thinking">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-lime-300" style={{ animationDelay: `${i * 120}ms` }} />)}</span></div>
              </>
            )}
            <div ref={end} />
          </div>
          {composer}
        </>
      )}
      {signIn && <SignUpOffer where="maestro" returnTo={`${location.pathname}${location.search}`} onClose={() => setSignIn(false)} />}
      </div>
    </div>
  );
}

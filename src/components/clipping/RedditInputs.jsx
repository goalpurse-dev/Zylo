import { useState } from "react";
import { ArrowDown, ArrowUp, FileUp, Link2, Loader2, Mic, Plus, Sparkles, Trash2, X } from "lucide-react";
import { REDDIT_MODES } from "../../data/clipping";
import { REDDIT_ANSWERS_MAX, REDDIT_TITLE_MAX } from "../../../supabase/functions/_shared/clipping/storyClean.js";
import { REDDIT_IDEA_MAX } from "../../../supabase/functions/_shared/clipping/redditWrite.js";
import { clipCall } from "../../lib/clippingApi";

// Reddit Story's prompt bar (owner 2026-12-09): Story / Ask Reddit, a Title (the start card, read out first), the
// story box or an answer list, and three helpers: Import from link (one post, free), Write it for me (one cheap
// Haiku call, free), Use my own voice (an mp3 / wav / m4a; captions come from it, the length follows it).
// round 7: Document Story uses the same bar (kind "doc"): no mode / link import; "Upload PDF / Word" instead.
// (owner 2026-12-09, r8) Import from link is HIDDEN: Reddit blocks the fetch every time. The code stays; turn it back on
// with VITE_CLIP_REDDIT_IMPORT=on in the site env (and a deploy).
export const REDDIT_IMPORT_ON = import.meta.env?.VITE_CLIP_REDDIT_IMPORT === "on";
const field = "w-full rounded-xl border border-white/10 bg-black/25 text-white placeholder:text-white/40 focus:border-lime-300/40 focus:outline-none";
const pill = "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition";

/** rd: { title, body, answers }, setRd(patch); o / set: the clip options; voice: { name, progress } while uploading */
export default function RedditInputs({ kind = "reddit", o, set, rd, setRd, onVoice, voiceUp, onError, needUser, onDoc = null, docBusy = false }) {
  const doc = kind === "doc";
  const ask = !doc && o.redditMode === "ask";
  const [tool, setTool] = useState(null); // "link" | "write" | null
  const [link, setLink] = useState("");
  const [idea, setIdea] = useState("");
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState(null);
  const answers = rd.answers?.length ? rd.answers : [""];
  const setAnswer = (i, v) => setRd({ answers: answers.map((a, k) => (k === i ? v : a)) });
  const move = (i, d) => { const a = [...answers]; [a[i], a[i + d]] = [a[i + d], a[i]]; setRd({ answers: a }); };

  const importLink = async () => {
    if (!needUser()) return;
    setBusy("link"); setNote(null); onError(null);
    try {
      const { post } = await clipCall("reddit_import", { url: link.trim() });
      setRd({ title: post.title, body: post.body ?? "", answers: ask ? (post.answers?.length ? post.answers : [""]) : rd.answers });
      setNote(ask && !post.answers?.length ? "Loaded the question. No answers came with it, so add your own below." : !ask && !post.body ? "Loaded the title. That post has no text, so write the story below." : "Loaded. Edit anything before you make the video.");
      setTool(null); setLink("");
    } catch (e) { onError(e.code === "REDDIT_NSFW" || e.code === "BAD_REDDIT_LINK" ? e.message : "Couldn't load that link, paste the text instead."); }
    finally { setBusy(null); }
  };
  const write = async () => {
    if (!needUser()) return;
    setBusy("write"); setNote(null); onError(null);
    try {
      const r = await clipCall("reddit_write", { idea: idea.trim(), mode: doc ? "doc" : ask ? "ask" : "story", length: o.length });
      setRd({ title: r.title, body: r.body ?? "", answers: ask ? r.answers : rd.answers });
      setNote(`Written for you. Edit anything before you make the video.${r.left != null ? ` (${r.left} more today)` : ""}`);
      setTool(null);
    } catch (e) { onError(e.message); }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-2" data-testid="reddit-inputs">
      <div className="flex flex-wrap items-center gap-2">
        {!doc && <div className="inline-flex rounded-full border border-white/10 bg-black/30 p-0.5" role="group" aria-label="Mode" data-testid="clip-mode">
          {REDDIT_MODES.map((m) => (
            <button key={m.id} type="button" onClick={() => set({ redditMode: m.id })} aria-pressed={o.redditMode === m.id} title={m.hint}
              className={`rounded-full px-3 py-1 text-[12px] font-bold transition ${o.redditMode === m.id ? "bg-lime-300 text-[#11150D]" : "text-white/70 hover:text-white"}`}>{m.label}</button>
          ))}
        </div>}
        {doc && <label className={`${pill} cursor-pointer border-white/15 text-white/80 hover:border-white/30`} data-testid="clip-doc">
          {docBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}Upload PDF / Word
          <input type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onDoc?.(f); }} data-testid="clip-doc-file" />
        </label>}
        {!doc && REDDIT_IMPORT_ON && <button type="button" onClick={() => setTool(tool === "link" ? null : "link")} aria-pressed={tool === "link"} className={`${pill} ${tool === "link" ? "border-lime-300/60 text-lime-200" : "border-white/15 text-white/80 hover:border-white/30"}`} data-testid="reddit-import-open"><Link2 className="h-3.5 w-3.5" />Import from link</button>}
        <button type="button" onClick={() => setTool(tool === "write" ? null : "write")} aria-pressed={tool === "write"} className={`${pill} ${tool === "write" ? "border-lime-300/60 text-lime-200" : "border-white/15 text-white/80 hover:border-white/30"}`} data-testid="reddit-write-open"><Sparkles className="h-3.5 w-3.5" />Write it for me</button>
        <label className={`${pill} cursor-pointer ${o.voiceUpload ? "border-lime-300/60 text-lime-200" : "border-white/15 text-white/80 hover:border-white/30"}`} data-testid="reddit-voice-open">
          {voiceUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />}{voiceUp ? `Uploading ${Math.round((voiceUp.progress ?? 0) * 100)}%` : "Use my own voice"}
          <input type="file" accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onVoice(f); }} data-testid="reddit-voice-file" />
        </label>
      </div>

      {REDDIT_IMPORT_ON && tool === "link" && (
        <div className="flex gap-2">
          <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && link.trim()) importLink(); }} placeholder="Paste a Reddit post link (reddit.com/r/…/comments/…)" className={`${field} px-3 py-2 text-[14px]`} data-testid="reddit-import-url" />
          <button type="button" disabled={!link.trim() || busy === "link"} onClick={importLink} className="shrink-0 rounded-xl bg-white/[0.1] px-3 text-[13px] font-bold text-white hover:bg-white/[0.16] disabled:opacity-50" data-testid="reddit-import-go">{busy === "link" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Load"}</button>
        </div>
      )}
      {tool === "write" && (
        <div className="flex gap-2">
          <input value={idea} maxLength={REDDIT_IDEA_MAX} onChange={(e) => setIdea(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && idea.trim().length >= 3) write(); }} placeholder={doc ? "A short idea, e.g. the con man who sold the Eiffel Tower" : ask ? "A question idea, e.g. weirdest thing a stranger said to you" : "A short idea, e.g. my roommate labels every egg in the fridge"} className={`${field} px-3 py-2 text-[14px]`} data-testid="reddit-write-idea" />
          <button type="button" disabled={idea.trim().length < 3 || busy === "write"} onClick={write} className="shrink-0 rounded-xl bg-lime-300 px-3 text-[13px] font-bold text-[#11150D] hover:bg-lime-200 disabled:opacity-50" data-testid="reddit-write-go">{busy === "write" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Write"}</button>
        </div>
      )}
      {note && <p className="px-1 text-[12px] text-lime-200/85">{note}</p>}

      <div className="relative">
        <input value={rd.title} maxLength={REDDIT_TITLE_MAX} onChange={(e) => setRd({ title: e.target.value })} placeholder={doc ? "Title (the start card, read out first), e.g. The man who sold the Eiffel Tower" : ask ? "Your question (the start card), e.g. What's a small thing that instantly makes you trust someone?" : "Title (the start card, read out first), e.g. AITA for skipping my sister's wedding?"}
          className={`${field} py-2.5 pl-3 pr-16 text-[15px] font-semibold`} aria-label="Title" data-testid="reddit-title" />
        <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] tabular-nums ${rd.title.length > REDDIT_TITLE_MAX - 10 ? "text-amber-300" : "text-white/40"}`}>{rd.title.length}/{REDDIT_TITLE_MAX}</span>
      </div>

      {o.voiceUpload ? (
        <div className="flex items-center gap-2 rounded-xl border border-lime-300/30 bg-lime-300/[0.06] px-3 py-2 text-[13px] text-white/85" data-testid="reddit-voice-row">
          <Mic className="h-4 w-4 text-lime-300" />
          <span className="min-w-0 flex-1 truncate">Your voice: {o.voiceName ?? "voiceover"}{o.voiceSeconds ? ` · ${Math.round(o.voiceSeconds)} s` : ""}. Captions come from it; the video is as long as it.</span>
          <button type="button" onClick={() => set({ voiceUpload: null, voiceName: null, voiceSeconds: null })} className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Remove my voice"><X className="h-4 w-4" /></button>
        </div>
      ) : ask ? (
        <div className="space-y-1.5" data-testid="reddit-answers">
          {answers.map((a, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <span className="mt-2 w-5 shrink-0 text-right text-[13px] font-bold text-white/45">{i + 1}.</span>
              <textarea value={a} rows={2} maxLength={800} onChange={(e) => setAnswer(i, e.target.value)} placeholder={i === 0 ? "The first answer" : "Another answer"} className={`${field} min-h-[52px] resize-y p-2 text-[14px] leading-5`} data-testid={`reddit-answer-${i}`} />
              <div className="flex shrink-0 flex-col">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-0.5 text-white/55 hover:text-white disabled:opacity-25" aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                <button type="button" disabled={i === answers.length - 1} onClick={() => move(i, 1)} className="rounded p-0.5 text-white/55 hover:text-white disabled:opacity-25" aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                <button type="button" disabled={answers.length === 1} onClick={() => setRd({ answers: answers.filter((_, k) => k !== i) })} className="rounded p-0.5 text-white/55 hover:text-rose-300 disabled:opacity-25" aria-label="Remove answer"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          ))}
          {answers.length < REDDIT_ANSWERS_MAX && (
            <button type="button" onClick={() => setRd({ answers: [...answers, ""] })} className="ml-6 inline-flex items-center gap-1 text-[12px] font-semibold text-lime-200 hover:text-lime-100" data-testid="reddit-answer-add"><Plus className="h-3.5 w-3.5" />Add an answer</button>
          )}
        </div>
      ) : (
        <textarea value={rd.body} rows={5} maxLength={6000} onChange={(e) => setRd({ body: e.target.value })} placeholder={doc ? "Your text. Paste it here or upload a PDF / Word file. Links and markdown are taken out before the voice reads it." : "The story. Paste it or write it here. EDIT / TL;DR lines, links and markdown are taken out before the voice reads it."}
          className={`${field} min-h-[120px] resize-y p-3 text-[15px] leading-6`} data-testid="clip-story" />
      )}
    </div>
  );
}

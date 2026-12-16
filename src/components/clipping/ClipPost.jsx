// READY TO POST (owner 2026-12-11): the "finish" step. The editor's Continue (and every click on a finished video: Your
// projects, Your videos, Library) lands here: the finished video playing big on one side, and on the other the posting
// texts, filled in by one free AI call (clipping-api post_texts, 25 per account per day) and editable, each with Copy:
//   YouTube Shorts: title (max 100) + description · TikTok: caption · Instagram Reels: caption
// Download (free: the finished file as it is, watermark rules already applied when it was made), Save (keeps the texts
// with the video, back to the Clipping page), Edit video (back to the editor).
// /create/clipping?find=<jobId>&post=<clipId>[&x=<exportJobId>]   (x = the edited export to show and download)
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ChevronLeft, Copy, Download, Loader2, Pencil, Save } from "lucide-react";
import { clipCall, friendly } from "../../lib/clippingApi";
import { useFind } from "../../lib/clippingFinds";
import { saveMediaToDevice } from "../../lib/downloadMedia";
import { POST_LIMITS } from "../../../supabase/functions/_shared/clipping/postTexts.js";
import { ErrorLine, Glow, Panel, Primary } from "./ui";

const FIELDS = [
  { id: "youtube", name: "YouTube Shorts", dot: "#FF4D4D", parts: [{ k: "title", label: "Title", max: POST_LIMITS.youtubeTitle, rows: 2 }, { k: "description", label: "Description", max: POST_LIMITS.youtubeDescription, rows: 5 }] },
  { id: "tiktok", name: "TikTok", dot: "#25F4EE", parts: [{ k: "caption", label: "Caption", max: POST_LIMITS.tiktok, rows: 4 }] },
  { id: "instagram", name: "Instagram Reels", dot: "#E1306C", parts: [{ k: "caption", label: "Caption", max: POST_LIMITS.instagram, rows: 5 }] },
];
const fileName = (t) => `${String(t || "zyvo-video").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "zyvo-video"}.mp4`;

export default function ClipPost({ findId, clipId, exportId = null }) {
  const navigate = useNavigate();
  const { job, error } = useFind(findId);
  const clip = useMemo(() => job?.result?.clips?.find((c) => c.id === clipId) ?? null, [job, clipId]);
  const [exportUrl, setExportUrl] = useState(null);
  const [texts, setTexts] = useState(null);
  const [source, setSource] = useState(null);
  const [textErr, setTextErr] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const asked = useRef(false);

  useEffect(() => { document.title = "Ready to post | Zyvo"; }, []);
  // the edited export (when there is one): its own finished file
  useEffect(() => {
    if (!exportId) return;
    clipCall("status", { id: exportId }).then(({ job: x }) => { if (x?.kind === "export" && x.status === "done" && x.video_url) setExportUrl(x.video_url); }).catch(() => {});
  }, [exportId]);
  // the texts: the saved ones, or written once by the server (free)
  useEffect(() => {
    if (!clip || asked.current) return;
    asked.current = true;
    clipCall("post_texts", { findId, clipId })
      .then((r) => { setTexts(r.texts); setSource(r.source ?? null); })
      .catch((e) => setTextErr(friendly(e.code ?? e.message, e.message)));
  }, [clip, findId, clipId]);

  const title = job?.kind === "render" ? job?.result?.title || clip?.title : clip?.title;
  const video = exportUrl ?? clip?.video_url ?? job?.video_url ?? null;
  const set = (id, k, v) => setTexts((t) => ({ ...t, [id]: { ...(t?.[id] ?? {}), [k]: v } }));
  const editPath = `?find=${findId}&edit=${clipId}`;

  const save = async () => {
    setSaving(true); setSaveErr(null);
    try { await clipCall("post_save", { findId, clipId, texts }); navigate("/create/clipping"); }
    catch (e) { setSaveErr(friendly(e.code ?? e.message, e.message)); setSaving(false); }
  };
  const download = async () => {
    if (!video) return;
    setDownloading(true);
    try { await saveMediaToDevice({ url: video, filename: fileName(title), title: title ?? "Zyvo video" }); }
    catch { window.open(video, "_blank"); }
    finally { setDownloading(false); }
  };

  if (error || (job && !clip)) {
    return (
      <div className="grid min-h-[60vh] place-items-center px-4 text-center">
        <div><ErrorLine>{error ?? "We couldn't find this video."}</ErrorLine><Link to="/create/clipping" className="mt-4 inline-block text-[14px] text-white/70 underline">Back to Clipping</Link></div>
      </div>
    );
  }
  if (!clip) return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-7 w-7 animate-spin text-[#BEF25E]" aria-label="Loading" /></div>;

  const actions = (
    <div className="grid grid-cols-3 gap-2 lg:flex lg:flex-wrap lg:items-center">
      <button type="button" onClick={() => navigate(editPath)} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[14px] bg-white/[0.08] px-2 text-[13px] sm:text-[14px] lg:gap-2 lg:px-4 font-medium text-white hover:bg-white/[0.14]" data-testid="clip-post-edit"><Pencil className="h-4 w-4" /><span className="sm:hidden">Edit</span><span className="hidden sm:inline">Edit video</span></button>
      <button type="button" onClick={save} disabled={!texts || saving} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[14px] bg-white px-2 text-[13px] sm:text-[14px] lg:gap-2 lg:px-4 font-medium text-black hover:bg-white/90 disabled:opacity-50" data-testid="clip-post-save">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save</button>
      <Primary onClick={download} disabled={!video} busy={downloading} icon={Download} className="!h-11 !rounded-[14px] !px-2 !text-[13px] sm:!text-[14px] lg:!px-5" data-testid="clip-post-download">Download</Primary>
    </div>
  );

  return (
    <div className="relative mx-auto w-full max-w-[1280px] px-4 pb-28 pt-4 sm:px-6 lg:pb-10" data-testid="clip-post">
      <Glow className="opacity-60" />
      <div className="relative z-10 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link to="/create/clipping" aria-label="Back to Clipping" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/[0.08] hover:text-white"><ChevronLeft className="h-5 w-5" /></Link>
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold leading-tight text-white sm:text-[26px]">Ready to post</h1>
            <p className="truncate text-[13px] text-white/50">{title}</p>
          </div>
        </div>
        <div className="hidden lg:block">{actions}</div>
      </div>

      <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-8">
        {/* the video, big: a fixed width (fits the screen's height on a laptop), the texts take the rest */}
        <div className="mx-auto w-[clamp(170px,calc((100dvh-350px)*0.5625),340px)] shrink-0 lg:sticky lg:top-4 lg:mx-0 lg:w-[clamp(260px,calc((100dvh-200px)*0.5625),440px)]">
          <div className="aspect-[9/16] w-full overflow-hidden rounded-[22px] bg-black ring-1 ring-white/10">
            {video ? <video key={video} src={video} poster={clip.thumb_url ?? undefined} controls autoPlay muted playsInline loop className="h-full w-full object-contain" data-testid="clip-post-video" />
              : <div className="grid h-full place-items-center"><Loader2 className="h-6 w-6 animate-spin text-white/50" /></div>}
          </div>
        </div>
        <div className="lg:hidden">{actions}</div>

        {/* the texts */}
        <div className="min-w-0 flex-1 space-y-3">
          {source === "basic" && <p className="rounded-[14px] bg-white/[0.05] px-4 py-2.5 text-[13px] text-white/60">Simple texts to start from. Edit them to fit your post.</p>}
          {textErr && <ErrorLine>{textErr}</ErrorLine>}
          {FIELDS.map((f) => (
            <Panel key={f.id} className="!rounded-[20px] p-4" data-testid={`clip-post-${f.id}`}>
              <p className="mb-2 flex items-center gap-2 text-[15px] font-semibold text-white"><span className="h-2.5 w-2.5 rounded-full" style={{ background: f.dot }} />{f.name}</p>
              {f.parts.map((p) => <TextField key={p.k} label={p.label} max={p.max} rows={p.rows} value={texts?.[f.id]?.[p.k]} loading={!texts && !textErr} onChange={(v) => set(f.id, p.k, v)} testid={`clip-post-${f.id}-${p.k}`} />)}
            </Panel>
          ))}
          <ErrorLine>{saveErr}</ErrorLine>
        </div>
      </div>
    </div>
  );
}

function TextField({ label, max, rows, value, loading, onChange, testid }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value ?? ""); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* blocked: the text is still there to select */ }
  };
  const n = (value ?? "").length;
  return (
    <div className="mt-2 first:mt-0">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[12px] font-medium text-white/55">{label}</span>
        <button type="button" onClick={copy} disabled={loading || !value} className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-1 text-[12px] font-medium text-white/85 hover:bg-white/[0.14] disabled:opacity-40" data-testid={`${testid}-copy`}>
          {copied ? <><Check className="h-3.5 w-3.5 text-[#BEF25E]" />Copied</> : <><Copy className="h-3.5 w-3.5" />Copy</>}
        </button>
      </div>
      {loading ? (
        <div className="flex items-center gap-2 rounded-[12px] bg-black/30 px-3 py-3 text-[13px] text-white/45" style={{ minHeight: rows * 20 + 24 }}><Loader2 className="h-4 w-4 animate-spin" />Writing it for you…</div>
      ) : (
        <textarea value={value ?? ""} onChange={(e) => onChange(e.target.value.slice(0, max))} rows={rows} maxLength={max}
          className="w-full resize-y rounded-[12px] border border-white/10 bg-black/30 px-3 py-2.5 text-[14px] leading-[20px] text-white outline-none focus:border-[#BEF25E]/60" data-testid={testid} />
      )}
      <p className={`mt-0.5 text-right text-[11px] tabular-nums ${n >= max ? "text-amber-300" : "text-white/35"}`}>{n}/{max}</p>
    </div>
  );
}

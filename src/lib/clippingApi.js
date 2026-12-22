// CLIPPING STUDIO API (owner 2026-12-07, owner-only). Local test mode (npm run dev:local) talks to the laptop's own
// renderer (scripts/clipping/localServer.mjs: files on the laptop, no credits); otherwise the clipping-api function
// (Fly per-job worker). Same actions both ways: access, price, analyze, render, status, list, doctext (+ upload).
import { supabase } from "./supabaseClient";
import { noteCreditsShort } from "./siteEvents";
import { LOCAL_TEST, LOCAL_URLS } from "./localTest";
import { STUDIO_V2_MOCK } from "./studioV2";

// the laptop's renderer: local test mode, or ?mock=1 on localhost (dev builds only; never in production)
export const LOCAL = LOCAL_TEST || STUDIO_V2_MOCK;
import { CLIP_AUDIO, CLIP_DOC_TYPES, CLIP_MEDIA, CLIP_UPLOAD } from "../data/clipping";

const MESSAGES = {
  NO_UPLOAD: "We couldn't find your upload. Please add the file again.",
  NO_FACECAM_BOX: "Draw the box around your webcam first.",
  STORY_TOO_SHORT: "Write a little more: the story needs at least a sentence.",
  ONE_AT_A_TIME: "One video at a time: wait for the one that's being made.",
  FILE_TOO_BIG: "That file is too big (up to 1 GB).",
  TOO_LONG: "That video is too long (up to 30 minutes).",
  BAD_FILE_TYPE: "That file type isn't supported. Use mp4, mov or webm (or PDF, Word or text for stories).",
  BUSY_TRY_LATER: "We're busy right now, try again in a little while.",
  NO_GAMEPLAY: "No gameplay clips are set up yet.",
  NOT_FOUND: "Clipping Studio isn't open for your account yet.",
  UNKNOWN_TEMPLATE: "Pick a Clipping template first.",
  YOUTUBE_NOT_SUPPORTED: "YouTube links aren't supported. Upload the video, or use a Twitch, Kick, Google Drive or Dropbox link.",
  YOUTUBE_BLOCKED: "YouTube didn't let us download this video (this happens with some videos). Nothing was charged. Upload the video file instead and it works the same way.",
  RIGHTS_REQUIRED: "Tick the box to confirm you own this video or have permission to clip it.",
  BAD_LINK: "That link doesn't work here. Use a YouTube video, a Twitch or Kick VOD, or a Google Drive / Dropbox file link.",
  LINK_UNREADABLE: "We couldn't open that link. Check it's public (anyone with the link can view) and try again.",
  RANGE_TOO_SHORT: "Search at least 1 minute of the video.",
  NO_CLIPS_FOUND: "We couldn't find strong moments in that part. Try a longer part or a different prompt (nothing was charged).",
  NO_SPEECH_FOUND: "We couldn't hear any talking in that part, so there was nothing to clip (nothing was charged).",
  FREE_TRY_TAKEN: "Your free search is used up. Pick a plan to find more clips.",
  CLIP_TOO_SHORT: "Keep at least 3 seconds in the clip.",
  CLIP_TOO_LONG: "That is too long to export (clips up to 90 seconds, story videos up to 5 minutes). Trim it a little.",
  NO_CLIP: "We couldn't find that clip. Open the folder again.",
  // Reddit Story inputs (round 6)
  REDDIT_LINK_FAILED: "Couldn't load that link, paste the text instead.",
  BAD_REDDIT_LINK: "That isn't a Reddit post link. Paste the text instead.",
  REDDIT_NSFW: "That post is marked 18+, so we can't use it. Paste a different story.",
  BAD_IDEA: "Type a short idea first (a few words is enough).",
  WRITE_FAILED: "We couldn't write that one. Try a different idea, or write it yourself.",
  WRITE_REFUSED: "We can't write a story about that. Try a different idea.",
  WRITE_LIMIT: "That's all the stories we can write for you today. Write or paste one yourself.",
  SHORTEN_FAILED: "We couldn't shorten that one. Cut it down a little yourself, or pick a longer length.",
  SHORTEN_LIMIT: "That's all the shortening we can do for you today. Cut it down yourself, or pick a longer length.",
  BAD_STORY: "Write a little more first: the story needs at least a sentence.",
  NO_VOICE_UPLOAD: "We couldn't find your voiceover. Please add the file again.",
  NO_SPEECH_IN_VOICE: "We couldn't hear any talking in your voiceover.",
};
export const friendly = (code, fallback) => MESSAGES[code] ?? (fallback && !/^[A-Z_]+$/.test(fallback) ? fallback : "Something went wrong on our side, try again.");

function problem(code, extra = {}) {
  const e = new Error(friendly(code, extra.message));
  e.code = code; Object.assign(e, extra);
  return e;
}

// local test only (round 7): ?mockuser=new | paid pretends to be a never-paid / paying account (kept for the tab), so
// the laptop renderer counts credits and adds the never-paid badge like the live server
const mockUser = () => {
  if (!LOCAL || typeof window === "undefined") return null;
  try {
    const q = new URLSearchParams(window.location.search).get("mockuser");
    if (q === "new" || q === "paid") sessionStorage.setItem("zyvo:clip-mockuser", q);
    if (q === "off") sessionStorage.removeItem("zyvo:clip-mockuser");
    return sessionStorage.getItem("zyvo:clip-mockuser");
  } catch { return null; }
};

/** one action -> its answer; errors carry { code, message, buy } */
export async function clipCall(action, body = {}) {
  if (LOCAL) {
    let r;
    try { r = await fetch(`${LOCAL_URLS.clipping}/api`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body, mockUser: mockUser() }) }); }
    catch { throw problem("LOCAL_DOWN", { message: "The local Clipping renderer isn't running (npm run dev:local starts it on 127.0.0.1:8803)." }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw problem(j.code ?? j.error ?? "SERVER", { message: j.error, buy: j.buy_url ?? null, price: j.price, balance: j.balance });
    return j;
  }
  const { data, error } = await supabase.functions.invoke("clipping-api", { body: { action, ...body } });
  if (error) {
    let j = null;
    try { j = await error.context?.json?.(); } catch { /* no body */ }
    const code = j?.code ?? j?.error ?? (error.context?.status === 404 ? "NOT_FOUND" : "SERVER");
    if (code === "INSUFFICIENT_CREDITS") noteCreditsShort("clipping", j?.price); // credits ran out (tracking)
    throw problem(code, { message: j?.error, buy: j?.buy_url ?? (code === "INSUFFICIENT_CREDITS" ? "/billing" : null), price: j?.price, balance: j?.balance });
  }
  return data;
}

/** the length of a video file in the browser (null if the browser can't read it) */
export function videoSeconds(file) {
  return new Promise((ok) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (s) => { URL.revokeObjectURL(url); ok(s); };
    v.preload = "metadata";
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}

const IMAGE_RULE = { exts: CLIP_MEDIA.imageExts, maxBytes: CLIP_MEDIA.maxImageBytes };
/** checks a file before upload: kind "video" | "doc" | "media" (picture) | "audio" (voiceover) | "any" (picture or video); throws when wrong */
export function checkFile(file, kind) {
  const ext = String(file.name.split(".").pop() ?? "").toLowerCase();
  const rule = kind === "video" ? CLIP_UPLOAD : kind === "media" ? IMAGE_RULE : kind === "audio" ? CLIP_AUDIO : kind === "any" ? (IMAGE_RULE.exts.includes(ext) ? IMAGE_RULE : CLIP_UPLOAD) : CLIP_DOC_TYPES;
  if (!rule.exts.includes(ext)) throw problem("BAD_FILE_TYPE");
  if (file.size > rule.maxBytes) throw problem("FILE_TOO_BIG");
  return ext;
}

/** the length of an audio file in the browser (null if the browser can't read it) */
export function audioSeconds(file) {
  return new Promise((ok) => {
    const a = document.createElement("audio");
    const url = URL.createObjectURL(file);
    const done = (s) => { URL.revokeObjectURL(url); ok(s); };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : null);
    a.onerror = () => done(null);
    a.src = url;
  });
}

/** uploads a file with progress (0..1) -> { uploadId, path } (path: for editor media: logo, b-roll, intro, outro) */
export function uploadClipFile(file, onProgress = () => {}) {
  const put = (url, method, headers = {}) => new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open(method, url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText || "{}"); } catch { /* none */ } return x.status < 300 ? ok(j) : no(problem(j.code ?? j.error ?? (x.status === 413 ? "FILE_TOO_BIG" : "SERVER"))); };
    x.onerror = () => no(problem("UPLOAD_FAILED", { message: "The upload stopped. Check your connection and try again." }));
    x.send(file);
  });
  if (LOCAL) return put(`${LOCAL_URLS.clipping}/upload?name=${encodeURIComponent(file.name)}`, "POST");
  return (async () => {
    const u = await clipCall("upload_url", { name: file.name, size: file.size, type: file.type });
    // (2026-12-16) new uploads go straight to R2 (presigned PUT; only content-type, so the bucket's CORS rule stays small)
    await put(u.signedUrl, "PUT", u.store === "r2" ? { "content-type": file.type || "application/octet-stream" } : { "content-type": file.type || "application/octet-stream", "x-upsert": "false" });
    return { uploadId: u.uploadId, path: u.path };
  })();
}

export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

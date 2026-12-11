// Clipping Studio (owner 2026-12-07, UI round 2): small shared state for the studio screens, all on the device.
//   BRAND KITS   logo + corner, intro, outro and caption style, saved once and applied to every clip (localStorage per user)
//   TOUR         the first-visit tips (drop a link -> pick a template -> Create -> edit -> export), once per user; "?" replays
//   HANDOFF      the file / link typed on the studio home, carried to the generate page
//   DEMOS        ready-made story videos (public/clipping/showcase/demos.json, from the showcase registry) that open in the
//                editor for free
//   RECIPES      the templates on the studio home; useRecipes() hides the streamer ones unless CLIPPING_STREAMER_ACCESS
//                lets this account in (round 7: the launch is Reddit Story + Document Story only)
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "../context/AuthContext";
import { useClippingAccess } from "./clippingAccess";
import { SHOWCASE_DEMOS_URL, showcaseFiles, showcaseVideos } from "../../supabase/functions/_shared/clipping/showcase.js";
import { GAMEPLAY } from "../data/clipping";

// a demo project's media come from the showcase (the bucket live, the laptop copies in a dev build)
const withMedia = (d) => {
  if (!d?.showcase) return d;
  const f = showcaseFiles(d.showcase);
  return { ...d, result: { ...d.result, clips: (d.result?.clips ?? []).map((c) => ({ ...c, video_url: f.web, thumb_url: f.poster, source_url: f.source })) } };
};

const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) ?? "null"); return v ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } };
const nid = () => Math.random().toString(36).slice(2, 10);
const useUid = () => { const { user } = useAuth() ?? {}; return user?.id ?? "guest"; };

// a tiny store so every screen re-renders when kits or tips change
const subs = new Set();
let version = 0;
const bump = () => { version++; subs.forEach((f) => f()); };
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
const useVersion = () => useSyncExternalStore(subscribe, () => version, () => 0);

// ------------------------------------------------------------------ BRAND KITS
 
export const KIT_CAPTIONS = Object.freeze({ style: "yellow", size: 1, position: "bottom", keywordColor: "#BEF25E", emojis: false });
export const emptyKit = () => ({ id: nid(), name: "My brand", logo: null, corner: "tr", intro: null, outro: null, captions: { ...KIT_CAPTIONS } });

export function useBrandKits() {
  useVersion();
  const uid = useUid();
  const key = `zyvo:clip-brandkits:${uid}`, defKey = `zyvo:clip-brandkit-default:${uid}`;
  const kits = read(key, []);
  const defaultId = read(defKey, null);
  const save = useCallback((kit) => { const all = read(key, []); const i = all.findIndex((k) => k.id === kit.id); if (i >= 0) all[i] = kit; else all.push(kit); write(key, all); if (!read(defKey, null)) write(defKey, kit.id); bump(); }, [key, defKey]);
  const remove = useCallback((id) => { write(key, read(key, []).filter((k) => k.id !== id)); if (read(defKey, null) === id) write(defKey, null); bump(); }, [key, defKey]);
  const setDefault = useCallback((id) => { write(defKey, id); bump(); }, [defKey]);
  return { kits, defaultId, kit: (id) => kits.find((k) => k.id === id) ?? null, save, remove, setDefault };
}

/** which kit a search (folder) was made with: the editor applies it to that folder's clips */
export const kitForFind = (findId) => read(`zyvo:clip-find-kit:${findId}`, null);
export const setKitForFind = (findId, kitId) => { if (findId) write(`zyvo:clip-find-kit:${findId}`, kitId ?? null); };

/** the spec with the kit's logo, intro, outro and caption look (the clip's own words and keywords stay) */
export function applyKit(spec, kit) {
  if (!kit) return spec;
  return {
    ...spec,
    logo: kit.logo?.path ? { path: kit.logo.path, corner: kit.corner ?? "tr" } : spec.logo,
    intro: kit.intro?.path ? { path: kit.intro.path } : spec.intro,
    outro: kit.outro?.path ? { path: kit.outro.path } : spec.outro,
    captions: { ...spec.captions, ...(kit.captions ?? {}), keywords: spec.captions.keywords, lang: spec.captions.lang, on: true },
  };
}
/**
 * (r8) a kit as a story video's `brand` option (Reddit / Document Story renders): the logo's upload id, its corner, and the
 * caption size, position and colour (the caption style goes in captionStyle). null = no kit.
 */
export function kitBrand(kit) {
  if (!kit) return null;
  const uuid = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
  const logoUpload = kit.logo ? kit.logo.uploadId ?? uuid.exec(String(kit.logo.path ?? ""))?.[1] ?? null : null;
  const c = kit.captions ?? KIT_CAPTIONS;
  return { logoUpload, corner: kit.corner ?? "tr", scale: Number(c.size) || 1, position: c.position ?? "bottom", accent: c.keywordColor ?? null };
}
/** preview urls of a kit's files (logo picture saved as a small data url; videos have no device preview) */
export const kitMedia = (kit) => (kit?.logo?.path && kit.logo.thumb ? { [kit.logo.path]: kit.logo.thumb } : {});

/** a picture file -> a small data url (for the kit's logo preview, kept on the device) */
export function imageThumb(file, max = 256) {
  return new Promise((ok) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ok(null); };
    img.src = url;
  });
}

// ------------------------------------------------------------------ TOUR
 
export const TOUR = Object.freeze([
  { id: "link", title: "Drop your stream here", text: "Paste a YouTube, Twitch, Kick, Google Drive or Dropbox link, or upload a video file." },
  { id: "template", title: "Pick a template", text: "Find best moments turns a long stream into ranked clips. The others make one video from a clip or a story." },
  { id: "create", title: "Check the cost, then Create", text: "Every line of the price is here before you start. Nothing is charged until you press Create." },
  { id: "edit", title: "Open a clip in the editor", text: "Your clips arrive best first. Press Edit on any clip to change words, layout, captions and more." },
  { id: "export", title: "Continue when it looks right", text: "What you see in the preview is what you get, in 1080p. Continue takes you to Ready to post: download it and copy your captions." },
]);
// stories only (no streamer templates; owner 2026-12-09: every tip talks about stories, never streams)
const TOUR_STORIES = Object.freeze([
  { id: "template", title: "Pick a story template", text: "Reddit Story reads a post over gameplay. Document Story reads your text or a PDF / Word file. Tap one to start." },
  { id: "story", title: "Write or paste your story here", text: "Add a title and your story, or press Write it for me and type a one-line idea. Too long for the length? We help you fit it." },
  { id: "create", title: "Check the cost, then Create", text: "Every line of the price is here before you start. Nothing is charged until you press Create." },
  { id: "edit", title: "Watch it being made", text: "Your video is made right here, then it opens in the editor: change words and captions, or download it free." },
  { id: "export", title: "Continue when it looks right", text: "Happy with it? Continue takes you to Ready to post: download it free and copy captions for YouTube, TikTok and Instagram. After an edit, Continue makes the new version first." },
]);
/** one tip: shows while it is not done and the tips before it (on this screen) are done */
export function useTour(id, after = []) {
  useVersion();
  const uid = useUid();
  const { streamers } = useClippingAccess();
  const steps = streamers ? TOUR : TOUR_STORIES;
  const key = `zyvo:clip-tour:${uid}`;
  const done = read(key, []);
  const i = steps.findIndex((s) => s.id === id);
  const show = i >= 0 && !done.includes(id) && after.filter((a) => steps.some((s) => s.id === a)).every((a) => done.includes(a));
  const finish = useCallback(() => { const d = read(key, []); if (!d.includes(id)) write(key, [...d, id]); bump(); }, [key, id]);
  return { show, finish, step: i + 1, of: steps.length, ...(steps[i] ?? {}) };
}
/** the "?" button: show every tip again */
export function useTourReplay() {
  const uid = useUid();
  return useCallback(() => { write(`zyvo:clip-tour:${uid}`, []); bump(); }, [uid]);
}

// ------------------------------------------------------------------ HANDOFF (home -> generate)
let pending = null;
/** { file } or { url } chosen on the home screen */
export const setPendingSource = (p) => { pending = p; };
export const takePendingSource = () => { const p = pending; pending = null; return p; };

// ------------------------------------------------------------------ DEMOS
let demoCache = null;
export function useDemos() {
  const [demos, setDemos] = useState(demoCache);
  useEffect(() => {
    if (demoCache) return undefined;
    let dead = false;
    fetch(SHOWCASE_DEMOS_URL).then((r) => (r.ok ? r.json() : [])).then((d) => { demoCache = Array.isArray(d) ? d.map(withMedia) : []; if (!dead) setDemos(demoCache); }).catch(() => { if (!dead) setDemos([]); });
    return () => { dead = true; };
  }, []);
  return demos;
}

// ------------------------------------------------------------------ TEMPLATES ("recipes" on the studio home)
// find = the AI clip finder; the others are the Clipping templates (ClippingPanel makes them)
 
const show = (id) => showcaseVideos(id)[0] ?? null;
// (r8) the streamer templates have no showcase yet (owner-only): their card plays one of our gameplay loops
const loop = (id) => GAMEPLAY.find((g) => g.id === id) ?? GAMEPLAY[0];
export const RECIPES = Object.freeze([
  { id: "find", name: "Find best moments", line: "A long stream in, ranked clips out.", badge: "AI", art: null, thumb: loop("city-runner").thumb, preview: loop("city-runner").preview, kind: "find", about: "We listen to the whole video, find the moments people will watch, and turn each one into a captioned 9:16 clip with a virality score." },
  { id: "clipping-cutout", name: "Streamer Cutout", line: "You, cut out over gameplay.", badge: null, art: "/clipping/posters/streamer-cutout.svg", preview: loop("first-person-parkour").preview, kind: "streamer", about: "Your webcam with the background removed, over full-screen gameplay, with captions." },
  { id: "clipping-split", name: "Streamer Split", line: "Facecam on top, the game below.", badge: null, art: "/clipping/posters/streamer-split.svg", preview: loop("lava-cave-parkour").preview, kind: "streamer", about: "Your stream on top, gameplay below, with captions." },
  { id: "clipping-reddit", name: "Reddit Story", line: "A post read out over gameplay.", badge: null, art: show("clipping-reddit")?.poster, preview: show("clipping-reddit")?.src, kind: "story", about: "A Reddit-style post card on top, gameplay below, read by a free AI voice, with captions." },
  { id: "clipping-document", name: "Document Story", line: "Your text or file, read out over gameplay.", badge: null, art: show("clipping-document")?.poster, preview: show("clipping-document")?.src, kind: "story", about: "Your pasted text or PDF / Word file is read out: as a scrolling page over gameplay, or full screen with big captions." },
]);
export const recipeById = (id, list = RECIPES) => list.find((r) => r.id === id) ?? list[0];
/** the templates this account sees: the story ones always; the streamer ones (and the finder) usable only on the streamer
 *  switch, otherwise listed with soon: true (owner 2026-12-09: greyed "Coming soon" cards, ComingSoon.jsx) */
export function useRecipes() {
  const { streamers } = useClippingAccess();
  return useMemo(() => (streamers ? RECIPES : RECIPES.map((r) => (r.kind === "story" ? r : { ...r, soon: true }))), [streamers]);
}

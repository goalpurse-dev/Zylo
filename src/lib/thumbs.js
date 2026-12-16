// SMALL WEBP THUMBNAILS ON THE SITE (owner 2026-12-16): lists and cards show "<file>.thumb.webp" (480 px, made once:
// supabase/functions/_shared/webpThumb/core.js) instead of the multi-MB original. Files made before the thumbnails
// existed have none: installThumbFallback() swaps any <img> whose thumbnail fails back to the original, page-wide,
// so no component needs its own onError. Full-size views (the editor preview, downloads, renders) keep the original.
import { THUMB_SUFFIX, wantsThumb } from "../../supabase/functions/_shared/webpThumb/core.js";

const PUBLIC = "/storage/v1/object/public/";

/** the thumbnail URL for a public Supabase URL of an Image Gen output or a Long Form scene; any other URL as it is */
export function thumbUrl(url) {
  if (!url || typeof url !== "string") return url;
  const at = url.indexOf(PUBLIC);
  if (at < 0) return url;
  const q = url.search(/[?#]/);
  const base = q < 0 ? url : url.slice(0, q), rest = q < 0 ? "" : url.slice(q);
  const [bucket, ...parts] = base.slice(at + PUBLIC.length).split("/");
  return wantsThumb(bucket, decodeURIComponent(parts.join("/"))) ? `${base}${THUMB_SUFFIX}${rest}` : url;
}

/** the original URL for a thumbnail URL (or the URL itself) */
export const originalOf = (url) => (typeof url === "string" ? url.replace(/\.thumb\.webp(?=$|[?#])/, "") : url);

let installed = false;
/** once, at start: an <img> whose thumbnail is missing loads the original instead (capture: image errors don't bubble) */
export function installThumbFallback() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    const src = img.currentSrc || img.src;
    if (!src || !src.includes(THUMB_SUFFIX)) return;
    img.srcset = "";
    img.src = originalOf(src);
  }, true);
}

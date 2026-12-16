// SMALL WEBP THUMBNAILS, MADE ONCE (owner 2026-12-16, storage + egress): Image Gen outputs and Long Form scenes get a
// 480 px WebP next to the original, "<path>.thumb.webp" (a ~5.6 MB Runware PNG -> ~25 KB). Lists and cards show the
// thumbnail; the editor's full-size preview, downloads and renders keep using the original. No Supabase image
// transforms (billed per image).
//   site:     src/lib/thumbs.js (thumbUrl + one fallback: a missing thumbnail loads the original)
//   creation: webpThumb/deno.ts putWebpThumb (runware-image, render-long-form-scene); never fails the job
//   backfill: scripts/storage/webpThumbs.mjs (old files, ffmpeg on the laptop)
//   cleanup:  storageCleanup/rules.js deletes a thumbnail with the same rule (and age) as its original
export const THUMB_SUFFIX = ".thumb.webp";
export const THUMB_WIDTH = 480;
export const THUMB_QUALITY = 75;

/** the thumbnail's storage path for an original's path */
export const thumbPath = (path) => `${path}${THUMB_SUFFIX}`;

/** which originals get one: generated/runware/images/* and generated/long-form/scenes/* (png / jpg / webp) */
export const wantsThumb = (bucket, path) =>
  bucket === "generated" && /^(?:runware\/images|long-form\/scenes)\/.+\.(?:png|jpe?g|webp)$/i.test(path) && !path.endsWith(THUMB_SUFFIX);

/**
 * bytes of a PNG / JPEG / WebP -> bytes of a WebP at most THUMB_WIDTH wide (never upscaled).
 * codecs: { decode(bytes, mime) -> ImageData, resize(img, {width, height}) -> ImageData, encodeWebp(img, {quality}) -> ArrayBuffer }
 */
export async function makeWebpThumb(bytes, mime, codecs, { width = THUMB_WIDTH, quality = THUMB_QUALITY } = {}) {
  const img = await codecs.decode(bytes, mime);
  if (!img?.width || !img?.height) throw new Error("not an image");
  const w = Math.min(width, img.width), h = Math.max(1, Math.round((img.height * w) / img.width));
  const small = w === img.width ? img : await codecs.resize(img, { width: w, height: h });
  return new Uint8Array(await codecs.encodeWebp(small, { quality }));
}

// WebP thumbnails (owner 2026-12-16): which files get one, the site URL, and the resize math (fake codecs).
import test from "node:test";
import assert from "node:assert/strict";
import { wantsThumb, thumbPath, makeWebpThumb } from "../supabase/functions/_shared/webpThumb/core.js";
import { thumbUrl, originalOf } from "../src/lib/thumbs.js";

const BASE = "https://x.supabase.co/storage/v1/object/public/";

test("only Image Gen outputs and Long Form scenes in the generated bucket get a thumbnail", () => {
  assert.ok(wantsThumb("generated", "runware/images/abc.png"));
  assert.ok(wantsThumb("generated", "long-form/scenes/p1/001-v2.jpg"));
  assert.ok(!wantsThumb("generated", "runware/videos/abc.mp4"));
  assert.ok(!wantsThumb("generated", "runware/images/abc.png.thumb.webp"));
  assert.ok(!wantsThumb("user-assets", "runware/images/abc.png"));
  assert.equal(thumbPath("runware/images/abc.png"), "runware/images/abc.png.thumb.webp");
});

test("thumbUrl: public URL -> .thumb.webp (query kept); anything else unchanged; originalOf undoes it", () => {
  assert.equal(thumbUrl(`${BASE}generated/runware/images/abc.png`), `${BASE}generated/runware/images/abc.png.thumb.webp`);
  assert.equal(thumbUrl(`${BASE}generated/long-form/scenes/p/001-v2.jpg?v=3`), `${BASE}generated/long-form/scenes/p/001-v2.jpg.thumb.webp?v=3`);
  assert.equal(thumbUrl(`${BASE}generated/runware/videos/abc.mp4`), `${BASE}generated/runware/videos/abc.mp4`);
  assert.equal(thumbUrl("https://media.tryzyvo.com/clipping/a/video.mp4"), "https://media.tryzyvo.com/clipping/a/video.mp4");
  assert.equal(thumbUrl(null), null);
  assert.equal(originalOf(`${BASE}generated/runware/images/abc.png.thumb.webp?v=1`), `${BASE}generated/runware/images/abc.png?v=1`);
});

test("makeWebpThumb: 480 wide, height kept in ratio, never upscaled", async () => {
  const seen = [];
  const codecs = {
    decode: async (_b, mime) => ({ width: mime === "small" ? 300 : 1376, height: mime === "small" ? 200 : 768 }),
    resize: async (img, size) => { seen.push(size); return { ...size }; },
    encodeWebp: async () => new Uint8Array([1, 2, 3]).buffer,
  };
  assert.deepEqual([...(await makeWebpThumb(new Uint8Array(1), "image/png", codecs))], [1, 2, 3]);
  assert.deepEqual(seen, [{ width: 480, height: 268 }]);
  await makeWebpThumb(new Uint8Array(1), "small", codecs);
  assert.equal(seen.length, 1); // 300 px wide: kept as it is
});

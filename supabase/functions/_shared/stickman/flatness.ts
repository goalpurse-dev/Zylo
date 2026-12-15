// deno-lint-ignore-file no-explicit-any
// stickman/flatness.ts — fills clip.centerFlat (how much of the picture's
// centre is near-white / one flat colour) from a tiny 64x36 copy through the
// storage image transform. transitionWindows() turns a Zoom punch into a
// flat centre into a Whip pan (preview and render alike). Cheap: a few KB per
// picture, only for clips that don't have it yet (or whose picture changed).
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";
import { pictureStats } from "../../../../src/lib/stickmanEdit.js";

// (2026-12-16) no Supabase image transforms (billed per image): the stored file, shrunk here after decoding. Full-size
// decodes cost CPU, so fewer at a time and a time budget per call (the rest are measured on the next call).
const tiny = (url: string) => url;
const BUDGET_MS = 4000;

export async function fillCenterFlatness(clips: any[], limit = 3): Promise<number> {
  const t0 = Date.now();
  const todo = clips.filter((c) => c.image && (c.frameWhite == null || c.centerFlatFor !== c.image));
  let done = 0;
  for (let i = 0; i < todo.length && Date.now() - t0 < BUDGET_MS; i += limit) {
    await Promise.all(todo.slice(i, i + limit).map(async (c) => {
      try {
        const r = await fetch(tiny(c.image));
        if (!r.ok) return;
        let img = await Image.decode(new Uint8Array(await r.arrayBuffer())) as Image;
        if (img.width > 64) img = img.resize(64, 36);
        Object.assign(c, pictureStats(img.bitmap, img.width, img.height));
        c.centerFlatFor = c.image;
        done++;
      } catch { /* optional: an unmeasured clip keeps its transition */ }
    }));
  }
  return done;
}

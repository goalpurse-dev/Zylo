// CLIPPING STUDIO v2 LAYOUT GEOMETRY: the rectangles of every layout on the 1080x1920 frame, from the source size and
// the facecam box. The worker's renderer (scripts/clipping/spec.mjs) and the editor's live preview
// (src/components/clipping/editor) both use THESE numbers, so the export matches the preview.
import { OUT } from "./spec.js";

const { width: W, height: H } = OUT;
const ev = (n) => Math.max(2, Math.round(n) - (Math.round(n) % 2));

/** a window of the source with aspect w/h centred on (cx, cy), inside the frame (at least minW wide when it fits) */
export function aspectWindow(src, aspect, cx, cy, minW = 0) {
  let w = Math.min(src.width, Math.max(minW, src.height * aspect)), h = w / aspect;
  if (h > src.height) { h = src.height; w = h * aspect; }
  w = ev(w); h = ev(h);
  const x = ev(Math.max(0, Math.min(src.width - w, cx - w / 2))), y = ev(Math.max(0, Math.min(src.height - h, cy - h / 2)));
  return { x: Math.min(x, src.width - w), y: Math.min(y, src.height - h), w, h };
}
/** the part of the frame away from the facecam, with aspect w/h */
export function restWindow(src, box, aspect) {
  const win = aspectWindow(src, aspect, src.width / 2, src.height / 2);
  if (!box) return win;
  const overlap = (x) => Math.max(0, Math.min(x + win.w, box.x + box.w) - Math.max(x, box.x));
  let best = win.x;
  for (let x = 0; x <= src.width - win.w; x += 16) if (overlap(x) < overlap(best) - 8) best = x;
  return { ...win, x: ev(best) };
}
/** the cut-out person's place (bottom, centred), keeping the box's shape */
export function cutoutDst(box) {
  const aspect = box.w / box.h;
  let w = 820, h = Math.round(w / aspect);
  if (h > 900) { h = 900; w = Math.round(h * aspect); }
  w = ev(w); h = ev(h);
  return { x: ev((W - w) / 2), y: ev(H - h - 40), w, h };
}

export const SPLIT_TOP = 768;

/**
 * everything a layout draws, in order. Each layer: { from: "video" | "gameplay", crop?: source rect, dst: frame rect,
 * blur?: true, dim?: 0..1, border?: px, mask?: "person" } (fill's crop.x may move with face tracking: `track: true`)
 */
export function layoutLayers(layout, src, box) {
  const full = { x: 0, y: 0, w: W, h: H };
  const cover = (aspect) => aspectWindow(src, aspect, src.width / 2, src.height / 2);
  if (layout === "fit" || (!box && layout === "screen")) {
    const h = ev((W * src.height) / src.width);
    return [{ from: "video", crop: cover(W / H), dst: full, blur: true, dim: 0.12 }, { from: "video", crop: { x: 0, y: 0, w: src.width, h: src.height }, dst: { x: 0, y: ev((H - h) / 2), w: W, h } }];
  }
  if (layout === "split" && box) {
    const botH = H - SPLIT_TOP;
    return [
      { from: "video", crop: aspectWindow(src, W / SPLIT_TOP, box.x + box.w / 2, box.y + box.h / 2, box.w), dst: { x: 0, y: 0, w: W, h: SPLIT_TOP } },
      { from: "video", crop: restWindow(src, box, W / botH), dst: { x: 0, y: SPLIT_TOP, w: W, h: botH } },
    ];
  }
  if (layout === "cutout" && box) {
    return [{ from: "video", crop: restWindow(src, box, W / H), dst: full }, { from: "video", crop: { ...box }, dst: cutoutDst(box), mask: "person" }];
  }
  if (layout === "gameplay" && box) {
    const cw = 860, ch = Math.min(720, ev((cw * box.h) / box.w));
    return [{ from: "gameplay", dst: full }, { from: "video", crop: aspectWindow({ width: box.w, height: box.h }, cw / ch, box.w / 2, box.h / 2, 0), offset: { x: box.x, y: box.y }, dst: { x: ev((W - cw) / 2), y: 200, w: cw, h: ch }, border: 6 }];
  }
  if (layout === "screen" && box) {
    const scrH = ev((W * src.height) / src.width), camW = 760, camH = Math.min(760, ev((camW * box.h) / box.w));
    return [
      { from: "video", crop: cover(W / H), dst: full, blur: true, dim: 0.2 },
      { from: "video", crop: { x: 0, y: 0, w: src.width, h: src.height }, dst: { x: 0, y: 260, w: W, h: scrH } },
      { from: "video", crop: aspectWindow({ width: box.w, height: box.h }, camW / camH, box.w / 2, box.h / 2, 0), offset: { x: box.x, y: box.y }, dst: { x: ev((W - camW) / 2), y: 260 + scrH + 50, w: camW, h: camH } },
    ];
  }
  // fill (and any layout without a facecam): a 9:16 window, centred (or following the person)
  return [{ from: "video", crop: cover(W / H), dst: full, track: true }];
}

/** fill's crop left edge at source time t from the tracked points ([{ t, cx }]), like the renderer's path */
export function trackedX(points, t, win, src) {
  if (!points?.length) return win.x;
  let i = points.findIndex((p) => p.t > t);
  if (i === -1) i = points.length;
  const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i)];
  const cx = a === b || b.t === a.t ? a.cx : a.cx + ((b.cx - a.cx) * (t - a.t)) / (b.t - a.t);
  return Math.max(0, Math.min(src.width - win.w, cx - win.w / 2));
}

"""Clipping Studio: the streamer cutout's mask (free, CPU).
    python -E -P matte.py <video> <start> <seconds> <x> <y> <w> <h> <out_w> <out_h> <mask.mp4> [ffmpeg]
Reads the facecam box (crop, scaled to out_w x out_h, 30 fps) through ffmpeg, runs MediaPipe's selfie segmenter on each
frame and writes a grey mask video (white = the person). So the edges don't flicker:
  - over time: each pixel follows the new mask only part of the way (stronger where it changes a little, so real
    movement still follows quickly)
  - edges: a soft threshold, pulled in 1-2 px (no background halo), then feathered with a small blur.
Prints one JSON line: {"frames": n, "seconds": s, "coverage": mean person share}."""
import json
import subprocess
import sys
import time
import os

import cv2
import numpy as np
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "..", "models", "selfie_segmenter.tflite")


def main():
    src = sys.argv[1]
    start, secs = float(sys.argv[2]), float(sys.argv[3])
    x, y, w, h = (int(v) for v in sys.argv[4:8])
    ow, oh = int(sys.argv[8]), int(sys.argv[9])
    out = sys.argv[10]
    ff = sys.argv[11] if len(sys.argv) > 11 else "ffmpeg"
    t0 = time.time()
    # segment at a working size (long side 384: the model is 256x256 inside), then scale the mask up
    sc = 384 / max(ow, oh)
    sw, sh = max(2, int(ow * sc) // 2 * 2), max(2, int(oh * sc) // 2 * 2)
    reader = subprocess.Popen([ff, "-v", "error", "-ss", f"{start:.3f}", "-t", f"{secs:.3f}", "-i", src,
                               "-vf", f"fps=30,crop={w}:{h}:{x}:{y},scale={sw}:{sh}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                              stdout=subprocess.PIPE)
    writer = subprocess.Popen([ff, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{ow}x{oh}", "-r", "30", "-i", "-",
                               "-c:v", "libx264", "-preset", "veryfast", "-crf", "12", "-pix_fmt", "yuv420p", out],
                              stdin=subprocess.PIPE)
    opts = vision.ImageSegmenterOptions(base_options=mpt.BaseOptions(model_asset_path=MODEL), running_mode=vision.RunningMode.VIDEO,
                                        output_confidence_masks=True, output_category_mask=False)
    seg = vision.ImageSegmenter.create_from_options(opts)
    size = sw * sh * 3
    prev = None
    n = 0
    cover = 0.0
    erode = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    feather = max(3, int(round(min(ow, oh) * 0.012)) | 1)
    person = None
    while True:
        buf = reader.stdout.read(size)
        if len(buf) < size:
            break
        frame = np.frombuffer(buf, np.uint8).reshape(sh, sw, 3)
        res = seg.segment_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=frame.copy()), int(n * 1000 / 30))
        masks = [m.numpy_view().astype(np.float32).reshape(sh, sw) for m in res.confidence_masks]
        if person is None:
            # which mask is the person: the one that is stronger in the middle of the box
            mid = [m[sh // 4: sh * 3 // 4, sw // 4: sw * 3 // 4].mean() for m in masks]
            person = int(np.argmax(mid)) if len(masks) > 1 else 0
        m = masks[person]
        if prev is None:
            prev = m
        else:
            # temporal smoothing: small changes (flicker) move slowly, big changes (real motion) follow fast
            diff = np.abs(m - prev)
            k = np.clip(0.35 + diff * 1.3, 0.35, 1.0)
            prev = prev + (m - prev) * k
        a = np.clip((prev - 0.35) / 0.3, 0, 1)
        a = a * a * (3 - 2 * a)  # smoothstep: a soft, steady edge
        a8 = (a * 255).astype(np.uint8)
        a8 = cv2.morphologyEx(a8, cv2.MORPH_OPEN, erode)  # specks out
        a8 = cv2.resize(a8, (ow, oh), interpolation=cv2.INTER_LINEAR)
        a8 = cv2.erode(a8, erode, iterations=1)  # pulled in: no background halo
        a8 = cv2.GaussianBlur(a8, (feather, feather), 0)  # feathered
        cover += float(a8.mean()) / 255
        writer.stdin.write(a8.tobytes())
        n += 1
    reader.wait()
    writer.stdin.close()
    writer.wait()
    if n == 0:
        raise SystemExit("no frames read")
    print(json.dumps({"frames": n, "seconds": round(time.time() - t0, 2), "coverage": round(cover / n, 3)}))


if __name__ == "__main__":
    main()

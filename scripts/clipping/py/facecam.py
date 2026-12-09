"""Clipping Studio: suggest the facecam box of a stream clip (free, CPU).
    python -E -P facecam.py <video> <preview.jpg> [start_sec] [end_sec]
Samples 8 frames, finds faces with MediaPipe's face detector, keeps the face seen most often (the streamer, not a face
in the game), and grows it into a webcam-shaped box (head + shoulders). Prints one JSON line:
{"width", "height", "duration", "fps", "box": {x,y,w,h} | null, "faceSeen": k, "samples": n, "preview": path,
 "previewTime": s}. The box is a SUGGESTION: the page shows it on the preview frame and the user drags / resizes it."""
import json
import os
import sys

import cv2
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "..", "models", "blaze_face_short_range.tflite")


def main():
    src, preview = sys.argv[1], sys.argv[2]
    cap = cv2.VideoCapture(src)
    if not cap.isOpened():
        raise SystemExit("cannot open video")
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = frames / fps if frames > 0 else 0.0
    start = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
    end = float(sys.argv[4]) if len(sys.argv) > 4 else duration
    end = min(end, duration) if duration > 0 else end
    n = 8
    times = [start + (end - start) * (i + 0.5) / n for i in range(n)]

    opts = vision.FaceDetectorOptions(base_options=mpt.BaseOptions(model_asset_path=MODEL), min_detection_confidence=0.5)
    det = vision.FaceDetector.create_from_options(opts)
    hits = []  # (t, x, y, w, h, score)
    best_frame, best_t = None, times[len(times) // 2]
    for t in times:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, frame = cap.read()
        if not ok:
            continue
        if best_frame is None:
            best_frame = frame
        # the short-range model wants faces that fill a fair part of the image: also try 2x2 tiles (small webcams)
        found = []
        for (ox, oy, tw, th) in [(0, 0, w, h)] + [(ox, oy, w // 2, h // 2) for ox in (0, w // 2) for oy in (0, h // 2)]:
            tile = cv2.cvtColor(frame[oy:oy + th, ox:ox + tw], cv2.COLOR_BGR2RGB)
            res = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=tile.copy()))
            for d in res.detections:
                b = d.bounding_box
                found.append((ox + b.origin_x, oy + b.origin_y, b.width, b.height, d.categories[0].score))
        for f in dedupe(found):
            hits.append((t,) + f)
            if f[4] > 0.6:
                best_frame, best_t = frame, t

    box, seen = None, 0
    if hits:
        # cluster by center: the streamer's face sits in the same place in most samples
        clusters = []
        for hit in hits:
            cx, cy = hit[1] + hit[3] / 2, hit[2] + hit[4] / 2
            for c in clusters:
                if abs(c["cx"] - cx) < max(hit[3], 40) and abs(c["cy"] - cy) < max(hit[4], 40):
                    c["hits"].append(hit)
                    break
            else:
                clusters.append({"cx": cx, "cy": cy, "hits": [hit]})
        top = max(clusters, key=lambda c: (len({x[0] for x in c["hits"]}), sum(x[5] for x in c["hits"])))
        seen = len({x[0] for x in top["hits"]})
        fx = sorted(x[1] for x in top["hits"])[len(top["hits"]) // 2]
        fy = sorted(x[2] for x in top["hits"])[len(top["hits"]) // 2]
        fw = sorted(x[3] for x in top["hits"])[len(top["hits"]) // 2]
        fh = sorted(x[4] for x in top["hits"])[len(top["hits"]) // 2]
        cx, cy = fx + fw / 2, fy + fh / 2 + fh * 0.45
        bw, bh = fw * 3.4, fh * 3.0
        bw = min(bw, w)
        bh = min(bh, h)
        x = int(max(0, min(w - bw, cx - bw / 2)))
        y = int(max(0, min(h - bh, cy - bh / 2)))
        box = {"x": x - x % 2, "y": y - y % 2, "w": int(bw) - int(bw) % 2, "h": int(bh) - int(bh) % 2}
        # a face in only one sample is likely something in the game: no suggestion (the page asks the user to draw it)
        if seen < 2:
            box = None

    if best_frame is not None:
        scale = min(1.0, 960 / w)
        small = cv2.resize(best_frame, (int(w * scale), int(h * scale))) if scale < 1 else best_frame
        os.makedirs(os.path.dirname(os.path.abspath(preview)), exist_ok=True)
        cv2.imwrite(preview, small, [cv2.IMWRITE_JPEG_QUALITY, 85])
    print(json.dumps({"width": w, "height": h, "duration": round(duration, 3), "fps": round(fps, 3), "box": box,
                      "faceSeen": seen, "samples": n, "preview": preview if best_frame is not None else None,
                      "previewTime": round(best_t, 2)}))


def dedupe(found):
    out = []
    for f in sorted(found, key=lambda f: -f[4]):
        if all(abs(f[0] - g[0]) > g[2] * 0.5 or abs(f[1] - g[1]) > g[3] * 0.5 for g in out):
            out.append(f)
    return out


if __name__ == "__main__":
    main()

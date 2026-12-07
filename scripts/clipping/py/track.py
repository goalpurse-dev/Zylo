"""Clipping Studio: follow the main person through a clip (free, CPU) for the "Fill" layout's "track the person".
    python -E -P track.py <video> <ranges.json> [step_sec]
ranges.json: [[s, e], ...] in source seconds. Samples a frame every step (0.5 s), finds faces (MediaPipe short-range,
also on 2x2 tiles), follows the biggest face that stays near the last one, and smooths the path. Prints one JSON line:
{"width", "height", "points": [{"t": source_s, "cx": px, "cy": px}], "found": k, "samples": n}
A sample with no face keeps the last position (the crop doesn't jump to the middle)."""
import json
import os
import sys

import cv2
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "..", "models", "blaze_face_short_range.tflite")


def faces(det, frame, w, h):
    found = []
    for (ox, oy, tw, th) in [(0, 0, w, h)] + [(ox, oy, w // 2, h // 2) for ox in (0, w // 2) for oy in (0, h // 2)]:
        tile = cv2.cvtColor(frame[oy:oy + th, ox:ox + tw], cv2.COLOR_BGR2RGB)
        for d in det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=tile.copy())).detections:
            b = d.bounding_box
            found.append((ox + b.origin_x + b.width / 2, oy + b.origin_y + b.height / 2, b.width * b.height, d.categories[0].score))
        if found and (ox, oy) == (0, 0):
            break  # the full frame found a face: no need for the tiles
    return found


def main():
    src = sys.argv[1]
    with open(sys.argv[2], encoding="utf-8") as f:
        ranges = json.load(f)
    step = float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
    cap = cv2.VideoCapture(src)
    if not cap.isOpened():
        raise SystemExit("cannot open video")
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    det = vision.FaceDetector.create_from_options(vision.FaceDetectorOptions(base_options=mpt.BaseOptions(model_asset_path=MODEL), min_detection_confidence=0.5))
    pts, found, n = [], 0, 0
    last = (w / 2, h / 2)
    for s, e in ranges:
        t = float(s)
        while t <= float(e) + 1e-6:
            cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
            ok, frame = cap.read()
            n += 1
            if ok:
                fs = faces(det, frame, w, h)
                if fs:
                    found += 1
                    # the biggest face, but a face near the last position wins a close call (no jumping between people)
                    def rank(f):
                        dist = ((f[0] - last[0]) ** 2 + (f[1] - last[1]) ** 2) ** 0.5 / max(w, 1)
                        return f[2] * f[3] * (1.6 if dist < 0.15 else 1.0)
                    best = max(fs, key=rank)
                    last = (best[0], best[1])
            pts.append({"t": round(t, 2), "cx": last[0], "cy": last[1]})
            t += step
    # smoothing: a centred moving average over 5 samples, then a dead zone so small moves don't wobble the crop
    sm = []
    for i in range(len(pts)):
        win = pts[max(0, i - 2): i + 3]
        sm.append({"t": pts[i]["t"], "cx": sum(p["cx"] for p in win) / len(win), "cy": sum(p["cy"] for p in win) / len(win)})
    out, dead = [], w * 0.04
    for p in sm:
        if out and abs(p["cx"] - out[-1]["cx"]) < dead and abs(p["cy"] - out[-1]["cy"]) < dead:
            out.append({"t": p["t"], "cx": out[-1]["cx"], "cy": out[-1]["cy"]})
        else:
            out.append(p)
    print(json.dumps({"width": w, "height": h, "points": [{"t": p["t"], "cx": round(p["cx"]), "cy": round(p["cy"])} for p in out], "found": found, "samples": n}))


if __name__ == "__main__":
    main()

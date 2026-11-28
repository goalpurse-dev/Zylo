# FREE MEASURES OF ONE REFERENCE VIDEO: per shot, how much the picture moves (mean frame change), the camera's drift
# (phase correlation between frames: pan x / y in % of the frame per second) and a push-in / pull-out (the frame's
# content scale), and for every cut: the nearest word start (does the cut land on a word, early or late?).
#   python refMotion.py <video> <reference folder>
import sys, json, subprocess, numpy as np
video, D = sys.argv[1], sys.argv[2]
M = json.load(open(f"{D}/measure.json", encoding="utf8")); W = json.load(open(f"{D}/words.json", encoding="utf8"))
FPS, w, h = 6, 72, 128
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vf", f"fps={FPS},scale={w}:{h},format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout
F = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.float32)
def shift(a, b):
    A, B = np.fft.fft2(a - a.mean()), np.fft.fft2(b - b.mean()); R = A * np.conj(B); R /= np.abs(R) + 1e-6
    c = np.abs(np.fft.ifft2(R)); y, x = np.unravel_index(np.argmax(c), c.shape)
    if y > h // 2: y -= h
    if x > w // 2: x -= w
    return x, y
def scale(a, b):   # content scale between two frames: compare centre crops
    best, bs = 1.0, 1e18
    for s in (0.92, 0.95, 0.98, 1.0, 1.02, 1.05, 1.08):
        ch, cw = int(h * 0.6 / s), int(w * 0.6 / s)
        cb = b[(h - ch) // 2:(h + ch) // 2, (w - cw) // 2:(w + cw) // 2]
        ys = np.linspace(0, cb.shape[0] - 1, int(h * 0.6)).astype(int); xs = np.linspace(0, cb.shape[1] - 1, int(w * 0.6)).astype(int)
        cbr = cb[np.ix_(ys, xs)]; ca = a[int(h * 0.2):int(h * 0.2) + len(ys), int(w * 0.2):int(w * 0.2) + len(xs)]
        e = float(((ca - cbr) ** 2).mean())
        if e < bs: bs, best = e, s
    return best
out = []
for s in M["shots"]:
    i0, i1 = int(s["t0"] * FPS) + 1, max(int(s["t0"] * FPS) + 2, int(s["t1"] * FPS) - 1)
    seg = F[i0:i1]
    if len(seg) < 2: out.append({"n": s["n"], "t0": s["t0"], "len": s["len"], "change": 0, "pan_pct_s": [0, 0], "zoom": 1, "move": "still"}); continue
    ch = float(np.abs(np.diff(seg, axis=0)).mean())
    sh = np.array([shift(seg[k], seg[k + 1]) for k in range(len(seg) - 1)])
    dur = max(0.3, (len(seg) - 1) / FPS)
    pan = [round(float(sh[:, 0].sum()) / w * 100 / dur, 1), round(float(sh[:, 1].sum()) / h * 100 / dur, 1)]
    z = scale(seg[0], seg[-1])
    move = "push in" if z <= 0.96 else "pull out" if z >= 1.04 else ("pan" if abs(pan[0]) > 6 or abs(pan[1]) > 6 else "still" if ch < 2.5 else "action in frame")
    out.append({"n": s["n"], "t0": s["t0"], "len": s["len"], "change": round(ch, 1), "pan_pct_s": pan, "zoom": z, "move": move})
# cuts against the words
starts = [x["start"] for x in W]
cuts = []
for s in M["shots"][1:]:
    t = s["t0"]; near = [((ws - t), x["w"]) for ws, x in zip(starts, W) if abs(ws - t) < 2.0]; d = min(near, key=lambda q: abs(q[0])) if near else (None, None)
    cuts.append({"t": t, "to_word_s": round(d[0], 2) if d[0] is not None else None, "word": d[1]})
off = [abs(c["to_word_s"]) for c in cuts if c["to_word_s"] is not None]
summary = {"cuts": len(cuts), "within_0.15s_of_a_word": sum(1 for o in off if o <= 0.15), "within_0.3s": sum(1 for o in off if o <= 0.3), "median_offset_s": round(float(np.median(off)), 2) if off else None,
           "moves": {k: sum(1 for o in out if o.get("move") == k) for k in ("still", "action in frame", "pan", "push in", "pull out")}}
json.dump({"shots": out, "cuts": cuts, "summary": summary}, open(f"{D}/motion.json", "w"), indent=1)
print(json.dumps(summary))

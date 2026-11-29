# MOVEMENT, MEASURED FOR FREE (owner 2026-11-29): per shot of one reference video, at 10 frames a second on a small grey
# copy, frame to frame:
#   the camera: shift x / y (phase correlation) and scale (centre crops), so push-in / pull-out / pan / tilt / shake, its
#     speed, and whether it eases (speeds up / slows down) or is steady
#   what moves in the frame: the change left after the camera's own move is taken out ("residual"), its curve over the
#     shot -> the movement events (start, stop, peak, eases or snaps) and where it happens (left / centre / right, up / down)
#     and which way it travels (the centre of the change moving left / right / up / down)
#   python movement_measure.py <video> <reference folder>  ->  <folder>/movement_measured.json
import sys, json, subprocess, numpy as np
video, D = sys.argv[1], sys.argv[2]
M = json.load(open(f"{D}/measure.json", encoding="utf8"))
try: W = json.load(open(f"{D}/words.json", encoding="utf8"))
except Exception: W = []
FPS, w, h = 10, 72, 128
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vf", f"fps={FPS},scale={w}:{h},format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout
F = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.float32)

def shift(a, b):
    A, B = np.fft.fft2(a - a.mean()), np.fft.fft2(b - b.mean()); R = A * np.conj(B); R /= np.abs(R) + 1e-6
    c = np.abs(np.fft.ifft2(R)); y, x = np.unravel_index(np.argmax(c), c.shape)
    if y > h // 2: y -= h
    if x > w // 2: x -= w
    return int(x), int(y)
def crop_scaled(b, s):
    ch, cw = int(h * 0.6 / s), int(w * 0.6 / s)
    cb = b[max(0, (h - ch) // 2):(h + ch) // 2, max(0, (w - cw) // 2):(w + cw) // 2]
    ys = np.linspace(0, cb.shape[0] - 1, int(h * 0.6)).astype(int); xs = np.linspace(0, cb.shape[1] - 1, int(w * 0.6)).astype(int)
    return cb[np.ix_(ys, xs)]
def scale(a, b, grid=(0.94, 0.96, 0.98, 0.99, 1.0, 1.01, 1.02, 1.04, 1.06)):
    ca = a[int(h * 0.2):int(h * 0.2) + int(h * 0.6), int(w * 0.2):int(w * 0.2) + int(w * 0.6)]
    best, bs = 1.0, 1e18
    for s in grid:
        cbr = crop_scaled(b, s); e = float(((ca[:cbr.shape[0], :cbr.shape[1]] - cbr) ** 2).mean())
        if e < bs: bs, best = e, s
    return best
def residual(a, b, dx, dy, s=1.0):
    # b moved back by the camera's shift AND its zoom (a push-in is not movement in the frame), compared on the centre 60%:
    # the change left = what moves in the frame
    bb = np.roll(np.roll(b, -dy, axis=0), -dx, axis=1)
    ca = a[int(h * 0.2):int(h * 0.2) + int(h * 0.6), int(w * 0.2):int(w * 0.2) + int(w * 0.6)]
    cb = crop_scaled(bb, 1.0 / s) if abs(s - 1) > 1e-4 else bb[int(h * 0.2):int(h * 0.2) + int(h * 0.6), int(w * 0.2):int(w * 0.2) + int(w * 0.6)]
    n0, n1 = min(ca.shape[0], cb.shape[0]), min(ca.shape[1], cb.shape[1])
    d = np.abs(ca[:n0, :n1] - cb[:n0, :n1])
    d[d < 14] = 0   # noise, grain, small light flicker
    return d
def word_at(t):
    if not W: return None
    k = min(W, key=lambda x: abs(x["start"] - t)); return {"w": k["w"], "t": round(k["start"], 2), "off": round(t - k["start"], 2)}

out = []
for s in M["shots"]:
    i0, i1 = int(np.ceil((s["t0"] + 0.06) * FPS)), int(np.floor((s["t1"] - 0.06) * FPS))
    if i1 - i0 < 2 or i1 >= len(F): out.append({"n": s["n"], "t0": s["t0"], "t1": s["t1"], "frames": 0}); continue
    cam, res, cen = [], [], []
    G0 = tuple(np.round(np.linspace(0.8, 1.25, 46), 3)); zt = 1 / float(scale(F[i0], F[i1], G0)); zf = zt ** (1.0 / max(1, i1 - i0))
    for i in range(i0, i1):
        a, b = F[i], F[i + 1]; dx, dy = shift(a, b); sc = scale(a, b)
        if abs(dx) > 10 or abs(dy) > 10: dx, dy = 0, 0   # a flash or a cut inside the shot, not a camera move
        d = residual(a, b, dx, dy, zf); amt = float(d.mean())
        ys, xs = np.nonzero(d); cy, cx = (float(ys.mean()) / d.shape[0], float(xs.mean()) / d.shape[1]) if len(xs) > 8 else (None, None)
        cam.append((dx, dy, sc)); res.append(amt); cen.append((cx, cy))
    cam = np.array(cam, dtype=float); res = np.array(res); T = (s["t1"] - s["t0"])
    # THE CAMERA: total pan / tilt in % of the frame, total zoom, speed, ease (is the second half faster or slower?), shake
    px, py = -cam[:, 0].sum() / w * 100, -cam[:, 1].sum() / h * 100   # content moving left = the camera pans right
    # the zoom between the shot's first and last frame (frame-to-frame guesses add up to a drift), and per half for the ease
    G = tuple(np.round(np.linspace(0.8, 1.25, 46), 3)); mid = (i0 + i1) // 2
    # (scale() > 1 = b's content is SMALLER than a's: the camera pulls out; zoom here = how much bigger the content gets)
    zoom = 1 / float(scale(F[i0], F[i1], G)); z1, z2 = 1 / float(scale(F[i0], F[mid], G)), 1 / float(scale(F[mid], F[i1], G))
    jitter = float(np.std(cam[:, 0]) + np.std(cam[:, 1]))
    half = len(cam) // 2
    rate = lambda c, z: (abs(np.log(z)) * 100 + np.abs(c[:, 0]).sum() / w * 100 + np.abs(c[:, 1]).sum() / h * 100) / max(1, len(c))
    r1, r2 = (rate(cam[:half], z1), rate(cam[half:], z2)) if half > 1 else (0, 0)
    if jitter > 1.6 and abs(px) < 6 and abs(py) < 6: move = "shake"
    elif zoom > 1.04: move = "push_in"
    elif zoom < 0.96: move = "pull_out"
    elif abs(px) >= 8 and abs(px) >= abs(py): move = "pan_right" if px > 0 else "pan_left"
    elif abs(py) >= 8: move = "tilt_down" if py > 0 else "tilt_up"
    else: move = "locked"
    ease = "steady" if move == "locked" or max(r1, r2) < 1e-6 or 0.6 < (r2 + 1e-6) / (r1 + 1e-6) < 1.6 else ("slows" if r2 < r1 else "speeds_up")
    cam_speed = abs(np.log(zoom)) * 100 / T if move in ("push_in", "pull_out") else (abs(px) + abs(py)) / T
    # WHAT MOVES IN THE FRAME: events where the residual stays over a threshold (start, stop, peak, eases or snaps)
    base = float(np.median(res)); thr = max(0.9, base * 0.5 + 0.6)
    ev, k = [], 0
    while k < len(res):
        if res[k] > thr:
            j = k
            while j + 1 < len(res) and res[j + 1] > thr * 0.7: j += 1
            seg = res[k:j + 1]; pk = int(np.argmax(seg)) + k
            rise = (pk - k) / FPS; t_on, t_off = s["t0"] + (k + 0.5) / FPS + 0.06, s["t0"] + (j + 1.5) / FPS + 0.06
            cs = [c for c in cen[k:j + 1] if c[0] is not None]
            where_x = "left" if cs and np.mean([c[0] for c in cs]) < 0.38 else "right" if cs and np.mean([c[0] for c in cs]) > 0.62 else "centre"
            where_y = "top" if cs and np.mean([c[1] for c in cs]) < 0.38 else "bottom" if cs and np.mean([c[1] for c in cs]) > 0.66 else "middle"
            travel = "none"
            if len(cs) >= 3:
                ddx, ddy = cs[-1][0] - cs[0][0], cs[-1][1] - cs[0][1]
                if max(abs(ddx), abs(ddy)) > 0.12: travel = ("right" if ddx > 0 else "left") if abs(ddx) >= abs(ddy) else ("down" if ddy > 0 else "up")
            ev.append({"start": round(t_on, 2), "stop": round(min(s["t1"], t_off), 2), "peak": round(float(res[pk]), 2), "amount": round(float(seg.mean()), 2),
                       "eases": "snaps" if rise <= 0.1 and len(seg) >= 2 else "eases", "where": f"{where_y}-{where_x}", "travels": travel, "word": word_at(t_on)})
            k = j + 1
        else: k += 1
    out.append({"n": s["n"], "t0": s["t0"], "t1": s["t1"], "frames": len(res), "line": s.get("line", ""),
                "camera": {"move": move, "pan_pct": round(float(px), 1), "tilt_pct": round(float(py), 1), "zoom": round(zoom, 3), "speed": round(float(cam_speed), 1), "ease": ease, "jitter": round(jitter, 2)},
                "motion": {"mean": round(float(res.mean()), 2), "max": round(float(res.max()), 2), "curve": [round(float(x), 1) for x in res]}, "events": ev,
                "cut_word": word_at(s["t0"])})
json.dump({"fps": FPS, "shots": out}, open(f"{D}/movement_measured.json", "w", encoding="utf8"), indent=1)
moves = {}
for o in out:
    if o.get("camera"): moves[o["camera"]["move"]] = moves.get(o["camera"]["move"], 0) + 1
print(json.dumps({"shots": len(out), "camera": moves, "events": sum(len(o.get("events", [])) for o in out)}))

# RECREATE BENCHMARK: an exact cut list. Every frame (360x640 gray) vs the one before: mean absolute difference and a
# 16-bin colour histogram distance. A hard cut = both well above the local median (a whip pan blurs gradually; a cut
# jumps in ONE frame). Writes <out>/cuts.json ({fps, frames, cuts: [first frame of each shot], signal}) and a before /
# after pair image per cut for checking by eye.
#   python cuts.py <video> <out dir> [--t1 seconds]
import json, os, subprocess, sys
import numpy as np

V, OUT = sys.argv[1], sys.argv[2]
T1 = float(sys.argv[sys.argv.index("--t1") + 1]) if "--t1" in sys.argv else None
os.makedirs(OUT, exist_ok=True)
W, H = 180, 320
cmd = ["ffmpeg", "-v", "error", "-i", V] + (["-t", str(T1)] if T1 else []) + ["-vf", f"scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
raw = subprocess.run(cmd, capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8)[: len(raw) // (W * H * 3) * W * H * 3].reshape(-1, H, W, 3).astype(np.float32)
n = len(fr)
g = fr.mean(-1)
mad = np.zeros(n); hd = np.zeros(n)
def hist(x):
    h = np.concatenate([np.histogram(x[..., c], 16, (0, 255))[0] for c in range(3)]).astype(np.float32)
    return h / h.sum()
hs = [hist(f) for f in fr]
for i in range(1, n):
    mad[i] = np.abs(g[i] - g[i - 1]).mean()
    hd[i] = 0.5 * np.abs(hs[i] - hs[i - 1]).sum()
cuts = [0]
for i in range(1, n):
    lo, hi = max(1, i - 8), min(n, i + 9)
    med_m = np.median(np.r_[mad[lo:i], mad[i + 1:hi]]) + 1.0
    med_h = np.median(np.r_[hd[lo:i], hd[i + 1:hi]]) + 0.01
    if (mad[i] > 3.2 * med_m and mad[i] > 14) or (hd[i] > 4 * med_h and hd[i] > 0.28 and mad[i] > 8):
        if i - cuts[-1] >= 3:
            cuts.append(i)
json.dump({"fps": 30, "frames": n, "cuts": cuts, "mad": [round(float(x), 2) for x in mad], "hist": [round(float(x), 3) for x in hd]}, open(os.path.join(OUT, "cuts.json"), "w"))
print(f"{n} frames, {len(cuts)} shots; cuts at {cuts}")

# Three.js engine, STEP 1: measure the reference captions with pixels (size, position, outline, words on screen, timing).
# A caption pixel = near-white (luma > 232) with a near-black pixel (luma < 50) within 4 px: white text with a dark outline.
# Frames are decoded at 10 fps at 540x960 and every number is reported at 1080 wide.
#   python scripts/threejsEngine/bible/captions.py <videos dir> <analysis dir> <out.json> [max videos]
import json, os, subprocess, sys
import numpy as np

VID, ANA, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
MAXV = int(sys.argv[4]) if len(sys.argv) > 4 else 12
W, H, FPS, K = 540, 960, 10, 2  # K = scale to 1080 wide


def frames(path, secs):
    p = subprocess.run(["ffmpeg", "-v", "error", "-t", str(secs), "-i", path, "-vf", f"fps={FPS},scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True)
    a = np.frombuffer(p.stdout, np.uint8)
    return a[: len(a) // (W * H) * W * H].reshape(-1, H, W)


def dilate(m, r):
    o = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            o |= np.roll(np.roll(m, dy, 0), dx, 1)
    return o


def caption(g):
    y0, y1 = int(H * 0.40), int(H * 0.92)
    b = g[y0:y1]
    m = (b > 232) & dilate(b < 50, 3)
    rows = m.sum(1)
    on = rows > 4
    if on.sum() < 6:
        return None
    # the largest run of caption rows (gaps of <= 3 rows allowed)
    best, cur, start, gap = (0, 0, 0), 0, None, 0
    for i, v in enumerate(on):
        if v:
            if start is None:
                start = i
            gap = 0
            cur = i
        elif start is not None:
            gap += 1
            if gap > 3:
                if cur - start > best[0]:
                    best = (cur - start, start, cur)
                start, gap = None, 0
    if start is not None and cur - start > best[0]:
        best = (cur - start, start, cur)
    hgt, a, z = best
    if hgt < 8 or hgt > 120:
        return None
    band = m[a : z + 1]
    cols = np.where(band.sum(0) > 0)[0]
    if len(cols) < 10:
        return None
    # word gaps: empty column runs >= 0.3 x the text height
    gaps = np.diff(cols)
    words = 1 + int((gaps > max(4, 0.3 * hgt)).sum())
    # outline: dark run lengths next to white text along the band's rows
    runs = []
    bb = b[a : z + 1]
    for r in range(0, bb.shape[0], 3):
        row = bb[r]
        dark = row < 50
        x = 0
        while x < W:
            if dark[x]:
                s = x
                while x < W and dark[x]:
                    x += 1
                if s > 0 and x < W and row[s - 1] > 232 and x - s <= 14:
                    runs.append(x - s)
            else:
                x += 1
    cx = (cols[0] + cols[-1]) / 2
    return {"top": (y0 + a) * K, "bottom": (y0 + z) * K, "height": (z - a + 1) * K, "left": int(cols[0]) * K, "right": int(cols[-1]) * K,
            "cx": cx * K, "words": words, "outline": float(np.median(runs)) * K if runs else None,
            "sig": np.packbits(band[:, ::4][:: max(1, band.shape[0] // 8)]).tobytes()}


def q(a, p):
    return None if not a else round(float(np.quantile(a, p)), 3)


def st(a):
    return {"n": len(a), "p10": q(a, 0.1), "median": q(a, 0.5), "p90": q(a, 0.9), "min": q(a, 0), "max": q(a, 1)}


res = {"heightPx": [], "centreYPct": [], "topPct": [], "centreXPct": [], "words": [], "outlinePx": [], "widthPx": [],
       "appearVsWordStartS": [], "lingerAfterWordEndS": [], "visibleShareInSilence": [], "visibleShareInSpeech": []}
per = []
ids = sorted(d for d in os.listdir(ANA) if os.path.exists(os.path.join(ANA, d, "transcript.json")))[:MAXV]
for vid in ids:
    T = json.load(open(os.path.join(ANA, vid, "transcript.json"), encoding="utf8"))
    path = os.path.join(VID, T["source"]["rel"])
    if not os.path.exists(path):
        continue
    words = [w for s in T["segments"] for w in s.get("words", [])]
    fr = frames(path, 40)
    caps = [caption(g) for g in fr]
    times = [i / FPS for i in range(len(fr))]
    shown = [c for c in caps if c]
    for c in shown:
        res["heightPx"].append(c["height"]); res["centreYPct"].append(100 * (c["top"] + c["bottom"]) / 2 / 1920); res["topPct"].append(100 * c["top"] / 1920)
        res["centreXPct"].append(100 * c["cx"] / 1080); res["words"].append(c["words"]); res["widthPx"].append(c["right"] - c["left"])
        if c["outline"]:
            res["outlinePx"].append(c["outline"])
    # timing: a caption change = the band's signature changes (or a caption appears)
    changes = [times[i] for i in range(1, len(caps)) if caps[i] and (not caps[i - 1] or caps[i]["sig"] != caps[i - 1]["sig"])]
    starts = [w["s"] for w in words if w["s"] < 40]
    for c in changes:
        d = min((c - s for s in starts), key=abs, default=None)
        if d is not None and abs(d) < 0.5:
            res["appearVsWordStartS"].append(d)
    # linger: a caption that disappears; time since the last word ended
    for i in range(1, len(caps)):
        if caps[i - 1] and not caps[i]:
            ends = [w["e"] for w in words if w["e"] <= times[i] + 0.05]
            if ends:
                res["lingerAfterWordEndS"].append(times[i] - ends[-1])
    # visible in silence (gaps >= 0.5 s) vs during speech
    sil, sp = [], []
    for t, c in zip(times, caps):
        inword = any(w["s"] - 0.05 <= t <= w["e"] + 0.05 for w in words)
        ingap = any(words[k]["e"] + 0.15 < t < words[k + 1]["s"] - 0.15 and words[k + 1]["s"] - words[k]["e"] >= 0.5 for k in range(len(words) - 1))
        if inword:
            sp.append(1 if c else 0)
        elif ingap:
            sil.append(1 if c else 0)
    if sil:
        res["visibleShareInSilence"].append(sum(sil) / len(sil))
    if sp:
        res["visibleShareInSpeech"].append(sum(sp) / len(sp))
    per.append({"id": vid, "frames": len(fr), "withCaption": len(shown), "medianHeightPx": q([c["height"] for c in shown], 0.5),
                "medianCentreYPct": q([100 * (c["top"] + c["bottom"]) / 3840 for c in shown], 0.5), "medianWords": q([c["words"] for c in shown], 0.5)})
    print(per[-1], flush=True)

out = {k: st(v) for k, v in res.items()}
out["wordsOnScreenMix"] = {str(n): round(100 * res["words"].count(n) / max(1, len(res["words"])), 1) for n in sorted(set(res["words"]))}
out["perVideo"] = per
json.dump(out, open(OUT, "w"), indent=1)
print(json.dumps({k: v for k, v in out.items() if k != "perVideo"}, indent=1))

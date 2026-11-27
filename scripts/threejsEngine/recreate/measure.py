# RECREATE BENCHMARK, step 1: numbers per shot on the EXACT cut list (cuts.py). Camera move + speed from the
# analyser's own per-frame motion (shotlib/analyse.py frame_pipe / pair_motion / classify_move: % of frame width per
# second), the words spoken in the shot (faster-whisper word times from the analyser's transcript.json), the caption
# words seen, loudness per shot. Writes <rec>/measure/shots_measured.json and prints the city numbers.
#   python measure.py
import importlib.util, json, os, statistics
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
REC = os.path.join(ROOT, "reference", "blocky-worlds", "threejs", "recreate")
spec = importlib.util.spec_from_file_location("shotlib_analyse", os.path.join(ROOT, "scripts", "blockyWorlds", "shotlib", "analyse.py"))
A = importlib.util.module_from_spec(spec); spec.loader.exec_module(A)
V = os.path.join(REC, "ref", "refcity.mp4")
C = json.load(open(os.path.join(REC, "measure", "cuts.json")))
T = json.load(open(os.path.join(REC, "analysis", "refcity", "transcript.json"), encoding="utf-8"))
words = [w for s in T["segments"] for w in s.get("words", [])]
cuts = C["cuts"] + [C["frames"]]
# per-frame motion (the analyser's pipe gives 270x480 gray frames at 30 fps)
ms, prev = [], None
import cv2
for bgr in A.frame_pipe(V):
    g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)   # (visual_pass converts the same way)
    ms.append(A.pair_motion(prev, g) if prev is not None else None)
    prev = g
shots = []
for k in range(len(cuts) - 1):
    f0, f1 = cuts[k], cuts[k + 1]
    mv = A.classify_move(ms[f0 + 1:f1]) if f1 - f0 > 3 else {"type": "flash", "family": "flash"}
    t0, t1 = f0 / 30, f1 / 30
    sw = [w for w in words if w["s"] < t1 and w["e"] > t0]
    shots.append({"n": k + 1, "f0": f0, "f1": f1, "t0": round(t0, 3), "t1": round(t1, 3), "dur": round(t1 - t0, 3),
                  "move": mv, "words": " ".join(w["w"] for w in sw), "wordTimes": [{"w": w["w"], "s": w["s"], "e": w["e"]} for w in sw],
                  "cutOnWord": next((round(w["s"] - t0, 3) for w in words if abs(w["s"] - t0) < 0.25), None)})
json.dump({"video": "refcity", "fps": 30, "frames": C["frames"], "shots": shots, "words": [{"w": w["w"], "s": w["s"], "e": w["e"]} for w in words]}, open(os.path.join(REC, "measure", "shots_measured.json"), "w", encoding="utf-8"), indent=1)
d = [s["dur"] for s in shots if s["dur"] > 0.3]
mix = {}
for s in shots:
    mix[s["move"].get("family", "unknown")] = mix.get(s["move"].get("family", "unknown"), 0) + 1
sp = [s["move"]["speed"] for s in shots if "speed" in s["move"]]
span = words[-1]["e"] - words[0]["s"]
print(json.dumps({"shots": len(shots), "shotLen": {"mean": round(statistics.mean(d), 3), "median": round(statistics.median(d), 3), "min": min(d), "max": max(d)},
                  "flashCuts(<0.3s)": sum(1 for s in shots if s["dur"] <= 0.3), "moveMixPct": {k: round(100 * v / len(shots), 1) for k, v in sorted(mix.items(), key=lambda x: -x[1])},
                  "moveSpeedPctWidthPerS": {"median": round(statistics.median(sp), 1), "p90": round(sorted(sp)[int(len(sp) * 0.9)], 1)} if sp else None,
                  "wordsPerS": round(len(words) / span, 2), "words": len(words), "firstWordS": words[0]["s"]}, indent=1))

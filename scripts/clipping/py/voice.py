"""Clipping Studio: a story read by the free Kokoro voice, with a time for every word (for the captions).
    python -E -P voice.py <job.json> <model dir>
job.json: {"sentences": ["...", ...], "voice": "am_michael", "speed": 1.0, "max_seconds": 60, "out": "voice.wav",
           "gap": 0.18, "pauses": {"<sentence index>": seconds of silence before it}}
Each sentence is spoken on its own (so we know where it starts and ends); inside a sentence the words get times by
their length in letters (good enough for word-by-word captions). Stops before max_seconds (whole sentences only).
Prints one JSON line: {"seconds", "sentences": k, "words": [{"w", "s", "e"}], "spoken": [sentence...],
"starts": [start second of each spoken sentence]}."""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro


def main():
    job = json.load(open(sys.argv[1], encoding="utf-8"))
    k = Kokoro(os.path.join(sys.argv[2], "kokoro-v1.0.onnx"), os.path.join(sys.argv[2], "voices-v1.0.bin"))
    voice, speed = job.get("voice", "am_michael"), float(job.get("speed", 1.0))
    limit, gap = float(job.get("max_seconds", 60)), float(job.get("gap", 0.18))
    rate = 24000
    pauses = {int(k2): float(v) for k2, v in (job.get("pauses") or {}).items()}
    parts, words, spoken, starts, t = [], [], [], [], 0.25
    parts.append(np.zeros(int(rate * 0.25), np.float32))
    for si, sentence in enumerate(job["sentences"]):
        text = sentence.strip()
        if not text:
            continue
        pause = pauses.get(si, 0.0)
        samples, rate = k.create(text, voice=voice, speed=speed, lang="en-us")
        loud = np.where(np.abs(samples) > 0.01)[0]
        if len(loud):
            samples = samples[max(0, loud[0] - int(rate * 0.02)): loud[-1] + int(rate * 0.05)]
        dur = len(samples) / rate
        if t + pause + dur > limit - 0.2 and spoken:
            break
        if pause > 0:
            parts.append(np.zeros(int(rate * pause), np.float32))
            t += pause
        starts.append(round(t, 3))
        toks = [w for w in re.split(r"\s+", text) if w]
        weights = [max(1, len(re.sub(r"[^\w]", "", w))) + 1.5 for w in toks]
        total = sum(weights)
        s = t
        for w, wt in zip(toks, weights):
            e = s + dur * wt / total
            words.append({"w": w, "s": round(s, 3), "e": round(e, 3)})
            s = e
        parts.append(samples.astype(np.float32))
        parts.append(np.zeros(int(rate * gap), np.float32))
        spoken.append(text)
        t += dur + gap
    audio = np.concatenate(parts) if parts else np.zeros(rate, np.float32)
    sf.write(job["out"], audio, rate)
    print(json.dumps({"seconds": round(len(audio) / rate, 3), "sentences": len(spoken), "words": words, "spoken": spoken, "starts": starts}))


if __name__ == "__main__":
    main()

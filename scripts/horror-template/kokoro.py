"""Free local voices for Scary Stories (kokoro-onnx, no paid call).
    python -I kokoro.py <jobs.json> <model dir>
jobs.json: [{"text": ..., "voice": "am_michael", "speed": 1.0, "out": "path.wav"}, ...]; existing outputs are kept.
Prints one JSON line: {"<out>": seconds, ...} (leading and trailing silence trimmed)."""
import json
import os
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

jobs = json.load(open(sys.argv[1], encoding="utf-8"))
model_dir = sys.argv[2]
k = None
lengths = {}
for job in jobs:
    out = job["out"]
    if not os.path.exists(out):
        if k is None:
            k = Kokoro(os.path.join(model_dir, "kokoro-v1.0.onnx"), os.path.join(model_dir, "voices-v1.0.bin"))
        samples, rate = k.create(job["text"], voice=job["voice"], speed=job.get("speed", 1.0), lang=job.get("lang", "en-us"))
        loud = np.where(np.abs(samples) > 0.01)[0]
        if len(loud):
            samples = samples[max(0, loud[0] - int(rate * 0.02)): loud[-1] + int(rate * 0.06)]
        os.makedirs(os.path.dirname(out), exist_ok=True)
        sf.write(out, samples, rate)
    info = sf.info(out)
    lengths[out] = round(info.frames / info.samplerate, 3)
print(json.dumps(lengths))

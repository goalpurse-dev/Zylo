"""Clipping Studio clip finder: the loud moments of a stream (free, CPU).
    python -E -P energy.py <audio.wav 16 kHz mono> [window_sec]
Measures loudness every window (0.5 s), compares it with the stream's usual level around it (a rolling median of
the last ~60 s), and marks spikes: shouting, laughing, sudden loud parts. Prints one JSON line:
{"duration", "window", "spikes": [{"t": s, "z": strength, "rise": dB}], "loud": [rounded dB per window ...]}
The loudness curve is also handy for the editor's waveform."""
import json
import sys
import wave

import numpy as np


def main():
    path = sys.argv[1]
    win = float(sys.argv[2]) if len(sys.argv) > 2 else 0.5
    with wave.open(path, "rb") as f:
        rate = f.getframerate()
        a = np.frombuffer(f.readframes(f.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    n = int(rate * win)
    k = len(a) // n
    if k < 4:
        print(json.dumps({"duration": len(a) / rate, "window": win, "spikes": [], "loud": []}))
        return
    rms = np.sqrt(np.mean(a[: k * n].reshape(k, n) ** 2, axis=1) + 1e-12)
    db = 20 * np.log10(rms + 1e-9)
    # zero-crossing rate per window: laughs and shouts are "rough" (higher) compared with calm talk
    zc = np.mean(np.abs(np.diff(np.sign(a[: k * n].reshape(k, n)), axis=1)) > 0, axis=1)
    span = max(8, int(60 / win))
    base = np.array([np.median(db[max(0, i - span): i + 1]) for i in range(k)])
    spread = np.array([np.std(db[max(0, i - span): i + 1]) for i in range(k)]) + 2.0
    z = (db - base) / spread
    rise = np.concatenate([[0], np.diff(db)])
    zcz = (zc - np.median(zc)) / (np.std(zc) + 1e-6)
    score = z + 0.25 * np.clip(zcz, 0, 3) + 0.05 * np.clip(rise, 0, 20)
    spikes = []
    i = 0
    while i < k:
        if score[i] > 1.8 and db[i] > -45:
            j = i
            while j + 1 < k and score[j + 1] > 1.2:
                j += 1
            top = i + int(np.argmax(score[i: j + 1]))
            spikes.append({"t": round(top * win, 2), "z": round(float(score[top]), 2), "rise": round(float(db[top] - base[top]), 1), "len": round((j - i + 1) * win, 1)})
            i = j + 1
        else:
            i += 1
    spikes.sort(key=lambda s: -s["z"])
    print(json.dumps({"duration": round(len(a) / rate, 2), "window": win, "spikes": spikes[:80], "loud": [round(float(x), 1) for x in db]}))


if __name__ == "__main__":
    main()

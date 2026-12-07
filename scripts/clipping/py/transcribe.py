"""Clipping Studio: words with timestamps (faster-whisper, free, CPU).
    python -E -P transcribe.py <media> <out.json> [model] [start] [seconds] [transcribe|translate] [language]
model: small (captions, default) or base (the long-upload moment scan: faster). Writes
{"language", "duration", "words": [{"w", "s", "e"}], "segments": [{"s", "e", "text"}]} (times from <start>)."""
import json
import os
import subprocess
import sys
import tempfile
import time
import wave

import numpy as np

from faster_whisper import WhisperModel


def main():
    src, out = sys.argv[1], sys.argv[2]
    model = sys.argv[3] if len(sys.argv) > 3 else "small"
    start = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0
    secs = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0
    task = sys.argv[6] if len(sys.argv) > 6 and sys.argv[6] in ("transcribe", "translate") else "transcribe"
    lang = sys.argv[7] if len(sys.argv) > 7 and sys.argv[7] not in ("", "auto") else None  # None = whisper detects it
    ff = os.environ.get("FFMPEG", "ffmpeg")
    t0 = time.time()
    # the audio only, 16 kHz mono (whisper's input), just the range asked for
    wav = os.path.join(tempfile.gettempdir(), f"clip-asr-{os.getpid()}.wav")
    cmd = [ff, "-v", "error", "-y", "-ss", f"{start:.3f}"] + (["-t", f"{secs:.3f}"] if secs > 0 else []) + ["-i", src, "-vn", "-ac", "1", "-ar", "16000", wav]
    subprocess.run(cmd, check=True)
    threads = int(os.environ.get("ASR_THREADS", str(os.cpu_count() or 4)))
    m = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=threads)
    # read the wav ourselves (faster-whisper's own loader breaks with some PyAV versions)
    with wave.open(wav, "rb") as f:
        audio = np.frombuffer(f.readframes(f.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    segs, info = m.transcribe(audio, word_timestamps=True, vad_filter=True, beam_size=1 if model in ("base", "tiny") else 3, task=task, language=lang)
    words, segments = [], []
    for s in segs:
        segments.append({"s": round(s.start, 2), "e": round(s.end, 2), "text": s.text.strip()})
        for w in s.words or []:
            t = w.word.strip()
            if t:
                words.append({"w": t, "s": round(w.start, 3), "e": round(w.end, 3)})
    os.remove(wav)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"language": info.language, "duration": round(info.duration, 2), "words": words, "segments": segments}, f, ensure_ascii=False)
    print(json.dumps({"words": len(words), "language": info.language, "seconds": round(time.time() - t0, 2)}))


if __name__ == "__main__":
    main()

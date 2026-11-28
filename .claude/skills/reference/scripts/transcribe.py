# /reference, MEASURE: the spoken words of a reference video with their times, locally and free (faster-whisper,
# the small.en model this laptop already has cached). Input: a 16 kHz mono wav; output: [{"w", "start", "end"}].
#   python transcribe.py <audio.wav> <words.json>
import json, sys, wave
import numpy as np
from faster_whisper import WhisperModel

src, out = sys.argv[1], sys.argv[2]
with wave.open(src, "rb") as w:   # samples, not the file: this laptop's PyAV is newer than faster-whisper's decoder call
    data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
model = WhisperModel("small.en", device="cpu", compute_type="int8")
segs, _ = model.transcribe(data, word_timestamps=True, vad_filter=True)
words = [{"w": x.word.strip(), "start": round(x.start, 3), "end": round(x.end, 3)} for s in segs for x in (s.words or []) if x.word.strip()]
with open(out, "w", encoding="utf-8") as f:
    json.dump(words, f)
print(f"{len(words)} words")

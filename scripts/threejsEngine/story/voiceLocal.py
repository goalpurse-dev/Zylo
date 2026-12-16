# THE FREE TEST VOICE (owner 2026-11-26: no ElevenLabs while testing). Kokoro (kokoro-onnx, local, $0) speaks the
# lines; faster-whisper (local, cached small.en) times the words; the script's own words get those times (a sequence
# match, unmatched words interpolated); then the SAME pacing as the paid path (engine/voice/eleven.mjs): pauses between
# words over 0.15 s cut to 0.08 s inside a line and 0.15 s after a sentence, edges 0.04 s.
#   python voiceLocal.py <lines.json> <out dir> [--voice am_liam] [--speed 1.15] [--models <kokoro dir>]
# Writes <out>/voice.wav, <out>/words.json ([{word, start, end}] on the script's words), <out>/take_local.json.
import difflib, json, os, re, sys
import numpy as np
import soundfile as sf

args = sys.argv[1:]
opt = {args[i]: args[i + 1] for i in range(len(args)) if args[i].startswith("--") and i + 1 < len(args)}
pos = [a for i, a in enumerate(args) if not a.startswith("--") and (i == 0 or not args[i - 1].startswith("--"))]
LINES = json.load(open(pos[0], encoding="utf-8"))
OUT = pos[1]
os.makedirs(OUT, exist_ok=True)
VOICE, SPEED = opt.get("--voice", "am_liam"), float(opt.get("--speed", "1.15"))
MD = opt.get("--models", os.path.join(os.path.dirname(__file__), "..", "..", "..", "reference", "blocky-worlds", "threejs", "tts"))
GAP, MAX_GAP, EDGE, LINE_GAP = 0.08, 0.15, 0.04, 0.15

from kokoro_onnx import Kokoro
k = Kokoro(os.path.join(MD, "kokoro-v1.0.onnx"), os.path.join(MD, "voices-v1.0.bin"))
parts, sr = [], 24000
for line in LINES:
    a, sr = k.create(line, voice=VOICE, speed=SPEED, lang="en-us")
    parts.append(np.asarray(a, dtype=np.float32))
    parts.append(np.zeros(int(0.3 * sr), dtype=np.float32))
raw = np.concatenate(parts)
raw_wav = os.path.join(OUT, "voice_raw.wav")
sf.write(raw_wav, raw, sr)

# word times (whisper), then mapped onto the script's words
from faster_whisper import WhisperModel
wm = WhisperModel("small.en", device="cpu", compute_type="int8")
# (samples, not the file: this laptop's PyAV is newer than faster-whisper's decoder call)
x16 = np.interp(np.arange(0, len(raw) / sr, 1 / 16000), np.arange(len(raw)) / sr, raw).astype(np.float32)
segs, _ = wm.transcribe(x16, word_timestamps=True, language="en", vad_filter=False)
heard = [(w.word.strip(), w.start, w.end) for s in segs for w in (s.words or [])]
norm = lambda w: re.sub(r"[^a-z0-9']", "", w.lower())
script = [w for line in LINES for w in line.split()]
sm = difflib.SequenceMatcher(a=[norm(w) for w in script], b=[norm(h[0]) for h in heard], autojunk=False)
times = [None] * len(script)
for blk in sm.get_matching_blocks():
    for j in range(blk.size):
        times[blk.a + j] = (heard[blk.b + j][1], heard[blk.b + j][2])
# unmatched words: spread between their matched neighbours
i = 0
while i < len(script):
    if times[i] is None:
        j = i
        while j < len(script) and times[j] is None:
            j += 1
        t0 = times[i - 1][1] if i > 0 else 0.0
        t1 = times[j][0] if j < len(script) else len(raw) / sr
        n = j - i
        for q in range(n):
            a = t0 + (t1 - t0) * q / n
            times[i + q] = (a, a + (t1 - t0) / n * 0.9)
        i = j
    else:
        i += 1
matched = sum(1 for blk in sm.get_matching_blocks() for _ in range(blk.size))
# the pacing (eleven.mjs keepRanges): every long pause cut down, then the times moved onto the cut audio
spoken = [{"w": script[q], "s": times[q][0], "e": max(times[q][1], times[q][0] + 0.05)} for q in range(len(script))]
ranges, a = [], max(0.0, spoken[0]["s"] - EDGE)
for q in range(len(spoken) - 1):
    gap = spoken[q + 1]["s"] - spoken[q]["e"]
    keep = LINE_GAP if re.search(r"[.!?]['\")]?$", spoken[q]["w"]) else GAP
    if gap > max(MAX_GAP, keep):
        ranges.append((a, spoken[q]["e"] + keep / 2))
        a = spoken[q + 1]["s"] - keep / 2
ranges.append((a, min(len(raw) / sr, spoken[-1]["e"] + EDGE * 3)))


def remap(t):
    shift, prev = 0.0, 0.0
    for (x, y) in ranges:
        shift += x - prev
        prev = y
        if t <= y:
            return max(0.0, max(t, x) - shift)
    return prev - shift


out = np.concatenate([raw[int(x * sr):int(y * sr)] for (x, y) in ranges])
wav = os.path.join(OUT, "voice.wav")
sf.write(wav, out, sr)
words = [{"word": w["w"], "start": round(remap(w["s"]), 3), "end": round(remap(w["e"]), 3)} for w in spoken]
json.dump(words, open(os.path.join(OUT, "words.json"), "w", encoding="utf-8"))
json.dump({"text": "\n".join(LINES), "voice": f"kokoro:{VOICE}", "speed": SPEED, "matched": f"{matched}/{len(script)}", "costUsd": 0}, open(os.path.join(OUT, "take_local.json"), "w", encoding="utf-8"), indent=1)
print(json.dumps({"wav": wav, "words": len(words), "matched": f"{matched}/{len(script)}", "seconds": round(len(out) / sr, 2)}))

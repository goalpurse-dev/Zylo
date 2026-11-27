# THE CHECKED VOICE (owner 2026-11-26: "the voice says random words"). Every chunk is spoken, then TRANSCRIBED ALONE
# and compared to its own text; a chunk whose words do not match is spoken again (up to 3 tries: other speed, caps
# spelled as words, numbers as words); a chunk that still does not match fails the take (exit 2: never shipped).
# Chunks: the script's lines, a line under 4 words joined with its neighbour (never sent alone).
# The word times come from the per-chunk transcripts; the same pacing as voiceLocal.py (pauses cut to 0.08 s inside a
# chunk, 0.30 s between chunks). Writes voice.wav, words.json (the script's words), take_local.json (+ the checks).
#   python voiceChecked.py <lines.json> <out dir> [--voice am_liam] [--speed 1.0]
import difflib, json, os, re, sys
import numpy as np
import soundfile as sf

args = sys.argv[1:]
opt = {args[i]: args[i + 1] for i in range(len(args)) if args[i].startswith("--") and i + 1 < len(args)}
pos = [a for i, a in enumerate(args) if not a.startswith("--") and (i == 0 or not args[i - 1].startswith("--"))]
LINES = [l.strip() for l in json.load(open(pos[0], encoding="utf-8")) if l.strip()]
OUT = pos[1]
os.makedirs(OUT, exist_ok=True)
VOICE, SPEED = opt.get("--voice", "am_liam"), float(opt.get("--speed", "1.0"))
MD = os.path.join(os.path.dirname(__file__), "..", "..", "..", "reference", "blocky-worlds", "threejs", "tts")
GAP, CHUNK_GAP, EDGE = 0.08, 0.30, 0.04
norm = lambda w: re.sub(r"[^a-z0-9']", "", w.lower())

# chunks: short lines join a neighbour (never sent alone)
chunks = []
for l in LINES:
    if chunks and (len(l.split()) <= 6 or len(chunks[-1].split()) <= 6):   # short lines never alone (they mis-speak and mis-hear)
        chunks[-1] = chunks[-1] + " " + l
    else:
        chunks.append(l)

ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
def say_as(text, k):
    """what Kokoro is given on try k (the script's words stay the reference)"""
    t = text
    if k >= 1: t = re.sub(r"\b[A-Z]{2,}(?:'[A-Z]+)?\b", lambda m: m.group(0).capitalize(), t)   # caps -> words, not letters
    if k >= 2: t = re.sub(r"\b(\d{1,2})\b", lambda m: ONES[int(m.group(1))] if int(m.group(1)) < 20 else m.group(1), t)
    return t

from kokoro_onnx import Kokoro
from faster_whisper import WhisperModel
k = Kokoro(os.path.join(MD, "kokoro-v1.0.onnx"), os.path.join(MD, "voices-v1.0.bin"))
wm = WhisperModel("small.en", device="cpu", compute_type="int8")

def hear(a, sr):
    x16 = np.interp(np.arange(0, len(a) / sr, 1 / 16000), np.arange(len(a)) / sr, a).astype(np.float32)
    segs, _ = wm.transcribe(x16, word_timestamps=True, language="en", vad_filter=False, condition_on_previous_text=False)
    return [(w.word.strip(), w.start, w.end) for s in segs for w in (s.words or [])]

def match(text, heard):
    """the words for timing (word level) + THE CHECK on the letters (spaces out: "streetlights" = "street lights");
    a wrong or extra word drops the letter ratio below 0.93 in a normal chunk"""
    a = [norm(w) for w in text.split() if norm(w)]
    b = [norm(h[0]) for h in heard if norm(h[0])]
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    la, lb = "".join(a), "".join(b)
    ratio = difflib.SequenceMatcher(a=la, b=lb, autojunk=False).ratio()
    extra = max(0, len(lb) - len(la)) // 5   # roughly the extra words heard
    return ratio, extra, sm

checks, audio, words, sr, t_off = [], [], [], 24000, 0.0
SPEEDS = [SPEED, SPEED * 0.94, SPEED * 1.05]
for ci, text in enumerate(chunks):
    best = None
    # THE CHUNK CACHE: a chunk whose text did not change since the last take (a length fit changes a few) is reused
    import hashlib, pickle
    cdir = os.path.join(OUT, "chunk_cache"); os.makedirs(cdir, exist_ok=True)
    cf = os.path.join(cdir, hashlib.sha1(f"{VOICE}|{SPEED}|{text}".encode()).hexdigest() + ".pkl")
    if os.path.exists(cf):
        try:
            c0 = pickle.load(open(cf, "rb")); r0, e0, sm0 = match(text, c0["heard"])
            best = {"a": c0["a"], "heard": c0["heard"], "ratio": r0, "extra": e0, "sm": sm0, "try": c0["try"], "ok": c0["ok"]}; sr = c0["sr"]
        except Exception:
            best = None
    for tr in range(0 if best else 3):
        a, sr = k.create(say_as(text, tr), voice=VOICE, speed=SPEEDS[tr], lang="en-us")
        a = np.asarray(a, dtype=np.float32)
        heard = hear(a, sr)
        ratio, extra, sm = match(text, heard)
        ok = ratio >= 0.93 and extra <= max(1, len(text.split()) // 10)
        cand = {"a": a, "heard": heard, "ratio": ratio, "extra": extra, "sm": sm, "try": tr + 1, "ok": ok}
        if best is None or (ok and not best["ok"]) or ratio > best["ratio"]: best = cand
        if ok: break
    if not os.path.exists(cf):
        pickle.dump({"a": best["a"], "heard": best["heard"], "try": best["try"], "ok": best["ok"], "sr": sr}, open(cf, "wb"))
    checks.append({"chunk": ci + 1, "text": text, "heard": " ".join(h[0] for h in best["heard"]), "ratio": round(best["ratio"], 3), "extra_words": best["extra"], "tries": best["try"], "ok": best["ok"]})
    # this chunk's words onto the script's words (matched blocks; the rest spread between neighbours)
    sw = text.split(); times = [None] * len(sw)
    for blk in best["sm"].get_matching_blocks():
        for j in range(blk.size):
            h = [x for x in best["heard"] if norm(x[0])][blk.b + j]
            times[blk.a + j] = (h[1], h[2])
    q = 0
    while q < len(sw):
        if times[q] is None:
            j = q
            while j < len(sw) and times[j] is None: j += 1
            t0 = times[q - 1][1] if q > 0 else 0.0
            t1 = times[j][0] if j < len(sw) else len(best["a"]) / sr
            for m in range(j - q): a0 = t0 + (t1 - t0) * m / (j - q); times[q + m] = (a0, a0 + (t1 - t0) / (j - q) * 0.9)
            q = j
        else: q += 1
    # cut the long pauses inside the chunk
    a = best["a"]; spoken = [{"w": sw[m], "s": times[m][0], "e": max(times[m][1], times[m][0] + 0.05)} for m in range(len(sw))]
    ranges, st = [], max(0.0, spoken[0]["s"] - EDGE)
    for m in range(len(spoken) - 1):
        gap = spoken[m + 1]["s"] - spoken[m]["e"]; keep = 0.15 if re.search(r"[.!?,]['\")]?$", spoken[m]["w"]) else GAP
        if gap > max(0.15, keep): ranges.append((st, spoken[m]["e"] + keep / 2)); st = spoken[m + 1]["s"] - keep / 2
    ranges.append((st, min(len(a) / sr, spoken[-1]["e"] + EDGE * 3)))
    def remap(t):
        shift, prev = 0.0, 0.0
        for (x, y) in ranges:
            shift += x - prev; prev = y
            if t <= y: return max(0.0, max(t, x) - shift)
        return prev - shift
    cut = np.concatenate([a[int(x * sr):int(y * sr)] for (x, y) in ranges])
    for w in spoken: words.append({"word": w["w"], "start": round(t_off + remap(w["s"]), 3), "end": round(t_off + remap(w["e"]), 3)})
    audio.append(cut); audio.append(np.zeros(int(CHUNK_GAP * sr), dtype=np.float32))
    t_off += len(cut) / sr + CHUNK_GAP

out = np.concatenate(audio[:-1])
wav = os.path.join(OUT, "voice.wav"); sf.write(wav, out, sr)
json.dump(words, open(os.path.join(OUT, "words.json"), "w", encoding="utf-8"))
bad = [c for c in checks if not c["ok"]]
secs = len(out) / sr
json.dump({"text": "\n".join(LINES), "voice": f"kokoro:{VOICE}", "speed": SPEED, "chunks": len(chunks), "checks": checks, "mismatched": len(bad), "retried": sum(1 for c in checks if c["tries"] > 1),
           "seconds": round(secs, 2), "words": len(words), "wps": round(len(words) / secs, 3), "costUsd": 0}, open(os.path.join(OUT, "take_local.json"), "w", encoding="utf-8"), indent=1)
print(json.dumps({"wav": wav, "words": len(words), "seconds": round(secs, 2), "wps": round(len(words) / secs, 3), "chunks": len(chunks), "retried": sum(1 for c in checks if c["tries"] > 1), "mismatched": len(bad)}))
sys.exit(2 if bad else 0)

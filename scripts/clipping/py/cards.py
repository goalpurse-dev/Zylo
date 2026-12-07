"""Clipping Studio: the story pictures (Pillow, free).
  python -E -P cards.py text <file>                          -> {"text": "..."}  (pdf / docx / txt / md)
  python -E -P cards.py reddit <job.json> <out.png>          -> the Reddit-style post card (an original look, no logos)
  python -E -P cards.py document <job.json> <out.mp4> [ffmpeg]
      job.json: {"title", "body", "words": [{"w","s","e"}], "seconds", "width": 1080, "height": 960}
      a white page with the text, scrolling so the line being read stays in view, that line softly highlighted.
Fonts: render-worker/assets/fonts (Inter, Anton; both OFL)."""
import json
import os
import re
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.environ.get("CLIP_FONTS", os.path.join(HERE, "..", "..", "..", "render-worker", "assets", "fonts"))


def font(size, weight="Regular"):
    f = ImageFont.truetype(os.path.join(FONTS, "Inter-Variable.ttf"), size)
    try:
        f.set_variation_by_name(weight)
    except Exception:
        pass
    return f


def wrap(draw, text, f, width):
    lines = []
    for para in text.split("\n"):
        words, line = para.split(), ""
        if not words:
            lines.append("")
            continue
        for w in words:
            test = f"{line} {w}".strip()
            if draw.textlength(test, font=f) <= width or not line:
                line = test
            else:
                lines.append(line)
                line = w
        lines.append(line)
    return lines


def text_of(path):
    ext = path.rsplit(".", 1)[-1].lower()
    if ext == "pdf":
        from pypdf import PdfReader
        r = PdfReader(path)
        out = "\n".join((p.extract_text() or "") for p in r.pages[:30])
    elif ext == "docx":
        import docx
        out = "\n".join(p.text for p in docx.Document(path).paragraphs)
    else:
        out = open(path, encoding="utf-8", errors="replace").read()
    out = re.sub(r"[ \t]+", " ", out)
    out = re.sub(r"\n{3,}", "\n\n", out)
    return out.strip()[:6000]


def reddit(job, out):
    W = 980
    title, body = job.get("title", "").strip(), job.get("body", "").strip()
    sub, user = job.get("sub") or "r/stories", job.get("user") or "u/anonymous"
    probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    tf, bf, sf = font(50, "Bold"), font(34), font(28, "SemiBold")
    tl = wrap(probe, title, tf, W - 96)[:5]
    bl = wrap(probe, body, bf, W - 96)[:4] if body else []
    H = 150 + len(tl) * 62 + (24 + len(bl) * 46 if bl else 0) + 110
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, W - 1, H - 1), radius=36, fill=(255, 255, 255, 255))
    # header: a round avatar (simple face, our own drawing), the community and the poster
    d.ellipse((48, 40, 128, 120), fill=(255, 87, 34, 255))
    d.ellipse((70, 66, 82, 78), fill=(255, 255, 255, 255))
    d.ellipse((94, 66, 106, 78), fill=(255, 255, 255, 255))
    d.arc((70, 74, 106, 104), start=20, end=160, fill=(255, 255, 255, 255), width=5)
    d.text((148, 44), sub, font=sf, fill=(26, 26, 27, 255))
    d.text((148, 82), f"{user} · 6h", font=font(26), fill=(120, 124, 126, 255))
    y = 150
    for line in tl:
        d.text((48, y), line, font=tf, fill=(26, 26, 27, 255))
        y += 62
    if bl:
        y += 24
        for i, line in enumerate(bl):
            # the last line fades to grey (an opaque colour: alpha would punch a see-through hole in the card)
            col = (60, 60, 62, 255) if i < len(bl) - 1 else (150, 150, 154, 255)
            d.text((48, y), line + ("…" if i == len(bl) - 1 else ""), font=bf, fill=col)
            y += 46
    # the action row: votes, comments, share (plain shapes and numbers)
    y = H - 82
    d.rounded_rectangle((48, y, 248, y + 52), radius=26, fill=(237, 239, 241, 255))
    d.polygon([(78, y + 34), (92, y + 14), (106, y + 34)], fill=(255, 69, 0, 255))
    d.text((120, y + 9), "12.4k", font=sf, fill=(26, 26, 27, 255))
    d.rounded_rectangle((268, y, 448, y + 52), radius=26, fill=(237, 239, 241, 255))
    d.rounded_rectangle((292, y + 14, 322, y + 36), radius=6, outline=(26, 26, 27, 255), width=3)
    d.text((336, y + 9), "1.8k", font=sf, fill=(26, 26, 27, 255))
    d.rounded_rectangle((468, y, 608, y + 52), radius=26, fill=(237, 239, 241, 255))
    d.text((494, y + 9), "Share", font=sf, fill=(26, 26, 27, 255))
    img.save(out)
    print(json.dumps({"width": W, "height": H}))


def document(job, out, ff):
    W, VH = int(job.get("width", 1080)), int(job.get("height", 960))
    secs, fps = float(job["seconds"]), 30
    title, body = job.get("title", "").strip(), job.get("body", "").strip()
    PW, M = W - 100, 56
    probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    tf, bf = font(46, "Bold"), font(36)
    LH = 54
    tl = wrap(probe, title, tf, PW - 2 * M) if title else []
    blines = wrap(probe, body, bf, PW - 2 * M)
    H = 80 + len(tl) * 60 + (30 if tl else 0) + len(blines) * LH + VH
    page = Image.new("RGB", (W, H), (32, 33, 36))
    d = ImageDraw.Draw(page)
    d.rounded_rectangle((50, 40, 50 + PW, H - VH // 2), radius=18, fill=(250, 250, 247))
    y = 90
    for line in tl:
        d.text((50 + M, y), line, font=tf, fill=(20, 20, 22))
        y += 60
    if tl:
        y += 30
    line_y = []  # top y of each body line and its word count
    for line in blines:
        d.text((50 + M, y), line, font=bf, fill=(40, 40, 44))
        line_y.append((y, len(line.split())))
        y += LH
    base = np.asarray(page).copy()
    # which body line each spoken word is on (the voice reads the title first, then the body, word by word)
    title_words = len(title.split())
    words = job.get("words", [])
    starts = []
    k = 0
    for ly, cnt in line_y:
        idx = title_words + k
        starts.append((words[idx]["s"] if idx < len(words) else None, ly))
        k += cnt
    timeline = [(0.0, 60.0)] + [(s, ly) for s, ly in starts if s is not None]
    writer = subprocess.Popen([ff, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{VH}", "-r", str(fps), "-i", "-",
                               "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
    cur = 0.0
    for i in range(int(round(secs * fps))):
        t = i / fps
        # the line being read
        ly = timeline[0][1]
        for s, yy in timeline:
            if s <= t:
                ly = yy
        target = max(0.0, min(H - VH, ly - VH * 0.33))
        cur = target if i == 0 else cur + (target - cur) * 0.12  # smooth scroll
        top = int(cur)
        frame = base[top: top + VH].copy()
        hy = int(ly) - top  # (int: the first timeline entry is a float, numpy slices need ints)
        if 0 <= hy < VH - LH and t > 0.3:
            band = frame[max(0, hy - 6): hy + LH - 4, 50: 50 + PW].astype(np.int16)
            band[..., 2] = np.clip(band[..., 2] - 70, 0, 255)  # a soft yellow marker on the line being read
            frame[max(0, hy - 6): hy + LH - 4, 50: 50 + PW] = band.astype(np.uint8)
        writer.stdin.write(frame.tobytes())
    writer.stdin.close()
    writer.wait()
    print(json.dumps({"pageHeight": H, "lines": len(blines)}))


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "text":
        print(json.dumps({"text": text_of(sys.argv[2])}))
    elif cmd == "reddit":
        reddit(json.load(open(sys.argv[2], encoding="utf-8")), sys.argv[3])
    elif cmd == "document":
        document(json.load(open(sys.argv[2], encoding="utf-8")), sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else "ffmpeg")

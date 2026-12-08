"""Clipping Studio: the story pictures (Pillow, free).
  python -E -P cards.py text <file>                          -> {"text": "..."}  (pdf / docx / txt / md)
  python -E -P cards.py reddit <job.json> <out.png>          -> the post card (v2 2026-12-08: our own look, no logos)
      job.json: {"title", "user": "AskTheInternet", "avatar": <image file or null>, "width": 918}
  python -E -P cards.py popframes <card.png> <dir> <fps> <end s>  -> the card's pop-in / pop-out frames (f_0001.png...)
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


def _icons(d, x, y, s):
    """our own small award icons (drawn shapes, no logos): medal, heart, clover, diamond, flame, crown; s = icon size"""
    import math
    r = s / 2
    out = []
    # 1 gold medal with a star
    cx, cy = x + r, y + r
    d.ellipse((x, y, x + s, y + s), fill=(255, 196, 41, 255))
    d.ellipse((x + s * 0.14, y + s * 0.14, x + s * 0.86, y + s * 0.86), fill=(255, 221, 92, 255))
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r * (0.5 if i % 2 == 0 else 0.22)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d.polygon(pts, fill=(255, 255, 255, 255))
    x += s + s * 0.28
    # 2 pink heart
    _heart(d, x, y + s * 0.06, s, (255, 79, 154, 255))
    x += s + s * 0.28
    # 3 green clover
    for dx, dy in ((0.28, 0.06), (0.06, 0.3), (0.5, 0.3), (0.28, 0.52)):
        d.ellipse((x + s * dx, y + s * dy, x + s * (dx + 0.44), y + s * (dy + 0.44)), fill=(62, 201, 98, 255))
    d.ellipse((x + s * 0.4, y + s * 0.42, x + s * 0.6, y + s * 0.62), fill=(140, 235, 120, 255))
    x += s + s * 0.28
    # 4 blue diamond
    d.polygon([(x + s * 0.2, y + s * 0.12), (x + s * 0.8, y + s * 0.12), (x + s, y + s * 0.38), (x + r, y + s), (x, y + s * 0.38)], fill=(64, 156, 255, 255))
    d.polygon([(x + s * 0.2, y + s * 0.12), (x + s * 0.8, y + s * 0.12), (x + s * 0.66, y + s * 0.38), (x + s * 0.34, y + s * 0.38)], fill=(150, 205, 255, 255))
    x += s + s * 0.28
    # 5 orange flame
    d.ellipse((x + s * 0.12, y + s * 0.34, x + s * 0.88, y + s), fill=(255, 122, 41, 255))
    d.polygon([(x + s * 0.14, y + s * 0.6), (x + s * 0.5, y), (x + s * 0.86, y + s * 0.6)], fill=(255, 122, 41, 255))
    d.ellipse((x + s * 0.32, y + s * 0.56, x + s * 0.68, y + s * 0.92), fill=(255, 214, 79, 255))
    x += s + s * 0.28
    # 6 purple crown
    d.polygon([(x, y + s * 0.25), (x + s * 0.27, y + s * 0.5), (x + r, y + s * 0.12), (x + s * 0.73, y + s * 0.5), (x + s, y + s * 0.25), (x + s * 0.88, y + s * 0.85), (x + s * 0.12, y + s * 0.85)], fill=(155, 107, 255, 255))
    d.rectangle((x + s * 0.12, y + s * 0.78, x + s * 0.88, y + s * 0.92), fill=(124, 77, 230, 255))
    return out


def _heart(d, x, y, s, fill):
    d.ellipse((x, y, x + s * 0.56, y + s * 0.56), fill=fill)
    d.ellipse((x + s * 0.44, y, x + s, y + s * 0.56), fill=fill)
    d.polygon([(x + s * 0.025, y + s * 0.37), (x + s * 0.975, y + s * 0.37), (x + s / 2, y + s * 0.95)], fill=fill)


def _avatar(path, size):
    """the user's picture (centre square, round) or our generic one: a soft gradient circle with a person outline"""
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    if path and os.path.exists(path):
        try:
            im = Image.open(path).convert("RGB")
            m = min(im.size)
            im = im.crop(((im.width - m) // 2, (im.height - m) // 2, (im.width + m) // 2, (im.height + m) // 2)).resize((size, size), Image.LANCZOS)
            out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
            out.paste(im, (0, 0), mask)
            return out
        except Exception:
            pass
    g = np.linspace(0, 1, size)[None, :, None] * 0.6 + np.linspace(0, 1, size)[:, None, None] * 0.4
    a, b = np.array([255, 138, 61]), np.array([255, 79, 154])
    rgb = (a * (1 - g) + b * g).astype(np.uint8)
    im = Image.fromarray(rgb, "RGB").convert("RGBA")
    d = ImageDraw.Draw(im)
    w = (255, 255, 255, 255)
    d.ellipse((size * 0.34, size * 0.2, size * 0.66, size * 0.52), fill=w)
    d.ellipse((size * 0.18, size * 0.58, size * 0.82, size * 1.18), fill=w)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def reddit(job, out):
    """v2 (owner 2026-12-08): the white post card shown while the title is read. Drawn at 2x and scaled down (smooth
    edges); the PNG includes a soft shadow around the card (pad px each side)."""
    from PIL import ImageFilter
    S = 2
    CW = int(job.get("width", 918))
    title = re.sub(r"\s+", " ", job.get("title", "")).strip()
    user = re.sub(r"[^\w .-]", "", str(job.get("user") or "AskTheInternet")).strip()[:24] or "AskTheInternet"
    probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    P = 48 * S
    inner = CW * S - 2 * P
    # the title: as big as fits in 3 lines (64 down to 46 px)
    for size in (66, 62, 58, 54, 50, 46):
        tf = font(size * S, "ExtraBold")
        tl = wrap(probe, title, tf, inner)
        if len(tl) <= 3:
            break
    if len(tl) > 3:
        tl = tl[:3]
        while tl[2] and probe.textlength(tl[2] + "…", font=tf) > inner:
            tl[2] = tl[2].rsplit(" ", 1)[0] if " " in tl[2] else tl[2][:-1]
        tl[2] += "…"
    lh = int(size * 1.2) * S
    AV = 108 * S
    head_h = AV
    foot_h = 46 * S
    CH = P + head_h + 34 * S + len(tl) * lh + 30 * S + foot_h + 40 * S
    pad = 40 * S
    img = Image.new("RGBA", (CW * S + 2 * pad, CH + 2 * pad), (0, 0, 0, 0))
    # the soft shadow
    sh = Image.new("L", img.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((pad, pad + 14 * S, pad + CW * S, pad + CH + 14 * S), radius=44 * S, fill=95)
    sh = sh.filter(ImageFilter.GaussianBlur(20 * S))
    img.paste(Image.new("RGBA", img.size, (0, 0, 0, 255)), (0, 0), sh)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((pad, pad, pad + CW * S, pad + CH), radius=44 * S, fill=(255, 255, 255, 255))
    x0, y0 = pad + P, pad + P
    # header: avatar, name + blue verified tick, the award row
    av = _avatar(job.get("avatar"), AV)
    img.alpha_composite(av, (x0, y0))
    nf = font(42 * S, "Bold")
    nx = x0 + AV + 26 * S
    d.text((nx, y0 + 6 * S), user, font=nf, fill=(18, 18, 20, 255))
    tx = nx + int(d.textlength(user, font=nf)) + 14 * S
    ty, ts_ = y0 + 14 * S, 36 * S
    d.ellipse((tx, ty, tx + ts_, ty + ts_), fill=(29, 155, 240, 255))
    d.line([(tx + ts_ * 0.27, ty + ts_ * 0.52), (tx + ts_ * 0.44, ty + ts_ * 0.69), (tx + ts_ * 0.75, ty + ts_ * 0.34)], fill=(255, 255, 255, 255), width=int(5 * S), joint="curve")
    _icons(d, nx, y0 + 62 * S, 36 * S)
    # the title
    y = y0 + head_h + 34 * S
    for line in tl:
        d.text((x0, y), line, font=tf, fill=(10, 10, 12, 255))
        y += lh
    # footer: heart 99+, comment 99+
    y += 30 * S
    grey, gf = (120, 124, 130, 255), font(34 * S, "SemiBold")
    hs = 40 * S
    hx, hy = x0, y + 3 * S
    _heart(d, hx, hy, hs, grey)
    _heart(d, hx + 4 * S, hy + 4.5 * S, hs - 8 * S, (255, 255, 255, 255))
    d.text((hx + hs + 14 * S, y), "99+", font=gf, fill=grey)
    cx = hx + hs + 14 * S + int(d.textlength("99+", font=gf)) + 52 * S
    d.rounded_rectangle((cx, hy, cx + hs, hy + hs * 0.8), radius=int(hs * 0.3), outline=grey, width=int(3.5 * S))
    d.polygon([(cx + hs * 0.2, hy + hs * 0.72), (cx + hs * 0.44, hy + hs * 0.72), (cx + hs * 0.18, hy + hs * 1.02)], fill=grey)
    d.text((cx + hs + 14 * S, y), "99+", font=gf, fill=grey)
    img = img.resize((img.width // S, img.height // S), Image.LANCZOS)
    img.save(out)
    print(json.dumps({"width": img.width, "height": img.height, "pad": pad // S, "lines": len(tl)}))


def popframes(card, out_dir, fps, end):
    """the card's pop-in (0-0.28 s: 60% -> 106% -> 100%, fading in) and pop-out (end -> end+0.22 s: 100% -> 70%,
    fading out) as transparent PNG frames f_0001.png... on a fixed canvas the card's size (ffmpeg overlays them)"""
    im = Image.open(card).convert("RGBA")
    os.makedirs(out_dir, exist_ok=True)
    W, H = im.size
    n = int(round((end + 0.24) * fps))
    still = None
    for i in range(n):
        t = i / fps
        if t < 0.18:
            u = t / 0.18
            sc, al = 0.6 + (1.06 - 0.6) * (1 - (1 - u) ** 2), min(1.0, t / 0.1)
        elif t < 0.28:
            sc, al = 1.06 - 0.06 * (t - 0.18) / 0.1, 1.0
        elif t < end:
            sc, al = 1.0, 1.0
        else:
            u = min(1.0, (t - end) / 0.22)
            sc, al = 1.0 - 0.3 * u * u, 1.0 - u
        path = os.path.join(out_dir, f"f_{i + 1:04d}.png")
        if sc == 1.0 and al == 1.0:
            if still is None:
                still = path
                im.save(path, compress_level=1)
            else:
                import shutil
                shutil.copyfile(still, path)
            continue
        w, h = max(2, int(W * sc)), max(2, int(H * sc))
        frame = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        small = im.resize((w, h), Image.BILINEAR)
        if al < 1:
            a = np.asarray(small).copy()
            a[..., 3] = (a[..., 3].astype(np.float32) * al).astype(np.uint8)
            small = Image.fromarray(a, "RGBA")
        frame.alpha_composite(small, ((W - w) // 2, (H - h) // 2))
        frame.save(path, compress_level=1)
    print(json.dumps({"frames": n, "width": W, "height": H}))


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
    elif cmd == "popframes":
        popframes(sys.argv[2], sys.argv[3], int(sys.argv[4]), float(sys.argv[5]))
    elif cmd == "document":
        document(json.load(open(sys.argv[2], encoding="utf-8")), sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else "ffmpeg")

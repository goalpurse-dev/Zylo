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


def _font_fit(draw, text, inner, sizes, weight, max_lines):
    """the biggest size whose wrapped title fits in max_lines (else the smallest, cut with an ellipsis)"""
    for size in sizes:
        f = font(size, weight)
        lines = wrap(draw, text, f, inner)
        if len(lines) <= max_lines:
            return size, f, lines
    lines = lines[:max_lines]
    while lines[-1] and draw.textlength(lines[-1] + "…", font=f) > inner:
        lines[-1] = lines[-1].rsplit(" ", 1)[0] if " " in lines[-1] else lines[-1][:-1]
    lines[-1] += "…"
    return size, f, lines


def _round_pic(path, size, ring=0, ring_color=(255, 255, 255, 255)):
    """a picture cut into a circle (centre square), with an optional ring; our generic avatar if the file is missing"""
    pic = None
    if path and os.path.exists(path):
        try:
            im = Image.open(path).convert("RGBA")
            m = min(im.size)
            pic = im.crop(((im.width - m) // 2, (im.height - m) // 2, (im.width + m) // 2, (im.height + m) // 2)).resize((size, size), Image.LANCZOS)
        except Exception:
            pic = None
    if pic is None:
        return _avatar(None, size)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(pic, (0, 0), mask)
    if ring:
        ImageDraw.Draw(out).ellipse((ring / 2, ring / 2, size - 1 - ring / 2, size - 1 - ring / 2), outline=ring_color, width=int(ring))
    return out


def _heart_pts(x, y, s, steps=64):
    """a smooth heart (the classic curve) in a box of size s"""
    import math
    pts = []
    for i in range(steps):
        t = i / steps * 2 * math.pi
        hx = 16 * math.sin(t) ** 3
        hy = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((x + s / 2 + hx * s / 34, y + s * 0.46 - hy * s / 34))
    return pts


def _icon(d, kind, x, y, s, color, width):
    """thin outline icons for the card's footer: heart, comment, share, up, down"""
    if kind == "heart":
        pts = _heart_pts(x, y, s)
        d.line(pts + [pts[0]], fill=color, width=width, joint="curve")
    elif kind == "comment":
        d.rounded_rectangle((x, y + s * 0.06, x + s, y + s * 0.78), radius=int(s * 0.32), outline=color, width=width)
        d.line([(x + s * 0.26, y + s * 0.76), (x + s * 0.16, y + s * 0.98), (x + s * 0.46, y + s * 0.77)], fill=color, width=width, joint="curve")
    elif kind == "share":
        d.line([(x + s * 0.5, y + s * 0.62), (x + s * 0.5, y + s * 0.04)], fill=color, width=width)
        d.line([(x + s * 0.26, y + s * 0.26), (x + s * 0.5, y + s * 0.03), (x + s * 0.74, y + s * 0.26)], fill=color, width=width, joint="curve")
        d.line([(x + s * 0.12, y + s * 0.46), (x + s * 0.12, y + s * 0.92), (x + s * 0.88, y + s * 0.92), (x + s * 0.88, y + s * 0.46)], fill=color, width=width, joint="curve")
    elif kind in ("up", "down"):
        k = 1 if kind == "up" else -1
        cy = y + s / 2
        pts = [(x + s / 2, cy - k * s * 0.48), (x + s * 0.96, cy - k * s * 0.02), (x + s * 0.68, cy - k * s * 0.02), (x + s * 0.68, cy + k * s * 0.46), (x + s * 0.32, cy + k * s * 0.46), (x + s * 0.32, cy - k * s * 0.02), (x + s * 0.04, cy - k * s * 0.02)]
        if isinstance(color, tuple) and len(color) == 2:   # (fill, outline)
            d.polygon(pts, fill=color[0])
            d.line(pts + [pts[0]], fill=color[1], width=width, joint="curve")
        else:
            d.line(pts + [pts[0]], fill=color, width=width, joint="curve")


def _tick(d, x, y, s):
    """the blue verified badge (a soft scalloped circle) with a white check"""
    import math
    pts = []
    for i in range(48):
        a = i / 48 * 2 * math.pi
        r = s / 2 * (0.9 + 0.08 * math.cos(a * 8))
        pts.append((x + s / 2 + r * math.cos(a), y + s / 2 + r * math.sin(a)))
    d.polygon(pts, fill=(29, 155, 240, 255))
    d.line([(x + s * 0.29, y + s * 0.52), (x + s * 0.44, y + s * 0.66), (x + s * 0.72, y + s * 0.36)], fill=(255, 255, 255, 255), width=max(2, int(s * 0.13)), joint="curve")


def _shadow_card(cw, ch, pad, radius, S):
    """the transparent canvas with a real soft drop shadow (a wide soft one + a tight contact one)"""
    from PIL import ImageFilter
    img = Image.new("RGBA", (cw + 2 * pad, ch + 2 * pad), (0, 0, 0, 0))
    for blur, dy, alpha in ((26 * S, 18 * S, 110), (6 * S, 4 * S, 60)):
        sh = Image.new("L", img.size, 0)
        ImageDraw.Draw(sh).rounded_rectangle((pad, pad + dy, pad + cw, pad + ch + dy), radius=radius, fill=alpha)
        sh = sh.filter(ImageFilter.GaussianBlur(blur))
        img.paste(Image.new("RGBA", img.size, (0, 0, 0, 255)), (0, 0), sh)
    ImageDraw.Draw(img).rounded_rectangle((pad, pad, pad + cw, pad + ch), radius=radius, fill=(255, 255, 255, 255))
    return img


def reddit(job, out):
    """v3 (owner 2026-12-09): the start card, drawn at 2x and scaled down. Two looks:
      modern  : avatar, bold name + blue tick + grey "· 4h", a row of our glossy award icons, the title big and tight,
                a thin heart 99+ / comment 99+ / share footer
      classic : our round community icon, "r/AskTheInternet", "Posted by u/name · 4h", the title, an upvote arrow with
                a score, comments, share (our own icons, no logo)
    job: {"title", "user", "avatar": file|null, "style": "modern"|"classic", "width": 950, "art": <public/clipping/card dir>}
    The card's height fits the text; the PNG includes the soft shadow (pad px each side)."""
    S = 2
    style = job.get("style") or "modern"
    CW = int(job.get("width", 950)) * S
    art = job.get("art") or ""
    title = re.sub(r"\s+", " ", job.get("title", "")).strip() or "Untitled"
    user = re.sub(r"[^\w .-]", "", str(job.get("user") or "AskTheInternet")).strip()[:24] or "AskTheInternet"
    community = re.sub(r"[^\w]", "", str(job.get("community") or "AskTheInternet"))[:21] or "AskTheInternet"
    probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    P = 34 * S
    inner = CW - 2 * P
    ink, grey = (15, 20, 25, 255), (108, 114, 124, 255)
    pad = 48 * S
    if style == "classic":
        size, tf, tl = _font_fit(probe, title, inner, [s * S for s in (52, 49, 46, 43, 40)], "Bold", 4)
        lh = int(size * 1.17)
        AV = 64 * S
        head_h = AV
        foot_h = 52 * S
        CH = P + head_h + 22 * S + len(tl) * lh + 6 * S + 24 * S + foot_h + P
        radius = 22 * S
    else:
        size, tf, tl = _font_fit(probe, title, inner, [s * S for s in (58, 55, 52, 49, 46, 43)], "ExtraBold", 4)
        lh = int(size * 1.13)
        AV = 92 * S
        head_h = AV
        foot_h = 40 * S
        CH = P + head_h + 22 * S + len(tl) * lh + 4 * S + 22 * S + foot_h + P - 6 * S
        radius = 30 * S
    img = _shadow_card(CW, CH, pad, radius, S)
    d = ImageDraw.Draw(img)
    x0, y0 = pad + P, pad + P
    if style == "classic":
        icon = _round_pic(os.path.join(art, "community.png"), AV)
        img.alpha_composite(icon, (x0, y0))
        cf, pf = font(31 * S, "Bold"), font(26 * S, "Regular")
        nx = x0 + AV + 18 * S
        d.text((nx, y0 + 1 * S), f"r/{community}", font=cf, fill=ink)
        d.text((nx, y0 + 36 * S), f"Posted by u/{user} · 4h", font=pf, fill=grey)
        # a small "Join" pill on the right, like a real feed
        jf = font(25 * S, "Bold")
        jw = int(d.textlength("Join", font=jf)) + 36 * S
        jx = pad + CW - P - jw
        d.rounded_rectangle((jx, y0 + 10 * S, jx + jw, y0 + 54 * S), radius=22 * S, fill=(46, 125, 209, 255))
        d.text((jx + 18 * S, y0 + 16 * S), "Join", font=jf, fill=(255, 255, 255, 255))
        y = y0 + head_h + 22 * S
        for line in tl:
            d.text((x0, y), line, font=tf, fill=ink)
            y += lh
        y += 6 * S + 24 * S
        # footer pills: votes, comments, share
        bf = font(28 * S, "Bold")
        pill = (238, 240, 243, 255)
        ph, ic = 52 * S, 28 * S
        score = "12.4k"
        w1 = ic + 12 * S + int(d.textlength(score, font=bf)) + 12 * S + ic + 36 * S
        d.rounded_rectangle((x0, y, x0 + w1, y + ph), radius=ph // 2, fill=pill)
        _icon(d, "up", x0 + 18 * S, y + (ph - ic) // 2, ic, ((255, 95, 61, 255), (214, 60, 30, 255)), int(2.6 * S))
        tx = x0 + 18 * S + ic + 12 * S
        d.text((tx, y + 9 * S), score, font=bf, fill=ink)
        _icon(d, "down", tx + int(d.textlength(score, font=bf)) + 12 * S, y + (ph - ic) // 2, ic, grey, int(2.6 * S))
        x2 = x0 + w1 + 14 * S
        ctext = "1.2k"
        w2 = ic + 12 * S + int(d.textlength(ctext, font=bf)) + 36 * S
        d.rounded_rectangle((x2, y, x2 + w2, y + ph), radius=ph // 2, fill=pill)
        _icon(d, "comment", x2 + 18 * S, y + (ph - ic) // 2, ic, (60, 64, 72, 255), int(2.6 * S))
        d.text((x2 + 18 * S + ic + 12 * S, y + 9 * S), ctext, font=bf, fill=ink)
        x3 = x2 + w2 + 14 * S
        w3 = ic + 12 * S + int(d.textlength("Share", font=bf)) + 36 * S
        d.rounded_rectangle((x3, y, x3 + w3, y + ph), radius=ph // 2, fill=pill)
        _icon(d, "share", x3 + 18 * S, y + (ph - ic) // 2, ic, (60, 64, 72, 255), int(2.6 * S))
        d.text((x3 + 18 * S + ic + 12 * S, y + 9 * S), "Share", font=bf, fill=ink)
    else:
        av = _round_pic(job.get("avatar"), AV)
        img.alpha_composite(av, (x0, y0))
        nf, tf2 = font(36 * S, "Bold"), font(31 * S, "Medium")
        nx = x0 + AV + 20 * S
        d.text((nx, y0 + 2 * S), user, font=nf, fill=ink)
        tx = nx + int(d.textlength(user, font=nf)) + 10 * S
        _tick(d, tx, y0 + 8 * S, 32 * S)
        d.text((tx + 32 * S + 10 * S, y0 + 5 * S), "· 4h", font=tf2, fill=grey)
        # the award row: our glossy icons
        ax, ay, asz = nx, y0 + 50 * S, 36 * S
        names = ["medal", "heart", "trophy", "rocket", "gem", "star", "crown", "flame", "bolt", "clover"]
        for n in names:
            if ax + asz > pad + CW - P:
                break
            p = os.path.join(art, "awards", f"{n}.png")
            if os.path.exists(p):
                ic = Image.open(p).convert("RGBA").resize((asz, asz), Image.LANCZOS)
                img.alpha_composite(ic, (int(ax), int(ay)))
            ax += asz + 5 * S
        y = y0 + head_h + 22 * S
        for line in tl:
            d.text((x0, y - int(size * 0.06)), line, font=tf, fill=ink)
            y += lh
        y += 4 * S + 22 * S
        ff = font(29 * S, "SemiBold")
        ic = 34 * S
        _icon(d, "heart", x0, y + 2 * S, ic, grey, int(2.6 * S))
        d.text((x0 + ic + 10 * S, y + 1 * S), "99+", font=ff, fill=grey)
        cx = x0 + ic + 10 * S + int(d.textlength("99+", font=ff)) + 40 * S
        _icon(d, "comment", cx, y + 2 * S, ic, grey, int(2.6 * S))
        d.text((cx + ic + 10 * S, y + 1 * S), "99+", font=ff, fill=grey)
        sw = int(d.textlength("Share", font=ff))
        sx = pad + CW - P - sw - ic - 10 * S
        _icon(d, "share", sx, y + 1 * S, ic, grey, int(2.6 * S))
        d.text((sx + ic + 10 * S, y + 1 * S), "Share", font=ff, fill=grey)
    img = img.resize((img.width // S, img.height // S), Image.LANCZOS)
    img.save(out)
    print(json.dumps({"width": img.width, "height": img.height, "pad": pad // S, "lines": len(tl), "style": style}))


def popframes(card, out_dir, fps, end):
    """the card's pop-in with a small bounce (0-0.38 s: 55% -> 108% -> 97% -> 100%, fading in over 0.1 s) and pop-out
    (end -> end+0.22 s: 100% -> 70%, fading out) as transparent PNG frames f_0001.png... on a fixed canvas the card's
    size (ffmpeg overlays them)"""
    im = Image.open(card).convert("RGBA")
    os.makedirs(out_dir, exist_ok=True)
    W, H = im.size
    n = int(round((end + 0.24) * fps))
    still = None
    ease = lambda u: 1 - (1 - u) ** 3
    for i in range(n):
        t = i / fps
        if t < 0.16:
            u = t / 0.16
            sc, al = 0.55 + (1.08 - 0.55) * ease(u), min(1.0, t / 0.1)
        elif t < 0.28:
            u = (t - 0.16) / 0.12
            sc, al = 1.08 - 0.11 * ease(u), 1.0
        elif t < 0.38:
            u = (t - 0.28) / 0.1
            sc, al = 0.97 + 0.03 * ease(u), 1.0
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
        frame = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        w, h = max(2, int(W * min(sc, 1.0))), max(2, int(H * min(sc, 1.0)))
        if sc > 1.0:  # bigger than the canvas: scale up and crop the middle (the shadow pad keeps the card inside)
            big = im.resize((int(W * sc), int(H * sc)), Image.BILINEAR)
            ox, oy = (big.width - W) // 2, (big.height - H) // 2
            small, w, h = big.crop((ox, oy, ox + W, oy + H)), W, H
        else:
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

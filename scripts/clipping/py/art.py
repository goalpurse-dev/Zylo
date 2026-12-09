"""Clipping Studio editor pictures (Pillow, free).
  python -E -P art.py hook <text> <out.png>          the AI hook title card (white rounded card, bold black text)
  python -E -P art.py emoji <emoji> <out.png>        one colour emoji, 150 px (Noto Color Emoji on the worker: OFL;
                                                     the laptop uses its own Windows emoji font for local tests only)
Prints one JSON line {"out", "width", "height"} (or {"out": null} when no colour emoji font is installed)."""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.environ.get("CLIP_FONTS", os.path.join(HERE, "..", "..", "..", "render-worker", "assets", "fonts"))
EMOJI_FONTS = [
    os.environ.get("CLIP_EMOJI_FONT", ""),
    "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf",
    "C:/Windows/Fonts/seguiemj.ttf",
]


def inter(size, weight="Bold"):
    f = ImageFont.truetype(os.path.join(FONTS, "Inter-Variable.ttf"), size)
    try:
        f.set_variation_by_name(weight)
    except Exception:
        pass
    return f


def wrap(d, text, f, width):
    lines, line = [], ""
    for w in text.split():
        test = f"{line} {w}".strip()
        if d.textlength(test, font=f) <= width or not line:
            line = test
        else:
            lines.append(line)
            line = w
    if line:
        lines.append(line)
    return lines


def hook(text, out):
    W, pad = 900, 48
    size = 68
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    while True:
        f = inter(size, "Black")
        lines = wrap(probe, text, f, W - 2 * pad)
        if len(lines) <= 3 or size <= 44:
            break
        size -= 4
    lh = int(size * 1.22)
    H = pad * 2 + lh * len(lines)
    shadow = 18
    im = Image.new("RGBA", (W + shadow * 2, H + shadow * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # a soft shadow, then the white card
    for i in range(shadow, 0, -3):
        d.rounded_rectangle((shadow - i + 6, shadow - i + 10, shadow + W + i - 6, shadow + H + i + 4), radius=40 + i, fill=(0, 0, 0, int(10 * (shadow - i) / shadow) + 4))
    d.rounded_rectangle((shadow, shadow, shadow + W, shadow + H), radius=40, fill=(255, 255, 255, 255))
    y = shadow + pad
    for ln in lines:
        tw = d.textlength(ln, font=f)
        d.text((shadow + (W - tw) / 2, y), ln, font=f, fill=(12, 12, 14, 255))
        y += lh
    im.save(out)
    return {"out": out, "width": im.width, "height": im.height}


def emoji(ch, out):
    path = next((p for p in EMOJI_FONTS if p and os.path.exists(p)), None)
    if not path:
        return {"out": None}
    f = ImageFont.truetype(path, 109)  # colour bitmap fonts only come in this size
    im = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((80, 80), ch, font=f, embedded_color=True, anchor="mm")
    box = im.getbbox()
    if not box:
        return {"out": None}
    im = im.crop(box).resize((150, int(150 * (box[3] - box[1]) / max(1, box[2] - box[0]))), Image.LANCZOS)
    im.save(out)
    return {"out": out, "width": im.width, "height": im.height}


if __name__ == "__main__":
    cmd = sys.argv[1]
    print(json.dumps(hook(sys.argv[2], sys.argv[3]) if cmd == "hook" else emoji(sys.argv[2], sys.argv[3])))

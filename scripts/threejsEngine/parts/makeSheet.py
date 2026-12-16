# PARTS LIBRARY, step 5: sheets from parts/index.json. sheet_all.jpg = every part (small tiles, grouped by category,
# a title bar per category); sheet_<category>.jpg = the same at a readable size with each part's name and height.
import json, sys, os
from PIL import Image, ImageDraw, ImageFont
P = "C:/Users/Public/Zylo-threejs/reference/blocky-worlds/threejs/parts"
idx = json.load(open(f"{P}/index.json"))["items"]
try: F = ImageFont.truetype("arial.ttf", 11); FB = ImageFont.truetype("arialbd.ttf", 22)
except Exception: F = FB = ImageFont.load_default()
cats = {}
for x in idx: cats.setdefault(x["category"], []).append(x)
order = sorted(cats, key=lambda c: -len(cats[c]))
def tile(x, s):
    try: return Image.open(f"{P}/{x['thumb']}").convert("RGB").resize((s, s))
    except Exception: return Image.new("RGB", (s, s), (255, 220, 220))
# all, small tiles
T, W = 64, 60
rows = sum(1 + (len(cats[c]) + W - 1) // W for c in order)
im = Image.new("RGB", (T * W, rows * T + 40), (250, 250, 250)); d = ImageDraw.Draw(im)
d.text((8, 8), f"PARTS LIBRARY: {len(idx)} parts in {len(order)} categories", fill=(0, 0, 0), font=FB)
y = 40
for c in order:
    d.rectangle([0, y, T * W, y + T], fill=(40, 40, 48)); d.text((10, y + 20), f"{c}  ({len(cats[c])})", fill=(255, 255, 255), font=FB); y += T
    for i, x in enumerate(cats[c]):
        im.paste(tile(x, T), ((i % W) * T, y + (i // W) * T))
    y += ((len(cats[c]) + W - 1) // W) * T
im.save(f"{P}/sheet_all.jpg", quality=88)
# per category, readable
S, W2 = 128, 16
for c in order:
    L = cats[c]; h = ((len(L) + W2 - 1) // W2) * (S + 26)
    im = Image.new("RGB", (S * W2, h), (250, 250, 250)); d = ImageDraw.Draw(im)
    for i, x in enumerate(L):
        X, Y = (i % W2) * S, (i // W2) * (S + 26); im.paste(tile(x, S), (X, Y))
        d.text((X + 3, Y + S + 1), x["name"][:22], fill=(0, 0, 0), font=F); d.text((X + 3, Y + S + 13), f"{x['size'][2]:.2f} m  {x['pack'][:12]}", fill=(110, 110, 110), font=F)
    im.save(f"{P}/sheet_{c}.jpg", quality=88)
print("sheets", len(order) + 1, im.size)

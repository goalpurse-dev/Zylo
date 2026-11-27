# PARTS LIBRARY: our toy palette = the colours the Three.js engine already uses (places, things, place kit, extra props,
# city), most used first, each kept only if it differs clearly (Lab distance > 9) from the ones already kept; max 48.
import re, json, collections, sys
ROOT = "C:/Users/Public/Zylo-threejs/scripts/threejsEngine"
FILES = ["page/places.js", "page/things.js", "page/city.js", "page/sets.js", "page/monsters.js", "order/placeKit.mjs", "port/propsExtra.mjs"]
cnt = collections.Counter()
for f in FILES:
    try: s = open(f"{ROOT}/{f}", encoding="utf8").read()
    except FileNotFoundError: continue
    for h in re.findall(r"#[0-9A-Fa-f]{6}\b", s): cnt[h.upper()] += 1

def lin(c): c /= 255; return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def lab(h):
    r, g, b = (lin(int(h[i:i + 2], 16)) for i in (1, 3, 5))
    x, y, z = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    return (116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z)))
def de(a, b): return sum((p - q) ** 2 for p, q in zip(a, b)) ** 0.5
pal = []
for h, n in cnt.most_common():
    L = lab(h)
    if all(de(L, lab(p)) > 9 for p in pal): pal.append(h)
    if len(pal) >= 48: break
json.dump({"source": FILES, "colours": pal}, open("C:/Users/Public/Zylo-threejs/reference/blocky-worlds/threejs/parts/palette.json", "w"), indent=1)
print(len(cnt), "engine colours ->", len(pal), "palette"); print(" ".join(pal))

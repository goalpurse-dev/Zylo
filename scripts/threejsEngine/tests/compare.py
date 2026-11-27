# Blender vs Three.js stills, by numbers: silhouette IoU (pixels that differ from the backdrop), mean luminance and
# mean colour inside the shared silhouette, colour difference (deltaE76 in Lab) per 3x4 grid cell, plus a side-by-side
# image. Usage: python compare.py <out.json> <sheet.jpg> <blender.png> <three.png> [<blender2> <three2> ...]
import json, sys
import numpy as np
from PIL import Image, ImageDraw


def lab(a):
    a = a / 255.0
    a = np.where(a > 0.04045, ((a + 0.055) / 1.055) ** 2.4, a / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = a @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def mask(a):
    """the subject: pixels far from the backdrop colour (median of the top 6% rows)"""
    bg = np.median(a[: max(2, a.shape[0] // 16)].reshape(-1, 3), 0)
    d = np.abs(a.astype(float) - bg).sum(-1)
    return d > 40


out, rows, tiles = sys.argv[1], [], []
sheet = sys.argv[2]
pairs = sys.argv[3:]
for i in range(0, len(pairs), 2):
    A = np.asarray(Image.open(pairs[i]).convert("RGB"))
    B = np.asarray(Image.open(pairs[i + 1]).convert("RGB").resize((A.shape[1], A.shape[0])))
    ma, mb = mask(A), mask(B)
    iou = float((ma & mb).sum() / max(1, (ma | mb).sum()))
    both = ma & mb
    La, Lb = lab(A.astype(float)), lab(B.astype(float))
    dE = np.sqrt(((La - Lb) ** 2).sum(-1))
    H, W = A.shape[:2]
    grid = [[round(float(dE[r * H // 4:(r + 1) * H // 4, c * W // 3:(c + 1) * W // 3].mean()), 1) for c in range(3)] for r in range(4)]
    row = {"blender": pairs[i], "three": pairs[i + 1], "silhouetteIoU": round(iou, 3),
           "lumBlender": round(float(La[..., 0][both].mean()), 1) if both.any() else None, "lumThree": round(float(Lb[..., 0][both].mean()), 1) if both.any() else None,
           "chromaBlender": round(float(np.hypot(La[..., 1], La[..., 2])[both].mean()), 1) if both.any() else None,
           "chromaThree": round(float(np.hypot(Lb[..., 1], Lb[..., 2])[both].mean()), 1) if both.any() else None,
           "deltaE_subject": round(float(dE[both].mean()), 1) if both.any() else None, "deltaE_all": round(float(dE.mean()), 1),
           "bgLumBlender": round(float(La[..., 0][~ma].mean()), 1), "bgLumThree": round(float(Lb[..., 0][~mb].mean()), 1), "grid": grid}
    rows.append(row)
    t = Image.new("RGB", (W * 2 + 8, H + 40), (20, 22, 28))
    t.paste(Image.fromarray(A), (0, 40)); t.paste(Image.fromarray(B), (W + 8, 40))
    d = ImageDraw.Draw(t)
    d.text((6, 4), "BLENDER", fill=(255, 200, 120)); d.text((W + 14, 4), "THREE.JS", fill=(120, 220, 255))
    d.text((6, 20), "IoU %.2f  dE %.1f  L %.0f/%.0f  C %.0f/%.0f" % (iou, row["deltaE_subject"] or 0, row["lumBlender"] or 0, row["lumThree"] or 0, row["chromaBlender"] or 0, row["chromaThree"] or 0), fill=(230, 230, 230))
    tiles.append(t)
cols = 3 if len(tiles) > 4 else len(tiles)
tw, th = tiles[0].size
S = Image.new("RGB", (tw * cols, th * ((len(tiles) + cols - 1) // cols)), (10, 10, 12))
for k, t in enumerate(tiles):
    S.paste(t, ((k % cols) * tw, (k // cols) * th))
S.save(sheet, quality=88)
summary = {k: round(float(np.mean([r[k] for r in rows if r[k] is not None])), 3) for k in ("silhouetteIoU", "deltaE_subject", "deltaE_all", "lumBlender", "lumThree", "chromaBlender", "chromaThree", "bgLumBlender", "bgLumThree")}
json.dump({"summary": summary, "rows": rows}, open(out, "w"), indent=1)
print(json.dumps(summary))
for r in rows:
    print("%-34s IoU %.3f dE %5.1f  L %5.1f/%5.1f  C %5.1f/%5.1f  bgL %5.1f/%5.1f" % (r["blender"].split("/")[-1].split("\\")[-1], r["silhouetteIoU"], r["deltaE_subject"] or 0, r["lumBlender"] or 0, r["lumThree"] or 0, r["chromaBlender"] or 0, r["chromaThree"] or 0, r["bgLumBlender"], r["bgLumThree"]))

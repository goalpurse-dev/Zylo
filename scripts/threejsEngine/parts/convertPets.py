# ANIMALS INTO THE PARTS LIBRARY (owner 2026-11-28: "Animals are story things. Check whether the downloaded packs have
# animals that were left out with the character packs, and bring them in."). Kenney Cube Pets (CC0, licence file in the
# download) was left out as "characters"; these are animals. No Blender needed: each GLB already has the toy look; its
# one texture (colormap.png) is embedded, a root node scales it to the animal's REAL size (metres, like every part),
# origin at the base centre, front = +Z (glTF), and the pack file lists it as category "animal".
#   python convertPets.py
import json, struct, os, math

SRC = "C:/Users/Public/Zylo/reference/blocky-worlds/assets-incoming/_unpacked/kenney_cube-pets_1.0"
OUT = "C:/Users/Public/Zylo-threejs/reference/blocky-worlds/threejs/parts"
PACK = "kenney_cube_pets"
# real height in metres (standing, to the top of the head); the toy proportions are kept
REAL_H = {"beaver": 0.4, "bee": 0.12, "bunny": 0.35, "cat": 0.3, "caterpillar": 0.1, "chick": 0.4, "cow": 1.5, "crab": 0.2,
          "deer": 1.4, "dog": 0.6, "elephant": 3.0, "fish": 0.3, "fox": 0.5, "giraffe": 4.8, "hog": 0.9, "koala": 0.7,
          "lion": 1.2, "monkey": 0.8, "panda": 1.2, "parrot": 0.4, "penguin": 0.8, "pig": 0.9, "polar": 1.6, "tiger": 1.1}
# the words a story uses for each (the index matches the head word of "a plain brown hen")
TAGS = {"chick": ["chicken", "hen", "rooster", "chick"], "hog": ["hog", "boar", "pig"], "pig": ["pig", "piglet"], "polar": ["polar", "bear"],
        "bunny": ["bunny", "rabbit", "hare"], "cow": ["cow", "bull", "calf"], "dog": ["dog", "puppy"], "cat": ["cat", "kitten"],
        "parrot": ["parrot", "bird"], "fish": ["fish"], "panda": ["panda", "bear"]}

def mat(n):
    if "matrix" in n: m = n["matrix"]; return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    t = n.get("translation", [0, 0, 0]); q = n.get("rotation", [0, 0, 0, 1]); s = n.get("scale", [1, 1, 1])
    x, y, z, w = q
    R = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    return [[R[r][0] * s[0], R[r][1] * s[1], R[r][2] * s[2], t[r]] for r in range(3)] + [[0, 0, 0, 1]]
def mul(a, b): return [[sum(a[r][k] * b[k][c] for k in range(4)) for c in range(4)] for r in range(4)]
def app(m, p): return [sum(m[r][k] * (p + [1])[k] for k in range(4)) for r in range(3)]

def bbox(j):
    lo, hi = [1e9] * 3, [-1e9] * 3
    def walk(i, M):
        n = j["nodes"][i]; M2 = mul(M, mat(n))
        if "mesh" in n:
            for pr in j["meshes"][n["mesh"]]["primitives"]:
                a = j["accessors"][pr["attributes"]["POSITION"]]
                for cx in (a["min"][0], a["max"][0]):
                    for cy in (a["min"][1], a["max"][1]):
                        for cz in (a["min"][2], a["max"][2]):
                            p = app(M2, [cx, cy, cz])
                            for k in range(3): lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k])
        for c in n.get("children", []): walk(c, M2)
    I = [[1 if r == c else 0 for c in range(4)] for r in range(4)]
    for i in j["scenes"][j.get("scene", 0)]["nodes"]: walk(i, I)
    return lo, hi

def convert(src, name, png):
    b = open(src, "rb").read()
    jl = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + jl]); rest = b[20 + jl:]
    bl = struct.unpack("<I", rest[0:4])[0]; binc = bytearray(rest[8:8 + bl])
    while len(binc) % 4: binc.append(0)
    off = len(binc); binc += png
    while len(binc) % 4: binc.append(0)
    j["bufferViews"].append({"buffer": 0, "byteOffset": off, "byteLength": len(png)})
    j["images"] = [{"bufferView": len(j["bufferViews"]) - 1, "mimeType": "image/png", "name": "colormap"}]
    j["buffers"][0]["byteLength"] = len(binc)
    for m in j.get("materials", []):   # the texture transform extension is not needed (identity) and not every loader has it
        t = m.get("pbrMetallicRoughness", {}).get("baseColorTexture")
        if t and "extensions" in t: t.pop("extensions")
    j.pop("extensionsUsed", None); j.pop("extensionsRequired", None)
    lo, hi = bbox(j)
    h = hi[1] - lo[1]; k = REAL_H[name] / h
    # one root: scale to real size, base on the ground, centred
    sc = j["scenes"][j.get("scene", 0)]
    j["nodes"].append({"name": f"{name}_root", "scale": [k, k, k], "translation": [-(lo[0] + hi[0]) / 2 * k, -lo[1] * k, -(lo[2] + hi[2]) / 2 * k], "children": sc["nodes"]})
    sc["nodes"] = [len(j["nodes"]) - 1]
    js = json.dumps(j, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    out = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binc)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(binc), 0x004E4942) + bytes(binc)
    return out, [round((hi[0] - lo[0]) * k, 3), round((hi[2] - lo[2]) * k, 3), round(h * k, 3)]   # size [w, d, h] (x, depth, up)

png = open(f"{SRC}/Models/GLB format/Textures/colormap.png", "rb").read()
os.makedirs(f"{OUT}/glb/{PACK}", exist_ok=True)
items = []
for f in sorted(os.listdir(f"{SRC}/Models/GLB format")):
    if not f.endswith(".glb"): continue
    name = f[:-4].replace("animal-", "")
    if name not in REAL_H: continue
    data, size = convert(f"{SRC}/Models/GLB format/{f}", name, png)
    pid = f"{PACK}/animal_{name}"
    open(f"{OUT}/glb/{pid}.glb", "wb").write(data)
    items.append({"id": pid, "name": f"animal {name}", "pack": PACK, "category": "animal", "src": f"{SRC}/Models/GLB format/{f}", "size": size, "scale": None, "scaleFrom": "real height (convertPets.py)",
                  "tags": TAGS.get(name, [name]), "attach": ["ground"] + (["hand"] if max(size) <= 0.7 else []), "colours": None, "glow": False, "tris": None, "glb": f"glb/{pid}.glb", "thumb": None, "what": f"a {name} (animal)"})
json.dump({"pack": PACK, "licence": {"file": "kenney_cube-pets_1.0/License.txt", "says": "CC0, personal and commercial use"}, "factor": None, "items": items}, open(f"{OUT}/pack_{PACK}.json", "w"), indent=1)
print(len(items), "animals:", ", ".join(f"{x['name'][7:]} {x['size'][2]} m" for x in items))

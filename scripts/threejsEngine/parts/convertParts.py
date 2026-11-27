# PARTS LIBRARY, step 2 (Blender, one run per pack):
#   blender -b --factory-startup -P convertParts.py -- <manifest.json> <pack> <outdir> <palette.json>
# Each model: import -> every mesh baked into ONE mesh in world space -> every face gets ONE flat colour from our
# palette (colour atlases sampled per face, photo textures averaged per material, emissive kept as glow) -> heavy
# meshes thinned to 20k triangles -> origin at the base centre, front = -Y (Blender) = +Z (glTF) -> real-world size
# (one factor per pack from items whose size we know, + per-item fixes) -> GLB + a 160 px thumbnail + its tags.
import bpy, bmesh, sys, os, json, math, re, traceback
from mathutils import Vector, Matrix
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:]
MAN, PACK, OUT, PALF = argv[:4]
ITEMS = [x for x in json.load(open(MAN))["items"] if x["pack"] == PACK]
if len(argv) > 4: ITEMS = ITEMS[: int(argv[4])]
PAL = json.load(open(PALF))["colours"]
os.makedirs(f"{OUT}/glb/{PACK}", exist_ok=True); os.makedirs(f"{OUT}/thumbs/{PACK}", exist_ok=True)

def s2l(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def l2s(c): c = max(0.0, min(1.0, c)); return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
def lab_s(rgb):  # sRGB 0..1 -> Lab
    r, g, b = (s2l(v) for v in rgb)
    x, y, z = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    return np.array([116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))])
PAL_RGB = [tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)) for h in PAL]
PAL_LAB = np.array([lab_s(c) for c in PAL_RGB])
def snap(rgb_s):
    d = np.linalg.norm(PAL_LAB - lab_s(rgb_s), axis=1); return int(np.argmin(d))

IMG = {}
def img_arr(im):
    if im.name not in IMG:
        w, h = im.size
        if w * h > 1024 * 1024:   # a photo texture (Poly Haven 2k-4k): read a 64 px copy, one mean colour per material
            cp = im.copy(); cp.scale(64, 64); a4 = np.array(cp.pixels[:], dtype=np.float32).reshape(64, 64, cp.channels); a = a4[:, :, :3]
            solid = a4[:, :, 3].reshape(-1) > 0.5 if cp.channels == 4 else np.ones(64 * 64, bool)   # leaves: only the solid pixels
            px = a.reshape(-1, 3)[solid] if solid.any() else a.reshape(-1, 3)
            bpy.data.images.remove(cp); IMG[im.name] = (a, False, px.mean(axis=0)); return IMG[im.name]
        if w == 0 or h == 0: IMG[im.name] = None
        else:
            a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, im.channels)[:, :, :3]
            if im.colorspace_settings.name not in ("sRGB",) and im.is_float: a = np.vectorize(l2s)(a)
            small = a[:: max(1, h // 64), :: max(1, w // 64)].reshape(-1, 3)
            uniq = len(np.unique((small * 31).astype(np.int32), axis=0))
            IMG[im.name] = (a, w <= 512 or uniq < 80, a.reshape(-1, 3).mean(axis=0))  # atlas? (Kenney colormaps) else photo
    return IMG[im.name]

def mat_info(m):
    """-> (base sRGB, image or None, emissive sRGB or None)"""
    if m is None: return ((0.8, 0.8, 0.8), None, None)
    base, img, emi = tuple(l2s(v) for v in m.diffuse_color[:3]), None, None
    if m.use_nodes and m.node_tree:
        bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bc = bsdf.inputs["Base Color"]
            base = tuple(l2s(v) for v in bc.default_value[:3])
            if bc.is_linked:
                n = bc.links[0].from_node
                for _ in range(4):  # through mix / multiply nodes to the image
                    if n.type == "TEX_IMAGE": break
                    ins = [i for i in n.inputs if i.is_linked]
                    if not ins: break
                    n = ins[0].links[0].from_node
                if n.type == "TEX_IMAGE" and n.image: img = n.image
            es = bsdf.inputs.get("Emission Strength"); ec = bsdf.inputs.get("Emission Color") or bsdf.inputs.get("Emission")
            if es and ec and es.default_value > 0.5 and max(ec.default_value[:3]) > 0.3: emi = tuple(l2s(v) for v in ec.default_value[:3])
    return (base, img, emi)

def sample(arr, uv):
    a = arr[0]; h, w = a.shape[:2]
    x = int((uv[0] % 1.0) * (w - 1)); y = int((uv[1] % 1.0) * (h - 1))
    return a[y, x]

# known real heights (m): first matching word wins (specific before general)
KNOWN = [
    (r"lamp_?post|street_?lamp|streetlight|light_?post", 4.2), (r"traffic_?light", 3.6), (r"skyscraper", 40), (r"building|house|shop|store", 8),
    (r"doorway|door_?frame", 2.3), (r"door", 2.1), (r"wall", 3.0), (r"fence", 1.1), (r"tree", 6.0), (r"bush|shrub", 0.9),
    (r"bunk", 1.6), (r"bookcase|bookshelf", 1.9), (r"fridge|refrigerator", 1.8), (r"wardrobe|closet", 2.0), (r"desk|table", 0.75), (r"chair", 0.9),
    (r"stool", 0.65), (r"bench", 0.85), (r"sofa|couch|lounge", 0.85), (r"bed", 0.6), (r"toilet", 0.8), (r"bathtub", 0.6),
    (r"barrel", 1.0), (r"crate", 0.75), (r"grave|tomb", 0.9), (r"bus\b|bus_", 3.2), (r"truck", 2.8), (r"\bcar\b|sedan|taxi|police|hatchback|suv", 1.6),
    (r"pumpkin", 0.35), (r"apple|orange|lemon|tomato", 0.09), (r"banana|carrot", 0.2), (r"burger|sandwich", 0.11), (r"cake", 0.25),
    (r"mug|cup", 0.1), (r"plate", 0.03), (r"pizza", 0.04), (r"bottle", 0.3), (r"chest", 0.6), (r"mailbox", 1.2), (r"hydrant", 0.8),
    (r"trash|bin|can\b", 1.0),
]
def known_h(name):
    n = name.lower()
    for pat, h in KNOWN:
        if re.search(pat, n): return h
    return None

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    IMG.clear()

def import_any(src):
    ext = os.path.splitext(src)[1].lower()
    if ext in (".glb", ".gltf"): bpy.ops.import_scene.gltf(filepath=src)
    elif ext == ".fbx": bpy.ops.import_scene.fbx(filepath=src)
    elif ext == ".obj": bpy.ops.wm.obj_import(filepath=src)
    else: raise RuntimeError("format " + ext)

PMATS = {}
def pmat(i, glow):
    key = (i, glow)
    if key not in PMATS or PMATS[key].name not in bpy.data.materials:
        m = bpy.data.materials.new(("E_" if glow else "P_") + PAL[i][1:]); m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]; c = PAL_RGB[i]
        b.inputs["Base Color"].default_value = (s2l(c[0]), s2l(c[1]), s2l(c[2]), 1); b.inputs["Roughness"].default_value = 0.6; b.inputs["Metallic"].default_value = 0
        if glow: b.inputs["Emission Color"].default_value = (s2l(c[0]), s2l(c[1]), s2l(c[2]), 1); b.inputs["Emission Strength"].default_value = 3.0
        m.diffuse_color = (s2l(c[0]), s2l(c[1]), s2l(c[2]), 1)
        PMATS[key] = m
    return PMATS[key]

def build(item):
    """import + bake into one mesh with palette faces; -> (mesh datablock, native dims, colours used, tris)"""
    clear(); PMATS.clear()
    import_any(item["src"])
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new(); used = {}; slot_of = {}
    for ob in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        ev = ob.evaluated_get(dg); me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        me.transform(ob.matrix_world)
        if len(me.polygons) > 40000:   # thin a heavy mesh BEFORE colouring it (face loop in Python)
            tmp = bpy.data.objects.new("_thin", me); bpy.context.scene.collection.objects.link(tmp)
            md = tmp.modifiers.new("d", "DECIMATE"); md.ratio = 40000 / len(me.polygons)
            dg2 = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg2), preserve_all_data_layers=True, depsgraph=dg2)
            bpy.data.objects.remove(tmp); bpy.data.meshes.remove(me); me = me2
        uvl = me.uv_layers.active.data if me.uv_layers.active else None
        cattr = me.color_attributes.active_color if me.color_attributes else None
        infos = [mat_info(s.material) for s in ob.material_slots] or [mat_info(None)]
        for p in me.polygons:
            base, img, emi = infos[min(p.material_index, len(infos) - 1)]
            col = base
            if img is not None:
                arr = img_arr(img)
                if arr is not None:
                    if arr[1] and uvl is not None:
                        uvs = [uvl[li].uv for li in p.loop_indices]; cu = sum((Vector(u) for u in uvs), Vector((0, 0))) / len(uvs)
                        pts = [cu] + [cu.lerp(Vector(u), 0.7) for u in uvs[:4]]
                        col = tuple(np.mean([sample(arr, q) for q in pts], axis=0))
                    else: col = tuple(arr[2])
                    col = tuple(c * b for c, b in zip(col, base))
            elif cattr is not None and cattr.domain == "CORNER":
                vc = np.mean([list(cattr.data[li].color_srgb[:3]) for li in p.loop_indices], axis=0); col = tuple(c * b for c, b in zip(vc, base))
            glow = emi is not None
            i = snap(emi if glow else col)
            key = (i, glow)
            if key not in slot_of: slot_of[key] = len(slot_of)
            p.material_index = 0  # set below through bmesh
            used[PAL[i]] = used.get(PAL[i], 0) + 1
            p.material_index = slot_of[key]
        # material_index refers to slot_of order; bmesh keeps it
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    if len(bm.faces) == 0: bm.free(); raise RuntimeError("no faces")
    out = bpy.data.meshes.new(item["id"].split("/")[1])
    bm.to_mesh(out); bm.free()
    for (i, glow), s in sorted(slot_of.items(), key=lambda kv: kv[1]): out.materials.append(pmat(i, glow))
    # base centre at the origin
    vs = np.array([v.co[:] for v in out.vertices])
    lo, hi = vs.min(axis=0), vs.max(axis=0)
    out.transform(Matrix.Translation(Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))))
    dims = (hi - lo).tolist()
    tris = sum(len(p.vertices) - 2 for p in out.polygons)
    return out, dims, used, tris

def thin(ob, tris):
    if tris <= 20000: return tris
    md = ob.modifiers.new("dec", "DECIMATE"); md.ratio = 20000 / tris
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier="dec")
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

def export_and_thumb(me, scale, item):
    for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o, do_unlink=True)
    me.transform(Matrix.Scale(scale, 4)); me.update()
    ob = bpy.data.objects.new("part", me); bpy.context.scene.collection.objects.link(ob)
    tris = thin(ob, sum(len(p.vertices) - 2 for p in me.polygons))
    vs = np.array([v.co[:] for v in ob.data.vertices]); lo, hi = vs.min(axis=0), vs.max(axis=0); dims = (hi - lo).tolist()
    nm = item["id"].split("/")[1]
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/glb/{PACK}/{nm}.glb", export_format="GLB", use_selection=True, export_apply=True, export_materials="EXPORT", export_texcoords=False, export_yup=True)
    # thumbnail: workbench, flat material colours, from the front-left and a bit above (front = -Y)
    sc = bpy.context.scene; sc.render.engine = "BLENDER_WORKBENCH"; sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_shadows = False; sc.render.resolution_x = sc.render.resolution_y = 160; sc.render.film_transparent = False
    sc.world = sc.world or bpy.data.worlds.new("w"); sc.world.color = (0.93, 0.93, 0.93)
    sc.display.shading.background_type = "WORLD" if hasattr(sc.display.shading, "background_type") else None
    c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = max(dims[0], dims[1], dims[2]) * 1.45
    cam = bpy.data.objects.new("cam", c); sc.collection.objects.link(cam)
    ctr = Vector((0, 0, dims[2] / 2)); d = Vector((-0.55, -1.0, 0.55)).normalized() * (max(dims) * 3 + 2)
    cam.location = ctr + d; cam.rotation_euler = (ctr - cam.location).to_track_quat("-Z", "Y").to_euler(); sc.camera = cam
    sc.render.filepath = f"{OUT}/thumbs/{PACK}/{nm}.png"; bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)
    return dims, tris

res, built = [], []
for it in ITEMS:
    try:
        me, dims, used, tris = build(it)
        me.use_fake_user = True
        built.append((it, me.name, dims, used, tris))
    except Exception as e:
        res.append({"id": it["id"], "error": str(e)[:200]})
# keep the baked meshes across clears: store them in a .blend side file? simpler: they were wiped by read_factory_settings,
# so build() must be followed directly by export in a 2-pass design -> pass A measures, pass B (below) rebuilds + exports.
dims_by = {b[0]["id"]: b[2] for b in built}
ratios = [known_h(it["name"]) / d[2] for (it, _, d, _, _) in built if known_h(it["name"]) and d[2] > 1e-4]
factor = float(np.median(ratios)) if len(ratios) >= 2 else None
if PACK.startswith("polyhaven"): factor = 1.0   # Poly Haven scans are made in real metres
for it, _, d, used, tris in built:
    kh = known_h(it["name"])
    s = factor if factor else (kh / d[2] if kh and d[2] > 1e-4 else 1.0)
    fix = None
    if kh and d[2] > 1e-4 and not PACK.startswith("polyhaven") and (d[2] * s > kh * 1.8 or d[2] * s < kh / 1.8): s, fix = kh / d[2], "own known height"
    try:
        me, _, _, _ = build(it)
        dims2, tris2 = export_and_thumb(me, s, it)
        res.append({"id": it["id"], "name": it["name"], "pack": PACK, "category": it["category"], "src": it["src"], "size": [round(v, 3) for v in dims2],
                    "scale": round(s, 5), "scaleFrom": fix or ("pack factor" if factor else ("own known height" if kh else "as made (unknown size)")),
                    "colours": sorted(used, key=lambda k: -used[k])[:6], "glow": any(m.name.startswith("E_") for m in me.materials), "tris": tris2,
                    "glb": f"glb/{PACK}/{it['id'].split('/')[1]}.glb", "thumb": f"thumbs/{PACK}/{it['id'].split('/')[1]}.png"})
    except Exception as e:
        res.append({"id": it["id"], "error": str(e)[:200]})
json.dump({"pack": PACK, "factor": factor, "ratios": len(ratios), "items": res}, open(f"{OUT}/pack_{PACK}.json", "w"), indent=1)
print("PACK", PACK, "ok", sum(1 for r in res if "glb" in r), "fail", sum(1 for r in res if "error" in r), "factor", factor)

# PARTS LIBRARY, step 3 (Blender): the GAPS the packs do not cover well, built from plain shapes in our palette, same
# rules as the imported parts (one mesh, flat palette colours, origin at the base centre, front = -Y, metres, GLB +
# thumbnail + tags).   blender -b --factory-startup -P buildGapParts.py -- <outdir> <palette.json>
import bpy, bmesh, sys, os, json, math
from mathutils import Vector, Matrix
import numpy as np

OUT, PALF = sys.argv[sys.argv.index("--") + 1:][:2]
PAL = json.load(open(PALF))["colours"]
PACK = "built"
os.makedirs(f"{OUT}/glb/{PACK}", exist_ok=True); os.makedirs(f"{OUT}/thumbs/{PACK}", exist_ok=True)
def s2l(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
MATS = {}
def mat(hexc, glow=False):
    hexc = hexc.upper()
    if hexc not in PAL: raise ValueError("not in palette " + hexc)
    k = (hexc, glow)
    if k not in MATS:
        m = bpy.data.materials.new(("E_" if glow else "P_") + hexc[1:]); m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]; c = [s2l(int(hexc[i:i + 2], 16) / 255) for i in (1, 3, 5)]
        b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Roughness"].default_value = 0.6
        if glow: b.inputs["Emission Color"].default_value = (*c, 1); b.inputs["Emission Strength"].default_value = 4.0
        m.diffuse_color = (*c, 1); MATS[k] = m
    return MATS[k]

PARTS = []
def obj_from_bm(bm, c, glow=False):
    me = bpy.data.meshes.new("p"); bm.to_mesh(me); bm.free(); me.materials.append(mat(c, glow))
    o = bpy.data.objects.new("p", me); bpy.context.scene.collection.objects.link(o); PARTS.append(o); return o
def box(at, s, c, rz=0, rx=0, glow=False):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=Vector(s), verts=bm.verts)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(rx), 3, "X") @ Matrix.Rotation(math.radians(rz), 3, "Z"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts); return obj_from_bm(bm, c, glow)
def cyl(at, r, h, c, r2=None, seg=16, rx=0, ry=0, glow=False):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(ry), 3, "Y") @ Matrix.Rotation(math.radians(rx), 3, "X"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts); return obj_from_bm(bm, c, glow)
def sph(at, r, c, sc=(1, 1, 1), glow=False, seg=14):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg // 2 + 2), radius=r)
    bmesh.ops.scale(bm, vec=Vector(sc), verts=bm.verts); bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts); return obj_from_bm(bm, c, glow)
def tube(points, radii, c, glow=False, res=10):
    """a tapered tube through points (rope, tendril, swirl, scarf tails)"""
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 1.0; cu.bevel_resolution = 3; cu.use_fill_caps = True
    sp = cu.splines.new("POLY"); sp.points.add(len(points) - 1)
    for p, q, r in zip(sp.points, points, radii): p.co = (*q, 1); p.radius = r
    o = bpy.data.objects.new("t", cu); bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    me.materials.clear(); me.materials.append(mat(c, glow)); m = bpy.data.objects.new("p", me); bpy.context.scene.collection.objects.link(m); PARTS.append(m); return m
def sheet(w, h, nx, ny, fn, c, at=(0, 0, 0)):
    """a cloth panel (flag, curtain, blanket): grid in x/z, each vertex moved by fn(u, v) -> (dx, dy, dz)"""
    bm = bmesh.new(); vs = [[bm.verts.new((u * w, 0, v * h)) for u in np.linspace(0, 1, nx)] for v in np.linspace(0, 1, ny)]
    for j in range(ny - 1):
        for i in range(nx - 1): bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    for j, v in enumerate(np.linspace(0, 1, ny)):
        for i, u in enumerate(np.linspace(0, 1, nx)): d = fn(u, v); vs[j][i].co += Vector(d)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.03)
    bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts); return obj_from_bm(bm, c)

def finish(name, category, attach, what, tags=()):
    bpy.ops.object.select_all(action="DESELECT")
    for o in PARTS: o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]; bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    vs = np.array([v.co[:] for v in ob.data.vertices]); lo, hi = vs.min(axis=0), vs.max(axis=0)
    ob.data.transform(Matrix.Translation(Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))))
    dims = (hi - lo).tolist()
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/glb/{PACK}/{name}.glb", export_format="GLB", use_selection=True, export_apply=True, export_texcoords=False, export_yup=True)
    sc = bpy.context.scene; sc.render.engine = "BLENDER_WORKBENCH"; sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "MATERIAL"
    sc.render.resolution_x = sc.render.resolution_y = 160; sc.world = sc.world or bpy.data.worlds.new("w"); sc.world.color = (0.93, 0.93, 0.93)
    c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = max(dims) * 1.45; cam = bpy.data.objects.new("cam", c); sc.collection.objects.link(cam)
    ctr = Vector((0, 0, dims[2] / 2)); cam.location = ctr + Vector((-0.55, -1.0, 0.55)).normalized() * (max(dims) * 3 + 2)
    cam.rotation_euler = (ctr - cam.location).to_track_quat("-Z", "Y").to_euler(); sc.camera = cam
    sc.render.filepath = f"{OUT}/thumbs/{PACK}/{name}.png"; bpy.ops.render.render(write_still=True)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    RES.append({"id": f"{PACK}/{name}", "name": name, "pack": PACK, "category": category, "what": what, "size": [round(v, 3) for v in dims], "scale": 1,
                "scaleFrom": "built to size", "colours": sorted({m.name[2:] and "#" + m.name[2:] for m in ob.data.materials}), "glow": any(m.name.startswith("E_") for m in ob.data.materials),
                "tris": tris, "attach": list(attach), "tags": list(tags), "glb": f"glb/{PACK}/{name}.glb", "thumb": f"thumbs/{PACK}/{name}.png", "src": "built (buildGapParts.py)"})
    for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o, do_unlink=True)
    PARTS.clear()

RES = []
bpy.ops.wm.read_factory_settings(use_empty=True)
WALL, TRIM, GLASS, WOOD, DWOOD, ROOF, STONE, DSTONE = "#D9D0C0", "#FFFFFF", "#BFE3FF", "#A0703A", "#6B4423", "#C0392B", "#8A9099", "#555555"
# ---------- building ----------
box((0, 0, 1.5), (3, 0.25, 3), WALL); box((0, -0.13, 1.6), (1.1, 0.04, 1.1), GLASS); box((0, -0.15, 1.6), (1.3, 0.04, 0.12), TRIM); box((0, -0.15, 1.6), (0.12, 0.04, 1.3), TRIM)
box((0, -0.15, 1.0), (1.4, 0.12, 0.1), TRIM); finish("wall_window", "building", ["ground"], "a wall piece with a window", ["wall", "window"])
box((-1.0, 0, 1.5), (1.0, 0.25, 3), WALL); box((1.0, 0, 1.5), (1.0, 0.25, 3), WALL); box((0, 0, 2.6), (1.0, 0.25, 0.8), WALL)
box((0, -0.02, 1.1), (0.95, 0.12, 2.2), DWOOD); sph((0.32, -0.12, 1.05), 0.05, "#E8B830"); finish("wall_door", "building", ["ground"], "a wall piece with a door", ["wall", "door"])
for s in (-1, 1): box((s * 0.9, 0, 0.75), (2.0, 3.2, 0.12), ROOF, rx=0, rz=0) if False else None
bm = bmesh.new(); v = [bm.verts.new(p) for p in [(-1.6, -1.7, 0), (1.6, -1.7, 0), (0, -1.7, 1.4), (-1.6, 1.7, 0), (1.6, 1.7, 0), (0, 1.7, 1.4)]]
for f in [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (0, 2, 5, 3)]: bm.faces.new([v[i] for i in f])
obj_from_bm(bm, ROOF); finish("roof", "building", ["on_top"], "a pointed roof", ["roof"])
box((0, 0, 0.8), (0.6, 0.6, 1.6), "#A0522D"); box((0, 0, 1.65), (0.75, 0.75, 0.12), DSTONE); finish("chimney", "building", ["on_top"], "a brick chimney", ["chimney"])
for i in range(6): box((0, i * 0.3, 0.09 + i * 0.18), (1.2, 0.3, 0.18 * (1)), STONE) if False else box((0, i * 0.3, (i + 1) * 0.18 / 2), (1.2, 0.3, (i + 1) * 0.18), STONE)
finish("stairs", "building", ["ground"], "a short flight of stairs", ["stairs", "steps"])
for x in (-1.2, 0, 1.2): box((x, 0, 0.55), (0.12, 0.12, 1.1), "#FFFFFF")
for z in (0.35, 0.85): box((0, 0, z), (2.6, 0.06, 0.12), "#FFFFFF")
finish("fence", "building", ["ground"], "a white fence piece", ["fence"])
n = 9
for i in range(n):
    a = (i / (n - 1) - 0.5); box((a * 6, 0, 0.6 + 0.5 * math.cos(a * math.pi)), (0.62, 2.0, 0.12), WOOD, rz=0)
for s in (-1, 1):
    tube([(x, s * 0.95, 1.5 + 0.5 * math.cos(x / 6 * math.pi)) for x in np.linspace(-3, 3, 12)], [0.05] * 12, DWOOD)
    for x in (-3, -1.5, 0, 1.5, 3): box((x, s * 0.95, 0.9 + 0.5 * math.cos(x / 6 * math.pi)), (0.1, 0.1, 1.2), DWOOD)
finish("bridge", "building", ["ground"], "a small wooden bridge", ["bridge"])
cyl((0, 0, 4), 1.4, 8, STONE, seg=12); cyl((0, 0, 8.15), 1.6, 0.3, DSTONE, seg=12)
for k in range(8): a = k / 8 * 2 * math.pi; box((1.45 * math.cos(a), 1.45 * math.sin(a), 8.55), (0.4, 0.4, 0.5), DSTONE, rz=math.degrees(a))
cyl((0, 0, 9.6), 1.7, 1.8, ROOF, r2=0.0, seg=12); box((0, -1.38, 5.8), (0.5, 0.12, 0.8), "#333333"); box((0, -1.38, 0.9), (0.9, 0.2, 1.8), DWOOD)
finish("tower", "building", ["ground"], "a tall stone tower", ["tower"])
# ---------- nature ----------
def lumpy(r, sc, c, at=(0, 0, 0), seed=1, rough=0.18):
    o = sph(at, r, c, sc, seg=12); rng = np.random.default_rng(seed)
    for vv in o.data.vertices: vv.co *= 1 + rough * (rng.random() - 0.5)
    return o
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=Vector((6, 3, 5)), verts=bm.verts); bmesh.ops.translate(bm, vec=Vector((0, 0, 2.5)), verts=bm.verts)
bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3); rng = np.random.default_rng(3)
for vv in bm.verts: vv.co.y += (rng.random() - 0.5) * 0.5; vv.co.x += (rng.random() - 0.5) * 0.3
obj_from_bm(bm, "#7A7A7A"); box((0, 0.3, 5.05), (6.2, 3.2, 0.2), "#4CAF50"); finish("cliff", "nature", ["ground"], "a rocky cliff face", ["cliff", "rock wall"])
lumpy(0.6, (1.2, 1, 0.8), "#8A9099", (0, 0, 0.45), seed=4); finish("rock", "nature", ["ground", "hand"], "a grey rock", ["rock", "stone", "boulder"])
cyl((0, 0, 0.02), 2.0, 0.04, "#2E6F95", seg=24); cyl((0, 0, 0.045), 1.6, 0.02, "#4F86C6", seg=24); cyl((0, 0, 0.0), 2.25, 0.06, "#8A9099", seg=24)
finish("water", "nature", ["ground"], "a pond of water", ["water", "pond", "puddle", "lake"])
o = sph((0, 0, 0), 6, "#5E8F4A", (1.3, 1.1, 0.45), seg=20)
for vv in o.data.vertices:
    if vv.co.z < 0: vv.co.z = 0
finish("hill", "nature", ["ground"], "a grassy hill", ["hill", "mound"])
o = lumpy(3, (1.2, 0.7, 0.8), "#7A7A7A", (0, 0, 1.8), seed=6, rough=0.14); sph((0, -1.9, 1.1), 1.2, "#111111", (0.9, 0.3, 1.0))
lumpy(0.5, (1, 1, 0.7), "#555555", (-1.6, -1.8, 0.2), seed=2); lumpy(0.4, (1, 1, 0.7), "#555555", (1.7, -1.7, 0.15), seed=5)
finish("cave_mouth", "nature", ["ground"], "a dark cave entrance in rock", ["cave", "cave mouth", "tunnel"])
# ---------- soft things (hang, wrap, tie on) ----------
pts = [(0.25 * math.cos(a), 0.25 * math.sin(a), 0.04 + a * 0.012) for a in np.linspace(0, 6 * math.pi, 60)]
tube(pts, [0.04] * 60, "#B8916A"); tube([(0.25, 0, 0.27), (0.4, -0.1, 0.25), (0.55, -0.2, 0.05)], [0.04] * 3, "#B8916A")
finish("rope", "soft", ["hand", "ground", "post"], "a coil of rope", ["rope", "cord", "line"])
# sized for OUR blocky characters (chunky necks), not a real neck
tube([(0.3 * math.cos(a), 0.26 * math.sin(a), 0.03 * math.sin(2 * a)) for a in np.linspace(0, 2 * math.pi, 30)], [0.085] * 30, "#C0392B")
tube([(0.1, -0.24, 0.0), (0.15, -0.32, -0.18), (0.17, -0.35, -0.42)], [0.08, 0.07, 0.07], "#C0392B"); tube([(-0.07, -0.25, 0.0), (-0.1, -0.33, -0.14), (-0.09, -0.36, -0.34)], [0.08, 0.07, 0.07], "#C0392B")
box((0.17, -0.35, -0.47), (0.15, 0.05, 0.07), "#FFFFFF"); box((-0.09, -0.36, -0.39), (0.15, 0.05, 0.07), "#FFFFFF"); finish("scarf", "soft", ["neck"], "a scarf (red)", ["scarf"])
cyl((0, 0, 1.5), 0.04, 3.0, "#8A9099"); sph((0, 0, 3.02), 0.07, "#E8B830")
sheet(1.2, 0.8, 12, 6, lambda u, v: (0, 0.12 * math.sin(u * 5) * u, 0), "#C0392B", at=(0.03, 0, 2.1)); finish("flag", "soft", ["ground", "post", "wall"], "a flag on a pole", ["flag", "banner"])
cyl((0, 0, 2.4), 0.03, 2.2, "#6B4423", rx=0, ry=90)
sheet(1.0, 2.2, 14, 6, lambda u, v: (0, 0.06 * math.sin(u * 14), 0), "#5A4A7A", at=(-1.05, 0.05, 0.15)); sheet(1.0, 2.2, 14, 6, lambda u, v: (0, 0.06 * math.sin(u * 14), 0), "#5A4A7A", at=(0.05, 0.05, 0.15))
finish("curtain", "soft", ["wall"], "a pair of curtains on a rail", ["curtain", "curtains", "drapes"])
sheet(1.6, 1.8, 14, 14, lambda u, v: (0, 0, 0), "#4F86C6")
o = PARTS[-1]
for vv in o.data.vertices:
    x, z = vv.co.x - 0.8, vv.co.z - 0.9; vv.co = Vector((x, z, 0.25 + 0.03 * math.sin(x * 8) + 0.03 * math.cos(z * 7) - (0.2 if abs(x) > 0.65 else 0) * (abs(x) - 0.65) * 3))
box((0, 0.6, 0.2), (1.2, 0.4, 0.04), "#FFFFFF") if False else None
finish("blanket", "soft", ["ground", "on_top", "hand"], "a folded-over blanket", ["blanket", "sheet", "quilt"])
# ---------- town things the packs lack (owner 2026-11-26 round 5: well, bell, clock, mailbox) ----------
cyl((0, 0, 0.45), 0.75, 0.9, "#8A9099", seg=16); cyl((0, 0, 0.92), 0.8, 0.08, "#555555", seg=16); cyl((0, 0, 0.91), 0.6, 0.04, "#2E6F95", seg=16)
for sx in (-1, 1): box((sx * 0.7, 0, 1.55), (0.1, 0.1, 1.3), "#6B4423")
box((0, 0, 2.2), (1.6, 0.1, 0.1), "#6B4423")
bm = bmesh.new(); v = [bm.verts.new(p) for p in [(-0.95, -0.6, 2.2), (0.95, -0.6, 2.2), (0, -0.0, 2.75), (-0.95, 0.6, 2.2), (0.95, 0.6, 2.2)]]
for f in [(0, 1, 2), (3, 2, 4), (0, 2, 3), (1, 4, 2)]: bm.faces.new([v[i] for i in f])
obj_from_bm(bm, "#C0392B"); tube([(0, 0, 2.18), (0, 0, 1.45)], [0.015, 0.015], "#B8916A"); cyl((0, 0, 1.35), 0.12, 0.2, "#A0703A", seg=10)
finish("well", "building", ["ground"], "an old stone well with a little roof and a bucket", ["well", "wishing well"])
cyl((0, 0, 0.32), 0.34, 0.5, "#E8B830", r2=0.22, seg=20); cyl((0, 0, 0.08), 0.38, 0.06, "#D4A83A", seg=20); sph((0, 0, 0.62), 0.12, "#D4A83A")
cyl((0, 0, 0.72), 0.05, 0.12, "#555555", seg=8); sph((0, 0, 0.0), 0.08, "#8A5A3A")
finish("bell", "prop", ["hand", "post", "ground"], "a brass bell", ["bell", "school bell"])
cyl((0, 0, 0.32), 0.3, 0.06, "#8A5A3A", rx=90, seg=24); cyl((0, -0.035, 0.32), 0.26, 0.02, "#FFFFFF", rx=90, seg=24)
for k in range(12): a = k / 12 * 2 * math.pi; box((math.sin(a) * 0.22, -0.05, 0.32 + math.cos(a) * 0.22), (0.02, 0.01, 0.04), "#333333")
box((0.0, -0.06, 0.38), (0.025, 0.01, 0.13), "#111111"); box((0.06, -0.06, 0.32), (0.13, 0.01, 0.02), "#111111")
finish("clock", "furniture", ["wall", "on_top"], "a round wall clock", ["clock", "wall clock"])
cyl((0, 0, 0.55), 0.05, 1.1, "#6B4423", seg=8); box((0, 0, 1.22), (0.3, 0.5, 0.25), "#1E3F9A")
cyl((0, 0, 1.34), 0.15, 0.5, "#1E3F9A", rx=90, seg=16); box((0.17, 0.12, 1.42), (0.03, 0.03, 0.2), "#C0392B"); box((0.17, 0.12, 1.55), (0.03, 0.12, 0.08), "#C0392B")
finish("mailbox", "prop", ["ground"], "a blue mailbox on a post with a red flag", ["mailbox", "mail box", "letterbox"])
# coat hooks (on a wall) and a chest of drawers in our toy look: the home dress
box((0, 0, 1.5), (1.4, 0.08, 0.16), "#8A5A3A")
for x in (-0.5, -0.17, 0.17, 0.5): cyl((x, -0.12, 1.5), 0.03, 0.18, "#555555", rx=90, seg=8); sph((x, -0.21, 1.52), 0.045, "#555555")
box((-0.5, -0.12, 1.05), (0.35, 0.08, 0.8), "#4F86C6"); box((0.17, -0.12, 1.1), (0.3, 0.08, 0.7), "#C0392B")
finish("coat_hooks", "furniture", ["wall"], "coat hooks on a board with coats hanging", ["coat hook", "hook", "hooks", "coat"])
box((0, 0, 0.55), (1.2, 0.55, 1.1), "#A0703A")
for z in (0.25, 0.6, 0.95): box((0, -0.28, z), (1.05, 0.03, 0.28), "#B8916A"); sph((0, -0.31, z), 0.04, "#E8B830")
finish("chest_of_drawers", "furniture", ["ground"], "a chest of drawers", ["drawer", "drawers", "dresser"])
# ---------- monster pieces ----------
DARK, DARK2, EYE, GOO = "#333333", "#5A4A7A", "#FFE27A", "#8DBF63"
lumpy(1.2, (1, 0.9, 1.1), DARK2, (0, 0, 1.3), seed=8, rough=0.1); finish("monster_body_blob", "monster", ["ground"], "a round monster body", ["body", "blob"])
o = sph((0, 0, 3), 1.0, DARK, (0.8, 0.7, 3.0), seg=16)
for vv in o.data.vertices: vv.co.x += 0.15 * math.sin(vv.co.z * 1.5)
finish("monster_body_tall", "monster", ["ground"], "a tall thin monster body", ["body", "tall", "shadow"])
for i in range(7): sph((0, i * 0.7, 0.45 + 0.12 * math.sin(i)), 0.5 - i * 0.04, GOO if i % 2 else "#5E8F4A")
finish("monster_body_worm", "monster", ["ground"], "a long worm body of segments", ["body", "worm", "snake"])
for s in (-1, 1): sph((s * 0.22, 0, 0.16), 0.16, "#FFFFFF"); sph((s * 0.22, -0.13, 0.16), 0.08, EYE, glow=True)
finish("monster_eyes", "monster", ["head", "on_top"], "a pair of glowing eyes", ["eyes", "glowing eyes"])
sph((0, 0, 0.45), 0.45, "#FFFFFF"); sph((0, -0.36, 0.45), 0.2, "#FF2020", glow=True); sph((0, -0.5, 0.45), 0.08, "#111111")
finish("monster_eye_big", "monster", ["head", "on_top"], "one big staring eye", ["eye", "big eye"])
tube([(0, 0, 0), (0.1, -0.2, 0.6), (0.15, -0.4, 1.1), (0.1, -0.6, 1.4)], [0.16, 0.14, 0.12, 0.1], DARK2)
for a in (-25, 0, 25): cyl((0.1 + 0.12 * math.sin(math.radians(a)), -0.68, 1.45), 0.05, 0.28, "#FFFFFF", r2=0.0, rx=-60, ry=a)
finish("monster_arm", "monster", ["on_body"], "a monster arm with claws", ["arm", "claw", "hand"])
pts = [(0.25 * math.sin(t * 2.2), 0.2 * math.cos(t * 1.7) - 0.2, t * 2.0) for t in np.linspace(0, 1, 16)]
tube(pts, list(np.linspace(0.16, 0.02, 16)), DARK2); finish("monster_tendril", "monster", ["on_body", "ground"], "a curling tendril", ["tendril", "tentacle", "vine"])
pts = [(r * math.cos(a), r * math.sin(a), a * 0.25) for a, r in zip(np.linspace(0, 6 * math.pi, 90), np.linspace(1.8, 0.4, 90))]
tube(pts, list(np.linspace(0.45, 0.12, 90)), "#5A4A7A"); tube([(p[0] * 0.75, p[1] * 0.75, p[2] + 0.5) for p in pts], list(np.linspace(0.3, 0.08, 90)), DARK)
finish("monster_swirl", "monster", ["ground"], "a swirling dark wind shape", ["swirl", "wind", "tornado", "vortex"])
sph((0, 0, 0.35), 0.35, "#FFE27A", glow=True); sph((0, 0, 0.35), 0.2, "#FFFFFF", glow=True); finish("monster_glow", "monster", ["on_body", "hand", "ground"], "a glowing orb of light", ["glow", "orb", "light"])
json.dump({"pack": PACK, "items": RES}, open(f"{OUT}/pack_{PACK}.json", "w"), indent=1)
print("BUILT", len(RES))

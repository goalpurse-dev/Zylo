# Three.js engine, STEP 2: runs INSIDE a local Blender (5.2.4, free, no GPU cloud). Loads an assembled shots.py (the
# same v2 character code the live engine runs), then per shot either EXPORTS a character to GLB (+ its face / pose
# tables as JSON) or RENDERS a reference still. Nothing here changes the v2 engine.
#   blender -b --factory-startup -P blenderDriver.py -- <kit tools dir> <shots.py> <out dir> <jobs.json>
import importlib.util, json, math, os, sys, time, traceback
import bpy
import mathutils

argv = sys.argv[sys.argv.index("--") + 1:]
TOOLS, SHOTS, OUT, JOBS = argv[0], argv[1], argv[2], argv[3]
sys.path.insert(0, TOOLS)
import shotkit  # noqa: E402
from rbx.core import F  # noqa: E402

spec = importlib.util.spec_from_file_location("video_shots", SHOTS)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
V = mod.V
os.makedirs(OUT, exist_ok=True)
jobs = json.load(open(JOBS, encoding="utf-8"))


def tup(v):
    if isinstance(v, (tuple, list)):
        return [tup(x) for x in v]
    if isinstance(v, dict):
        return {k: tup(x) for k, x in v.items()}
    return v


def badge_uv_and_texture(ch, png):
    """the badge logo's material maps the icon through Generated coords (x, z); glTF needs a UV map + a plain image
    texture, so: UVs from the same coords, the image saved as a PNG, the mapping nodes unlinked"""
    ob = bpy.data.objects.get(ch.name + "_badgelogo")
    if ob is None:
        return False
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
    uv = me.uv_layers.new(name="badge") if not me.uv_layers else me.uv_layers[0]
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((co.x - x0) / max(1e-6, x1 - x0), (co.z - z0) / max(1e-6, z1 - z0))
    m = ob.active_material
    nt = m.node_tree
    ti = next(x for x in nt.nodes if x.type == "TEX_IMAGE")
    for l in list(ti.inputs["Vector"].links):
        nt.links.remove(l)
    img = ti.image
    img.filepath_raw = png
    img.file_format = "PNG"
    img.save()
    return True


def joints_of(ch):
    """the pivots a character has (a ZCritter has only a root and a head)"""
    J = {"root": ch.root.name, "head": ch.head.name}
    for k in ("hip", "torso", "neck", "badge"):
        o = getattr(ch, k, None)
        if o is not None:
            J[k] = o.name
    for k, attr in (("thigh", "thigh"), ("knee", "knee"), ("shoulder", "shoulder"), ("elbow", "elbow"), ("hand", "hand")):
        d = getattr(ch, attr, None)
        if d:
            for s in ("L", "R"):
                J[k + s] = d[s].name
    return J


def do_export(job):
    ch = mod.CHARS_V2[job["char"]]
    bpy.context.view_layer.update()
    png = os.path.join(OUT, job["name"] + "_badge.png")
    has_badge = badge_uv_and_texture(ch, png)
    # export what Blender RENDERS: subdivision at its render level (the critter's fur body: viewport 2, render 3)
    for ob in ch.coll.all_objects:
        for md in getattr(ob, "modifiers", []):
            if md.type == "SUBSURF":
                md.levels = md.render_levels
    bpy.ops.object.select_all(action="DESELECT")
    names = []
    for ob in ch.coll.all_objects:
        ob.select_set(True)
        names.append(ob.name)
    path = os.path.join(OUT, job["name"] + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_apply=True, export_yup=True,
                              export_animations=False, export_extras=False, export_materials="EXPORT", export_image_format="AUTO")
    face = {k: {s: tup(list(v[s])) if not hasattr(v[s], "name") else v[s].name for s in v} for k, v in ch.F.items() if isinstance(v, dict) and k in ("eye0",)}
    meta = {
        "char": job["char"], "spec": ch.spec, "k": ch.k, "localH": ch.local_h, "eye0": face.get("eye0"),
        "joints": joints_of(ch),
        "face": {"eyes": {s: o.name for s, o in ch.F["eyes"].items()}, "lid": {s: o.name for s, o in ch.F["lid"].items()},
                 "low": {s: o.name for s, o in ch.F["low"].items()}, "brow": {s: o.name for s, o in ch.F["brow"].items()},
                 "mouth": {k: o.name for k, o in ch.F["mouth"].items()}, "blush": [o.name for o in ch.F["blush"]], "tears": ch.F["tears"].name},
        "materials": sorted({s.material.name for ob in ch.coll.all_objects if ob.type == "MESH" for s in ob.material_slots if s.material}),
        "badgeTexture": has_badge, "objects": len(names),
        "expr": tup(mod.ZC_EXPR), "poses": tup(mod.ZC_POSES),
        "hipRestZ": (ch.spec["body"]["thigh"] + ch.spec["body"]["shin"] + 0.42 + 0.1) if "thigh" in ch.spec.get("body", {}) else None,
        "hdim": list(getattr(ch, "hdim", (1, 1, 1))), "kind": getattr(ch, "mode", "normal"),
    }
    json.dump(meta, open(os.path.join(OUT, job["name"] + ".json"), "w", encoding="utf-8"), indent=1)
    return path


def do_thing(job):
    """PORT: an entity state / an animal pose: every mesh the shot built (it builds only the thing), as one posed GLB"""
    bpy.context.view_layer.update()
    for ob in bpy.context.scene.objects:
        for md in getattr(ob, "modifiers", []):
            if md.type == "SUBSURF":
                md.levels = md.render_levels
    bpy.ops.object.select_all(action="DESELECT")
    n, lo, hi = 0, [1e9] * 3, [-1e9] * 3
    for ob in bpy.context.scene.objects:
        if ob.type in ("MESH", "CURVE", "FONT") and not ob.hide_render:
            ob.select_set(True)
            n += 1
            for v in ob.bound_box:
                w = ob.matrix_world @ mathutils.Vector(v)
                for i in range(3):
                    lo[i], hi[i] = min(lo[i], w[i]), max(hi[i], w[i])
    path = os.path.join(OUT, job["name"] + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_apply=True, export_yup=True,
                              export_animations=False, export_extras=False, export_materials="EXPORT", export_image_format="AUTO")
    json.dump({"thing": job["name"], "objects": n, "bbox": [lo, hi]}, open(os.path.join(OUT, job["name"] + ".json"), "w"), indent=1)
    return path


def do_still(job):
    sc = bpy.context.scene
    sc.render.use_motion_blur = False
    sc.render.resolution_percentage = job.get("pct", 50)
    sc.render.film_transparent = bool(job.get("mask"))   # PORT: a mask still (alpha = the silhouette)
    sc.render.image_settings.color_mode = "RGBA" if job.get("mask") else "RGB"
    sc.frame_set(F(job.get("t", 0.0)) if "t" in job else sc.frame_current)
    sc.render.filepath = os.path.join(OUT, job["name"] + ".png")
    bpy.ops.render.render(write_still=True)
    return sc.render.filepath


log = []
for job in jobs:
    t0 = time.time()
    try:
        V.build(job["shot"], samples=job.get("samples", 32), pct=job.get("pct", 50))
        r = do_export(job) if job["kind"] == "export" else do_thing(job) if job["kind"] == "thing" else do_still(job)
        log.append({"job": job["name"], "ok": True, "s": round(time.time() - t0, 2), "out": r})
    except Exception:
        log.append({"job": job["name"], "ok": False, "s": round(time.time() - t0, 2), "err": traceback.format_exc()[-1500:]})
    print("DRIVER", json.dumps(log[-1]), flush=True)
json.dump(log, open(os.path.join(OUT, "driver_log.json"), "w"), indent=1)

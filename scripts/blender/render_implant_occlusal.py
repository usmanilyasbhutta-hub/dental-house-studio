"""Path-traced (Cycles) frames of the implant assembly for the occlusal implant reveal.

Same camera and part poses as the Remotion composition (exported by export_implant_occlusal.ts), so each frame
drops onto the video exactly. Transparent background: Remotion composites it over the blurred real photo.

Run with Blender's Python (bpy wheel or `blender -b -P`):
  python render_implant_occlusal.py <glb> <dir with crown.obj, albedo.png, poses.json> [samples] [frames]
Coordinates: the scene uses three.js world space directly (Y up, camera on +Z looking down -Z, 1 unit = 1 mm).
"""
import json
import math
import os
import sys

import bpy  # must come first: it makes Blender's own modules importable
import addon_utils
from mathutils import Matrix

args = [a for a in sys.argv if not a.endswith(".py")]
glb, d = args[0], args[1]
samples = int(args[2]) if len(args) > 2 else 128
only = set(int(x) for x in args[3].split(",")) if len(args) > 3 else None
cfg = json.load(open(os.path.join(d, "poses.json")))

bpy.ops.wm.read_factory_settings(use_empty=True)
addon_utils.enable("io_scene_gltf2", default_set=True)
scn = bpy.context.scene

# ---------- render settings
scn.render.engine = "CYCLES"
scn.cycles.device = "CPU"
scn.cycles.samples = samples
scn.cycles.use_denoising = True
scn.cycles.max_bounces = 12
scn.cycles.transmission_bounces = 8
scn.render.film_transparent = True
scn.render.resolution_x, scn.render.resolution_y = cfg["width"], cfg["height"]
scn.render.image_settings.file_format = "PNG"
scn.render.image_settings.color_mode = "RGBA"
scn.view_settings.view_transform = "AgX"
try:
    scn.view_settings.look = "AgX - Medium High Contrast"
except TypeError:
    pass

# ---------- camera: three.js PerspectiveCamera(fov 20 vertical) at (0, 0, dist) looking down -Z
cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
scn.collection.objects.link(cam)
scn.camera = cam
cam.data.sensor_fit = "VERTICAL"
cam.data.angle = math.radians(cfg["fov"])
cam.data.clip_start, cam.data.clip_end = 1, 5000

# ---------- studio: soft sun lights for illumination, large camera-invisible softboxes for reflections
def sun(name, rot, strength, size, color=(1, 1, 1)):
    L = bpy.data.lights.new(name, "SUN")
    L.energy, L.angle, L.color = strength, math.radians(size), color
    o = bpy.data.objects.new(name, L)
    o.rotation_euler = rot
    scn.collection.objects.link(o)

# three-space: +Y up, +Z toward camera. A sun shines along its local -Z.
def aim(v):  # rotation that points local -Z along -v (light coming from direction v)
    from mathutils import Vector
    return Vector(v).normalized().to_track_quat("Z", "Y").to_euler()

sun("Key", aim((-0.5, 0.8, 0.6)), 3.2, 18)
sun("Fill", aim((0.8, 0.1, 0.6)), 1.4, 30, (1.0, 0.97, 0.93))
sun("Under", aim((-0.2, -0.7, 0.7)), 1.0, 40)
sun("Rim", aim((0.3, 0.6, -0.8)), 2.4, 10)

def softbox(name, loc, size, strength):
    # round light: a disc, so its reflection on the glaze is a soft round highlight (never a rectangle)
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=size / 2, fill_type="NGON", location=loc)
    o = bpy.context.active_object
    o.name = name
    from mathutils import Vector
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).normalized().to_track_quat("Z", "Y").to_euler()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs[0])
    o.data.materials.append(m)
    o.visible_camera = False
    o.visible_shadow = False

softbox("SoftboxTop", (-60, 220, 160), 260, 7)
softbox("SoftboxSide", (240, 30, 120), 220, 4)
softbox("SoftboxLow", (-200, -160, 140), 240, 3)  # lifts the cervical third
softbox("StripBack", (-120, 60, -220), 320, 3)

world = bpy.data.worlds.new("World")
scn.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.55, 0.53, 0.51, 1)  # neutral studio grey, a touch warm
bg.inputs["Strength"].default_value = 0.6

# ---------- materials
def principled(name, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items():
        b.inputs[k].default_value = v
    return m, b

def micro_bump(m, b, scale, strength):
    nt = m.node_tree
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale
    bp = nt.nodes.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = strength
    bp.inputs["Distance"].default_value = 0.02
    nt.links.new(nz.outputs["Fac"], bp.inputs["Height"])
    nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])

# polished titanium (abutment, screw) and the micro-rough implant body
ti_pol, b = principled("TitaniumPolished", **{"Base Color": (0.68, 0.67, 0.66, 1), "Metallic": 1.0, "Roughness": 0.12})
micro_bump(ti_pol, b, 900, 0.03)
# implant body: sand-blasted, acid-etched titanium is matte grey with bright thread crests
ti_body, b = principled("TitaniumBody", **{"Base Color": (0.36, 0.37, 0.38, 1), "Metallic": 1.0, "Roughness": 0.42})
micro_bump(ti_body, b, 4000, 0.25)

# zirconia: patient's own shade (albedo), translucent body (subsurface), glossy glaze (coat), high IOR
zr, zb = principled("Zirconia", **{
    "Roughness": 0.32, "IOR": 2.15, "Subsurface Weight": 0.35, "Subsurface Radius": (0.9, 0.8, 0.45),
    "Subsurface Scale": 0.8, "Coat Weight": 0.6, "Coat Roughness": 0.11, "Coat IOR": 1.52,
})
nt = zr.node_tree
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(os.path.join(d, "albedo.png"))
tex.interpolation = "Cubic"
# AgX rolls off saturation in the highlights; give it back so the crown keeps the patient's warm shade from the photo
hs = nt.nodes.new("ShaderNodeHueSaturation")
hs.inputs["Hue"].default_value = 0.515  # nudge red → yellow: the glaze picks up the cool studio light
hs.inputs["Saturation"].default_value = 1.3
hs.inputs["Value"].default_value = 0.95
nt.links.new(tex.outputs["Color"], hs.inputs["Color"])
nt.links.new(hs.outputs["Color"], zb.inputs["Base Color"])
bw = nt.nodes.new("ShaderNodeRGBToBW")
nt.links.new(tex.outputs["Color"], bw.inputs["Color"])
bp = nt.nodes.new("ShaderNodeBump")
bp.inputs["Strength"].default_value = 0.35
bp.inputs["Distance"].default_value = 0.08
nt.links.new(bw.outputs["Val"], bp.inputs["Height"])  # the patient's own fissures read as grooves
nt.links.new(bp.outputs["Normal"], zb.inputs["Normal"])

# ---------- parts: the owner's GLB (titanium) + the patient's anatomic crown (OBJ, already in three space)
bpy.ops.import_scene.gltf(filepath=glb)
# glTF import converts Y-up → Z-up; this maps Blender-local back to three-local so three's matrices apply as-is
Y2Z = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
parts = {}
for o in list(bpy.data.objects):
    if o.type != "MESH":
        continue
    nm = o.name.replace("_", " ").split(".")[0]
    if nm == "Crown":
        bpy.data.objects.remove(o)
        continue
    if nm in ("Abutment", "Abutment screw", "Implant fixture"):
        o.animation_data_clear()  # the GLB's own "Explode and reseat" clip would override our poses at render time
        o.parent = None
        o.matrix_parent_inverse.identity()
        o.data.transform(Y2Z)  # mesh now in three-local coordinates, like the crown
        o.data.materials.clear()
        o.data.materials.append(ti_body if nm == "Implant fixture" else ti_pol)
        for poly in o.data.polygons:
            poly.use_smooth = True
        parts[nm] = o
for o in list(bpy.data.objects):  # drop glTF empties
    if o.type == "EMPTY":
        bpy.data.objects.remove(o)

V, UV, F = [], [], []
for line in open(os.path.join(d, "crown.obj")):
    t = line.split()
    if not t:
        continue
    if t[0] == "v":
        V.append(tuple(map(float, t[1:4])))
    elif t[0] == "vt":
        UV.append(tuple(map(float, t[1:3])))
    elif t[0] == "f":
        F.append(tuple(int(x.split("/")[0]) - 1 for x in t[1:4]))
me = bpy.data.meshes.new("Crown")
me.from_pydata(V, [], F)
uvl = me.uv_layers.new(name="UV")
for poly in me.polygons:
    poly.use_smooth = True
    for li in poly.loop_indices:
        uvl.data[li].uv = UV[me.loops[li].vertex_index]
me.materials.append(zr)
crown = bpy.data.objects.new("Crown", me)
scn.collection.objects.link(crown)
sub = crown.modifiers.new("Smooth", "SUBSURF")  # smooth silhouette, no facets
sub.levels = sub.render_levels = 2
parts["Crown"] = crown

# ---------- frames (only the region around the assembly is traced; identical poses are reused, e.g. the label hold)
import hashlib
import shutil
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

def region():
    deps = bpy.context.evaluated_depsgraph_get()
    xs, ys = [], []
    for o in parts.values():
        ev = o.evaluated_get(deps)
        for c in ev.bound_box:
            v = world_to_camera_view(scn, cam, o.matrix_world @ Vector(c))
            xs.append(v.x)
            ys.append(v.y)
    pad = 0.04
    return max(0, min(xs) - pad), min(1, max(xs) + pad), max(0, min(ys) - pad), min(1, max(ys) + pad)

done = {}
for pose in cfg["poses"]:
    f = pose["frame"]
    if only and f not in only:
        continue
    out_path = os.path.join(d, f"f{f:04d}.png")
    key = hashlib.md5(json.dumps([round(pose["dist"], 4)] + [[round(x, 4) for x in pose["parts"][n]] for n in sorted(parts)]).encode()).hexdigest()
    if os.environ.get("RESUME") and os.path.exists(out_path) and key not in done:
        done[key] = out_path  # rendered by an earlier run (renders are resumable: RESUME=1)
        print("kept", f, flush=True)
        continue
    if key in done:
        shutil.copyfile(done[key], out_path)
        print("reused", f, flush=True)
        continue
    cam.location = (0, 0, pose["dist"])
    cam.rotation_euler = (0, 0, 0)
    for nm, o in parts.items():
        o.matrix_world = Matrix([pose["parts"][nm][i::4] for i in range(4)])  # column-major → rows
    bpy.context.view_layer.update()
    x0, x1, y0, y1 = region()
    scn.render.use_border, scn.render.use_crop_to_border = True, False
    scn.render.border_min_x, scn.render.border_max_x, scn.render.border_min_y, scn.render.border_max_y = x0, x1, y0, y1
    scn.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    done[key] = out_path
    print("rendered", f, flush=True)

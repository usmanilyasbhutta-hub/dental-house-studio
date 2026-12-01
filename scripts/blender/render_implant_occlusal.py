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
    bpy.ops.mesh.primitive_plane_add(size=size, location=loc)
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
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (-0.5, -0.5, 0)
    gr = nt.nodes.new("ShaderNodeTexGradient")
    gr.gradient_type = "SPHERICAL"
    ramp = nt.nodes.new("ShaderNodeValToRGB")  # soft round falloff
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.5, 1.0  # round: dark by the edge
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], gr.inputs["Vector"])
    nt.links.new(gr.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs[0], out.inputs[0])
    o.data.materials.append(m)
    o.visible_camera = False
    o.visible_shadow = False

softbox("SoftboxTop", (-60, 220, 160), 260, 14)
softbox("SoftboxSide", (240, 30, 120), 220, 8)
softbox("SoftboxLow", (-200, -160, 140), 240, 6)  # lifts the cervical third
softbox("StripBack", (-120, 60, -220), 320, 6)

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
    "Roughness": 0.32, "IOR": 2.15, "Subsurface Weight": 0.35, "Subsurface Radius": (1.0, 0.85, 0.7),
    "Subsurface Scale": 0.8, "Coat Weight": 0.6, "Coat Roughness": 0.11, "Coat IOR": 1.52,
})
nt = zr.node_tree
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(os.path.join(d, "albedo.png"))
tex.interpolation = "Cubic"
nt.links.new(tex.outputs["Color"], zb.inputs["Base Color"])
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

# ---------- frames
for pose in cfg["poses"]:
    f = pose["frame"]
    if only and f not in only:
        continue
    cam.location = (0, 0, pose["dist"])
    cam.rotation_euler = (0, 0, 0)
    for nm, o in parts.items():
        M = Matrix([pose["parts"][nm][i::4] for i in range(4)])  # column-major → rows
        o.matrix_world = M
    scn.render.filepath = os.path.join(d, f"f{f:04d}.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", f, flush=True)

# Builds the rescue chopper and exports it for the game.
#   blender --background --factory-startup --python tools/blender/chopper.py
# Add "-- preview.png" to also render a picture.
# Also saves tools/blender/chopper.blend for editing by hand. If you do that,
# export from Blender instead of running this again, which overwrites both files.
#
# Blender axes: nose +X, up +Z, ground at Z = 0. The game needs objects named
# "Rotor" (spins around Z) and "Tail" (spins around Y), with origins at the hubs.
# The ending camera sits in the side door at X = 0, Z = 1.75: keep that clear.
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "src" / "assets" / "chopper.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, rough=0.6, metal=0.1, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    s = m.node_tree.nodes["Principled BSDF"]
    # Hex colours are sRGB; Blender wants linear.
    rgb = [((color >> n) & 255) / 255 for n in (16, 8, 0)]
    rgb = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    s.inputs["Base Color"].default_value = (*rgb, 1)
    s.inputs["Roughness"].default_value = rough
    s.inputs["Metallic"].default_value = metal
    s.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    return m


OLIVE = material("Olive", 0x5A6B42)
DARK = material("Dark", 0x1B1F22, 0.7)
METAL = material("Metal", 0x6B7278, 0.45, 0.4)
SEAT = material("Seat", 0x6E5A3C, 0.95, 0)
STRIPE = material("Stripe", 0xD9A62E, 0.6, 0)
GLASS = material("Glass", 0x22445A, 0.12, 0.1, 0.5)


def mesh(name, verts, faces, mats, mat_of=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in mats:
        me.materials.append(m)
    if mat_of:
        for p, i in zip(me.polygons, mat_of):
            p.material_index = i
    me.update()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def loft(name, sections, mats, pick=None, n=32, caps=(True, True)):
    """Skin over rounded cross-sections (x, centre z, half width, half height, squareness)."""
    verts, faces, mat_of = [], [], []
    for x, zc, w, h, p in sections:
        for k in range(n):
            a = (k + 0.5) / n * math.tau
            c, s = math.cos(a), math.sin(a)
            verts.append((
                x,
                math.copysign(abs(c) ** (2 / p), c) * w,
                zc + math.copysign(abs(s) ** (2 / p), s) * h,
            ))
    for i in range(len(sections) - 1):
        for k in range(n):
            j = (k + 1) % n
            faces.append((i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k))
            mat_of.append(pick(i, k) if pick else 0)
    for end, on in zip((0, len(sections) - 1), caps):
        if on:
            faces.append(tuple(end * n + k for k in range(n)))
            mat_of.append(0)
    return mesh(name, verts, faces, mats, mat_of)


def box(size, at, mat, bevel=0.03, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size)
    v = [(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    ob = mesh("Box", v, f, [mat])
    ob.location, ob.rotation_euler = at, rot
    if bevel:
        m = ob.modifiers.new("Bevel", "BEVEL")
        m.width, m.segments = bevel, 2
    return ob


def tube(points, radius, mat):
    cu = bpy.data.curves.new("Tube", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = radius, 2, True
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    cu.materials.append(mat)
    ob = bpy.data.objects.new("Tube", cu)
    scene.collection.objects.link(ob)
    return ob


def plate(outline, thick, mat):
    """Flat panel in the XZ plane, centred on Y = 0."""
    n = len(outline)
    v = [(x, y, z) for y in (-thick / 2, thick / 2) for x, z in outline]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    f += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    ob = mesh("Plate", v, f, [mat])
    m = ob.modifiers.new("Bevel", "BEVEL")
    m.width, m.segments = 0.02, 2
    return ob


def merge(name, parts, origin=(0, 0, 0)):
    """Applies modifiers, joins the parts and puts the origin at the given point."""
    bpy.ops.object.select_all(action="DESELECT")
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target="MESH")
    parts = list(bpy.context.selected_objects)
    for ob in parts:
        bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    scene.cursor.location = origin
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    ob.select_set(False)
    return ob


# ---------- fuselage ----------
body = [
    # Rear cabin wall flowing into the tail boom, with a stripe round the boom
    loft("Rear", [
        (-1.1, 1.6, 1.0, 0.97, 5), (-1.6, 1.63, 0.98, 0.94, 4), (-2.1, 1.78, 0.8, 0.78, 3),
        (-2.6, 1.95, 0.52, 0.55, 2.5), (-3.1, 2.04, 0.36, 0.4, 2.2), (-4.3, 2.16, 0.27, 0.31, 2),
        (-4.7, 2.2, 0.25, 0.28, 2), (-6.0, 2.33, 0.14, 0.18, 2), (-6.15, 2.35, 0.07, 0.1, 2),
    ], [OLIVE, STRIPE], lambda i, k: 1 if i == 5 else 0),
    box((2.4, 2.0, 0.18), (0.05, 0, 0.71), OLIVE, 0.06),
    box((2.4, 2.0, 0.18), (0.05, 0, 2.47), OLIVE, 0.06),
    box((2.1, 1.8, 0.02), (0, 0, 0.81), DARK, 0),
]


# Columns run anticlockwise from the +Y side: 8 is the top, 16 the -Y side.
def nose_material(i, k):
    if i == 0 or k >= 17 and k != 31 or k in (3, 7, 8, 12):
        return 0
    return 1 if i < 4 else 0


body.append(loft("Nose", [
    (1.08, 1.6, 1.0, 0.96, 5), (1.2, 1.59, 1.0, 0.95, 4.5), (1.6, 1.5, 0.97, 0.88, 3.5),
    (2.05, 1.38, 0.86, 0.74, 2.8), (2.45, 1.24, 0.66, 0.54, 2.4), (2.7, 1.14, 0.42, 0.33, 2.1),
    (2.82, 1.1, 0.15, 0.13, 2),
], [OLIVE, GLASS], nose_material, caps=(False, True)))

# Engine housing, exhausts and mast
body.append(loft("Engine", [
    (0.95, 2.62, 0.3, 0.1, 2.5), (0.7, 2.72, 0.48, 0.24, 3), (0.2, 2.77, 0.56, 0.32, 3.5),
    (-0.9, 2.77, 0.56, 0.32, 3.5), (-1.7, 2.68, 0.42, 0.26, 3), (-2.3, 2.5, 0.2, 0.14, 2.5),
], [OLIVE]))
for s in (-1, 1):
    body.append(box((0.35, 0.06, 0.26), (0.35, s * 0.56, 2.78), DARK, 0.02))
    body.append(tube([(-1.3, s * 0.3, 2.8), (-1.8, s * 0.42, 2.86), (-2.1, s * 0.52, 2.9)], 0.12, DARK))
    # Door frame, and the sliding door parked behind it
    for x in (-1.08, 1.1):
        body.append(box((0.12, 0.1, 1.7), (x, s * 0.95, 1.6), OLIVE, 0.02))
    body.append(box((1.0, 0.05, 1.5), (-1.72, s * 1.04, 1.62), OLIVE, 0.02))
    body.append(box((0.62, 0.02, 0.55), (-1.72, s * 1.07, 1.92), DARK, 0.005))
    body.append(tube([(-2.25, s * 1.03, 2.42), (1.1, s * 1.03, 2.42)], 0.025, METAL))
    # Pilot seats
    body.append(box((0.45, 0.5, 0.14), (1.4, s * 0.42, 1.0), SEAT, 0.05))
    body.append(box((0.12, 0.5, 0.75), (1.16, s * 0.42, 1.4), SEAT, 0.05, (0, -0.12, 0)))
    # Landing skids
    body.append(tube([
        (-1.7, s * 1.15, 0.05), (1.6, s * 1.15, 0.05), (1.85, s * 1.15, 0.09), (2.05, s * 1.15, 0.2), (2.15, s * 1.15, 0.33),
    ], 0.05, METAL))
    # Tailplane
    body.append(box((0.5, 0.95, 0.06), (-5.05, s * 0.6, 2.25), OLIVE, 0.02))
for x in (-0.85, 0.95):
    body.append(tube([
        (x, -1.15, 0.05), (x, -0.98, 0.4), (x, -0.7, 0.62), (x, 0.7, 0.62), (x, 0.98, 0.4), (x, 1.15, 0.05),
    ], 0.045, METAL))
body += [
    # Bench along the rear wall
    box((0.45, 1.6, 0.12), (-0.85, 0, 1.15), SEAT, 0.04),
    box((0.1, 1.6, 0.6), (-1.05, 0, 1.5), SEAT, 0.04),
    box((0.25, 1.1, 0.3), (2.0, 0, 1.12), DARK, 0.05),
    plate([(-5.45, 2.3), (-6.1, 2.3), (-6.65, 3.6), (-6.25, 3.6)], 0.09, OLIVE),
    plate([(-5.6, 2.25), (-6.05, 2.25), (-6.2, 1.75), (-6.0, 1.75)], 0.07, OLIVE),
    tube([(0, 0, 2.9), (0, 0, 3.2)], 0.08, METAL),
]
merge("Body", body)

# ---------- rotors ----------
hub = Vector((0, 0, 3.2))
parts = [tube([hub + Vector((0, 0, -0.06)), hub + Vector((0, 0, 0.16))], 0.17, METAL)]
for i in range(4):
    a = i * math.pi / 2
    out = Vector((math.cos(a), math.sin(a), 0))
    top = hub + Vector((0, 0, 0.08))
    parts.append(tube([top + out * 0.1, top + out * 0.75], 0.05, METAL))
    parts.append(box((3.75, 0.28, 0.035), top + out * 2.5, DARK, 0.01, (0.1, 0, a)))
    parts.append(box((0.4, 0.28, 0.035), top + out * 4.6, STRIPE, 0.01, (0.1, 0, a)))
merge("Rotor", parts, hub)

hub = Vector((-6.2, -0.17, 2.85))
parts = [tube([hub + Vector((0, 0.17, 0)), hub + Vector((0, -0.05, 0))], 0.07, METAL)]
for i in range(4):
    a = i * math.pi / 2
    parts.append(box((0.68, 0.025, 0.13), hub + Vector((math.cos(a), 0, math.sin(a))) * 0.4, DARK, 0.008, (0, -a, 0)))
merge("Tail", parts, hub)

# ---------- output ----------
tris = 0
for ob in scene.objects:
    ob.data.calc_loop_triangles()
    tris += len(ob.data.loop_triangles)
print("TRIANGLES", tris, [(o.name, tuple(round(c, 2) for c in o.location)) for o in scene.objects])

OUT.parent.mkdir(parents=True, exist_ok=True)
scene.cursor.location = (0, 0, 0)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "chopper.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_yup=True, export_animations=False)

if "--" in sys.argv:
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    cam.location = (7.5, -9, 4.5)
    cam.rotation_euler = (Vector((-1.4, 0, 1.7)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy, sun.rotation_euler = 4, (0.7, 0.3, 0.4)
    scene.collection.objects.link(cam)
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.35, 0.42, 0.5, 1)
    scene.world, scene.camera = world, cam
    scene.render.resolution_x, scene.render.resolution_y = 1200, 700
    scene.render.filepath = str(Path(sys.argv[sys.argv.index("--") + 1]).resolve())
    bpy.ops.render.render(write_still=True)

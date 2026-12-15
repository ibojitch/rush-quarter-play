"""Bake the Phase 5 boss forecourt. Run with Blender --background --python."""
from collections import defaultdict
from math import pi
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets/black-iron-gate.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
buckets = defaultdict(list)


def material(name, srgb, metallic=0.05, emission=0.0):
    def linear(k):
        k /= 255
        return k / 12.92 if k < .04045 else ((k + .055) / 1.055) ** 2.4
    rgb = tuple(linear((srgb >> s) & 255) for s in (16, 8, 0))
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = .83
    if emission:
        shader.inputs["Emission Color"].default_value = (*rgb, 1)
        shader.inputs["Emission Strength"].default_value = emission
    return mat


m = {
    key: material(key, color, metal, emission)
    for key, color, metal, emission in [
        ("concrete", 0x545d64, .03, 0), ("concrete light", 0x626970, .02, 0),
        ("dark iron", 0x293541, .18, 0), ("blue steel", 0x455763, .24, 0),
        ("scuffed steel", 0x71838c, .14, 0), ("oxidized iron", 0x7c503b, .10, 0),
        ("old ochre", 0xa78847, .02, 0), ("dull lamp", 0xb38550, .02, .19),
        ("lettering", 0xb1b8a9, .02, 0)
    ]
}


def xyz(x, height, depth):
    # Blender Z-up / glTF Y-up; gameplay advances in +Z.
    return (x, -depth, height)


def retain(obj, layer, paint):
    obj.data.materials.append(m[paint])
    buckets[(layer, paint)].append(obj)
    return obj


def box(layer, paint, x, y, z, w, h, d, yaw=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(x, y, z))
    obj = bpy.context.object
    obj.scale = (w, d, h)
    obj.rotation_euler.z = yaw
    return retain(obj, layer, paint)


def pipe(layer, paint, a, b, radius, vertices=10):
    from mathutils import Vector
    start, end = Vector(xyz(*a)), Vector(xyz(*b))
    delta = end - start
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=delta.length, location=(start+end)/2)
    obj = bpy.context.object
    obj.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    return retain(obj, layer, paint)


def plaque(label, x, y, z, size):
    bpy.ops.object.text_add(location=xyz(x, y, z), rotation=(pi/2, 0, pi))
    obj = bpy.context.object
    obj.data.body = label
    obj.data.align_x = "CENTER"
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.resolution_u = 2
    bpy.ops.object.convert(target="MESH")
    return retain(bpy.context.object, "rear portal", "lettering")


# All lengths here are relative to the existing boss entry. No gameplay collider
# is added; anything raised is beyond the existing far or side boundaries.
for row in range(7):
    z = -3.0 + row * 3.76
    for column, x in enumerate((-8.995, -2.995, 2.995, 8.995)):
        mat = "concrete light" if (row * 7 + column * 3) % 5 in (1, 2) else "concrete"
        box("apron", mat, x, -.018, z, 5.97, .094, 3.718)
for side in (-1, 1):
    x = side * 4.25
    for n in range(9):
        z = -3.3 + n * 2.8
        box("apron", "old ochre", x, .035, z, .108, .014, 1.58)
    # Cable tray reads as a thin architectural strip, never a wall.
    x = side * 10.05
    for dx in (-.27, .27):
        box("apron", "dark iron", x+dx, .037, 8, .09, .015, 23.6)
    for i in range(18):
        box("apron", "scuffed steel", x, .036, -3.3+i*1.31, .52, .012, .068)
    for z in (1.8, 10.4, 18.25):
        box("apron", "dark iron", side*5.65, .037, z, 1.26, .014, .87)
        for i in range(6):
            box("apron", "blue steel", side*5.65, .048, z-.31+i*.124, 1.12, .012, .046)

# Tall portal at +22.4; facing the camera and entirely behind the far collision line.
p = "rear portal"
box(p, "concrete", 0, -.065, 24.18, 24, .18, 5.40)
for side in (-1, 1):
    x = side * 4.64
    box(p, "dark iron", x, 2.63, 23.55, 1.30, 5.26, 2.14)
    box(p, "concrete light", x, .34, 23.52, 1.70, .68, 1.62)
    box(p, "blue steel", x, 2.76, 22.44, 1.06, 4.03, .27)
    box(p, "scuffed steel", x-side*.42, 2.81, 22.27, .10, 4.22, .12)
    for y in (1.15, 2.18, 3.21, 4.24):
        box(p, "oxidized iron", x+side*.30, y, 22.275, .39, .20, .11)
    box(p, "dark iron", x, 4.49, 22.17, .52, .25, .24)
    box(p, "dull lamp", x, 4.49, 22.025, .30, .11, .06)
    box(p, "blue steel", side*8.17, 1.71, 24.25, 5.6, 3.42, 2.0)
    box(p, "concrete", side*8.30, .56, 23.10, 5.46, 1.12, .44)
    for j in range(4):
        xx=side*(5.72+j*1.42)
        box(p, "dark iron", xx, 2.0, 23.17, .11, 2.4, .12)
    # Two conduits with flange collars on each flank.
    for j in range(2):
        y=1.74+j*.53
        a=(side*5.45,y,23.01)
        b=(side*10.76,y,23.01)
        pipe(p, "oxidized iron", a, b, .14)
        for at in (6.24, 8.35, 10.32):
            pipe(p, "scuffed steel", (side*at,y,23.01), (side*(at+.15),y,23.01), .185)
    # Exhaust stack set back from the face.
    box(p, "dark iron", side*9.34, .78, 25.4, 1.92, 1.56, 1.95)
    pipe(p, "blue steel", (side*9.34,1.55,25.4), (side*9.34,5.94,25.4), .54, 12)
    for y in (3.85, 5.67, 5.89):
        pipe(p, "oxidized iron", (side*9.34,y,25.4), (side*9.34,y+.13,25.4), .63, 12)

box(p, "dark iron", 0, 5.10, 23.46, 10.02, 1.00, 1.97)
box(p, "blue steel", 0, 5.43, 22.35, 10.23, .19, .34)
box(p, "scuffed steel", 0, 4.69, 22.40, 9.11, .14, .32)
box(p, "dark iron", 0, 5.04, 22.36, 4.74, .49, .29)
plaque("FOUNDRY  /  01", 0, 5.04, 22.195, .39)
for side in (-1, 1):
    for j in range(4):
        box(p, "old ochre", side*(2.63+j*.42), 4.96, 22.452, .20, .20, .035, yaw=0)
# Closed segmented leaves behind the structural shell.
box(p, "dark iron", 0, 2.35, 24.14, 8.43, 4.70, .58)
for side in (-1, 1):
    for i in range(7):
        y=.38+i*.63
        box(p, "blue steel" if i%2 else "scuffed steel", side*2.085, y, 23.769, 4.09, .535, .18)
        box(p, "oxidized iron", side*3.65, y, 23.65, .45, .067, .08)
    box(p, "dark iron", side*.15, 2.34, 23.57, .145, 4.67, .13)
for j in range(-8, 9):
    box(p, "old ochre", j*.47, .114, 22.04, .29, .038, .28, yaw=.44)

# Short pipes and bollards along the far shoulders; out of bounds, no fake blockage.
for side in (-1, 1):
    q="shoulders"
    x=side*12.4
    for i, z in enumerate((2.5, 7.6, 12.7, 17.8)):
        box(q, "dark iron", x, .28, z, .65, .60, .63)
        box(q, "old ochre", x, .58, z, .53, .13, .52)
        if i<3:
            pipe(q, "oxidized iron", (x,.43,z), (x,.43,z+5.1), .095, 8)
    for z in (5.2, 13.1):
        box(q, "blue steel", side*13.30, .62, z, 1.75, 1.24, 2.48)
        for j in range(5):
            box(q, "scuffed steel", side*12.40, .60, z-.9+j*.45, .11, .96, .07)

# Pack by palette and spatial section: bounded draw calls, no textures or lights.
for (layer, paint), objects in buckets.items():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects)>1:
        bpy.ops.object.join()
    bpy.context.object.name = layer + " | " + paint

bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format="GLB", export_apply=True)
print(f"FOUNDRY {OUTPUT.stat().st_size} bytes; {len(buckets)} render batches")

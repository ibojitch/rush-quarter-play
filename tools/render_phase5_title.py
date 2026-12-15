"""Render Phase 5 title art from the shipped character, without modifying the GLB."""
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / "assets/ibojitch_chibi.glb"))
bpy.context.view_layer.update()
corners = [obj.matrix_world @ Vector(c) for obj in bpy.context.scene.objects
           if obj.type == "MESH" for c in obj.bound_box]
lo = Vector(tuple(min(v[i] for v in corners) for i in range(3)))
hi = Vector(tuple(max(v[i] for v in corners) for i in range(3)))
center, size = (lo + hi) / 2, hi - lo

def aim(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()

bpy.ops.object.camera_add(location=center + Vector((1.6, -7, .85)))
camera = bpy.context.object
aim(camera, center)
camera.data.type = "ORTHO"
camera.data.ortho_scale = max(size.x, size.z) * 1.13

def light(name, offset, energy, color, width):
    bpy.ops.object.light_add(type="AREA", location=center + Vector(offset))
    obj = bpy.context.object
    obj.name, obj.data.energy, obj.data.color, obj.data.size = name, energy, color, width
    aim(obj, center)

light("Warm key", (-3, -4, 5), 620, (1, .83, .72), 4)
light("Violet fill", (3, -3, 1), 350, (.70, .68, 1), 3)
light("Cyan rim", (1, 3, 4), 900, (.43, .86, 1), 3)
scene = bpy.context.scene
scene.camera = camera
scene.render.engine = "CYCLES"
scene.cycles.samples = 16
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 1200
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 89
scene.render.filepath = str(ROOT / "assets/title-ibojitch.webp")
bpy.ops.render.render(write_still=True)

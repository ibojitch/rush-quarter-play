"""Render the saved Blender asset without modifying it:
blender --background boss_robot.blend --python render_previews.py
"""
import math, os
from pathlib import Path
import bpy
from mathutils import Vector
here=Path(__file__).resolve().parent
scene=bpy.context.scene
if not bpy.data.objects.get('Boss_Armor'):
    bpy.ops.wm.open_mainfile(filepath=str(here/'boss_robot.blend'))
    scene=bpy.context.scene
scene.frame_set(1)
mode=os.environ.get('BOSS_PREVIEW_ENGINE','eevee')
if mode=='cycles':
    scene.render.engine='CYCLES'
    scene.cycles.samples=16;scene.cycles.use_denoising=True
else:
    try:scene.render.engine='BLENDER_EEVEE'
    except TypeError:scene.render.engine='BLENDER_EEVEE_NEXT'
scene.render.resolution_x=960;scene.render.resolution_y=960
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.film_transparent=False
scene.view_settings.exposure=-.45
scene.world=bpy.data.worlds.new('Studio air');scene.world.use_nodes=True
world_nodes=scene.world.node_tree.nodes
bg=world_nodes.get('Background') or world_nodes.new('ShaderNodeBackground')
world_out=next((n for n in world_nodes if n.type=='OUTPUT_WORLD'),None) or world_nodes.new('ShaderNodeOutputWorld')
scene.world.node_tree.links.new(bg.outputs[0],world_out.inputs['Surface'])
bg.inputs['Color'].default_value=(.14,.19,.29,1)
bg.inputs['Strength'].default_value=.26
def surface(name,c,r):
    m=bpy.data.materials.new(name);m.use_nodes=True
    nodes=m.node_tree.nodes
    p=nodes.get('Principled BSDF') or nodes.new('ShaderNodeBsdfPrincipled')
    output=next((n for n in nodes if n.type=='OUTPUT_MATERIAL'),None) or nodes.new('ShaderNodeOutputMaterial')
    m.node_tree.links.new(p.outputs[0],output.inputs['Surface'])
    p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=r
    return m
ground=surface('Blue graphite studio',(.049,.070,.096),.61)
base=surface('Platform',(.083,.121,.157),.36)
stripe=surface('Measuring ring',(.15,.36,.49),.41)
bpy.ops.mesh.primitive_plane_add(size=600,location=(0,0,-.19));bpy.context.object.data.materials.append(ground)
bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=3.76,depth=.20,location=(0,0,-.107));bpy.context.object.data.materials.append(base)
# Quiet cyan chassis registration marks around the base.
for i in range(36):
    a=i*math.tau/36
    bpy.ops.mesh.primitive_cube_add(size=1,location=(3.51*math.cos(a),3.51*math.sin(a),-.005))
    tick=bpy.context.object;tick.dimensions=(.18 if i%3==0 else .09,.033,.01);tick.rotation_euler.z=a
    tick.data.materials.append(stripe)
def light(name,pos,aim,power,size,color):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.size=size;data.color=color
    obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj)
    obj.location=pos;obj.rotation_euler=(Vector(aim)-obj.location).to_track_quat('-Z','Y').to_euler()
light('Soft cool key',(-5,-8,10),(0,0,3),3450,6.0,(.72,.87,1))
light('Warm face fill',(7,-6,4.5),(0,0,3),2100,5.3,(1,.83,.68))
light('Arctic rim',(2,6,9),(0,0,4),4300,4.3,(.43,.77,1))
light('White top',(-3,2,10),(0,0,4),2450,4.1,(.80,.89,1))
light('Rear soft',(-7,5,5),(0,0,3),1800,6,(.69,.80,1))
camdata=bpy.data.cameras.new('Inspection camera')
cam=bpy.data.objects.new('Inspection camera',camdata);scene.collection.objects.link(cam)
scene.camera=cam;camdata.type='ORTHO';camdata.lens=50;camdata.clip_end=720
target=Vector((0,0,3.15))
views={'front':((0,-16,3.65),8.60),'side':((16,0,3.62),8.05),'rear':((0,16,3.65),8.60),'quarter':((10,-14,11),9.30)}
out=here/'preview';out.mkdir(exist_ok=True)
for name,(location,scale) in views.items():
    cam.location=location
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();camdata.ortho_scale=scale
    scene.render.filepath=str(out/f'boss_{name}.png')
    bpy.ops.render.render(write_still=True)
    print('PREVIEW_RENDERED',name,flush=True)

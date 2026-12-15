"""Blender: blender --background --factory-startup --python generate_boss.py."""
from pathlib import Path
import sys, json, struct
import bpy
import bmesh
from mathutils import Vector, Matrix
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from boss_model import build_shell
from boss_moves import build_actions

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=30
scene.unit_settings.system='METRIC'
scene.frame_start=1
scene.frame_end=61
expected=['Idle','Walk','Punch','SpinAttack','GroundSlam','Charge','Guard','Hit','Stagger','Overheat','Enrage','Defeat']

root=bpy.data.objects.new('Boss_Robot',None)
scene.collection.objects.link(root)
root.empty_display_type='PLAIN_AXES';root.empty_display_size=.38
root['asset']='Kurogane-class Monolith / BOJIGEN'
root['front']='Blender -Y / glTF +Z'
rigdata=bpy.data.armatures.new('Kurogane chassis skeleton')
rig=bpy.data.objects.new('BossRig',rigdata)
scene.collection.objects.link(rig)
rig.parent=root; rig.show_in_front=True
rigdata.display_type='STICK'
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,p,length,parent=None):
    b=rigdata.edit_bones.new(name)
    b.head=p;b.tail=Vector(p)+Vector((0,0,length))
    if parent:b.parent=rigdata.edit_bones[parent]
    b.roll=0
bone('Root',(0,0,0),.49)
bone('Pelvis',(0,0,1.43),.56,'Root')
bone('Torso',(0,0,2.20),.92,'Pelvis')
bone('Head',(0,-.53,3.66),.57,'Torso')
for s,side in [(1,'L'),(-1,'R')]:
    def limb(n,p,length,parent):
        bone(n+'.'+side,(s*p[0],*p[1:]),length,parent if parent in ('Pelvis','Torso') else parent+'.'+side)
    limb('Shoulder',(1.35,0,3.64),.57,'Torso')
    limb('UpperArm',(1.62,0,3.18),.62,'Shoulder')
    limb('Forearm',(1.92,-.06,2.42),.61,'UpperArm')
    limb('Fist',(1.98,-.12,1.65),.39,'Forearm')
    limb('Thigh',(.70,0,1.56),.57,'Pelvis')
    limb('Shin',(.79,-.04,.89),.49,'Thigh')
    limb('Foot',(.82,-.13,.33),.30,'Shin')
bpy.ops.object.mode_set(mode='OBJECT')
parts=build_shell()
# Weld nothing across components: weights stay perfectly rigid at each hinge.
bpy.ops.object.select_all(action='DESELECT')
for index,(obj,parentbone) in enumerate(parts):
    bm=bmesh.new();bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(obj.data);bm.free()
    group=obj.vertex_groups.new(name=parentbone)
    group.add(list(range(len(obj.data.vertices))),1,'REPLACE')
    part_index=obj.data.attributes.new('part_id','INT','FACE')
    for row in part_index.data:row.value=index
    obj.select_set(True)
part_labels=[obj.name for obj,_ in parts]
bpy.context.view_layer.objects.active=parts[0][0]
bpy.ops.object.join()
armor=bpy.context.object
armor.name='Boss_Armor';armor.data.name='Boss_Armor (rigid plate islands)'
# Bake transforms before parenting, so object and rig share a zero origin.
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
armor.parent=rig
mod=armor.modifiers.new('Rigid joints','ARMATURE');mod.object=rig
mod.use_deform_preserve_volume=False
text=bpy.data.texts.new('Armor part IDs.txt')
text.write('\n'.join(f'{i:3d} : {v}' for i,v in enumerate(part_labels)))

sockets={
 'Eye':('Head',(0,-1.32,3.27)),
 'Chest':('Torso',(0,-.997,2.40)),
 'Fist_L':('Fist.L',(2.00,-.805,1.27)),'Fist_R':('Fist.R',(-2.00,-.805,1.27)),
 'Foot_L':('Foot.L',(.82,-.56,.085)),'Foot_R':('Foot.R',(-.82,-.56,.085)),
 'GroundImpact':('Root',(0,-1.44,.025)),
 'Smoke_L':('Torso',(.793,.905,4.94)),'Smoke_R':('Torso',(-.793,.905,4.94))
}
for name,(parent,p) in sockets.items():
    o=bpy.data.objects.new(name,None);scene.collection.objects.link(o)
    o.empty_display_type='SPHERE';o.empty_display_size=.10
    o['socket']=True
    o.parent=rig;o.parent_type='BONE';o.parent_bone=parent
    bpy.context.view_layer.update()
    o.matrix_world=Matrix.Translation(Vector(p))

# Authoring coords are normalized to the existing neutral Ibojitch save,
# not the Phase4 presentation-time scaling. Scale is uniform at the asset root.
top=max(v.co.z for v in armor.data.vertices)
foot=min(v.co.z for v in armor.data.vertices)
assert abs(foot)<.001,foot
target=2.191241979598999*3
root.scale=(target/top,)*3
root['neutral_height_u']=target
root['character_scale_note']='3x Ibojitch chibi GLB neutral height; use the same scene scale on both'
# Join may produce repeated slots; flatten them back to the seven named PBR materials.
unique=[]; lookup={}
mapping={}
for i,m in enumerate(armor.data.materials):
    if m.name not in lookup:
        lookup[m.name]=len(unique);unique.append(m)
    mapping[i]=lookup[m.name]
indices=[mapping[p.material_index] for p in armor.data.polygons]
armor.data.materials.clear()
for m in unique:armor.data.materials.append(m)
for p,i in zip(armor.data.polygons,indices):p.material_index=i
armor.data.calc_loop_triangles()
metadata=build_actions(rig)
anim=rig.animation_data
anim.action=None
anim.use_nla=True
for tr in anim.nla_tracks:tr.mute=False
scene.frame_set(1)
options=dict(filepath=str(HERE/'boss_robot.glb'),export_format='GLB',export_animations=True,
  export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_skins=True,export_yup=True,
  export_animation_optimize=True,export_optimize_animation_size=True,export_all_influences=False,
  export_extras=True,export_materials='EXPORT',export_rest_position_armature=True)
props=bpy.ops.export_scene.gltf.get_rna_type().properties
assert 'export_animation_mode' in props and 'export_skins' in props
assert bpy.ops.export_scene.gltf(**{k:v for k,v in options.items() if k in props})=={'FINISHED'}
for tr in anim.nla_tracks:tr.mute=tr.name!='Idle'
scene.frame_set(1)
bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);bpy.context.view_layer.objects.active=rig
from mathutils import Quaternion
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            view=space.region_3d
            view.view_distance=10.8
            view.view_location=(0,0,target*.50)
            view.view_rotation=Vector((.58,-.81,.33)).to_track_quat('Z','Y')
            view.view_perspective='ORTHO'
            space.shading.type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'boss_robot.blend'))

raw=(HERE/'boss_robot.glb').read_bytes()
assert raw[:4]==b'glTF' and len(raw)==struct.unpack_from('<I',raw,8)[0]
j=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
node_by_name={n.get('name'):n for n in j['nodes']}
assert set(sockets)<=set(node_by_name), sorted(node_by_name)
assert len(j['skins'])==1 and len(j['skins'][0]['joints'])>=18
assert {a['name'] for a in j['animations']}==set(expected),[a['name'] for a in j['animations']]
tri=sum(j['accessors'][p['indices']]['count']//3 for m in j['meshes'] for p in m['primitives'])
assert 5000<=tri<=10000,tri
assert len(j['materials'])==7
assert not j.get('textures')
info={'asset':'boss_robot.glb','triangles':tri,'bones':len(j['skins'][0]['joints']),
 'materials':len(j['materials']),'textures':0,'glbBytes':len(raw),'neutralHeight':target,'artScale':target/top,
 'neutralMinZBlender':foot,'neutralMaxZBeforeScale':top,'meshes':len(j['meshes']),
 'sockets':{n:{'joint':b,'authoringPosition':p} for n,(b,p) in sockets.items()},
 'clips':metadata}
(HERE/'boss_asset.json').write_text(json.dumps(info,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print('BOSS_VERIFIED',json.dumps({k:info[k] for k in ['triangles','bones','materials','neutralHeight','glbBytes']},ensure_ascii=False))

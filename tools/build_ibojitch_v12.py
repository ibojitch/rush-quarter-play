"""Build the gameplay GLB from the v12 character, v4 base scalp and legacy game GLB.

blender -b ibojitch-v12.blend -t 8 --python tools/build_ibojitch_v12.py -- \
    <ibojitch-v4.blend> <legacy-player.glb> <output.glb>
"""
import json, math, struct, sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

source, legacy, output = [Path(p).resolve() for p in sys.argv[sys.argv.index("--")+1:]]
if output in (source,legacy,Path(bpy.data.filepath).resolve()):
    raise ValueError('Write the game asset to a separate output path')
S = bpy.context.scene
S.frame_set(1)
rig = next(x for x in S.objects if x.type == 'ARMATURE')
head = next(x for x in S.objects if 'front-facing expression' in x.name)
body = [x for x in S.objects if x.name.startswith('v12 | ') and x != head]
assert len(body) == 5 and len(rig.data.bones) == 16

def focus(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

with bpy.data.libraries.load(str(source)) as (src, dst):
    dst.objects = [n for n in src.objects if n.startswith('Head |')]
base, = dst.objects
S.collection.objects.link(base)
focus(base)
sub = base.modifiers.new('Match original scalp tessellation', 'SUBSURF')
sub.subdivision_type = 'SIMPLE'
sub.levels = 1
bpy.ops.object.modifier_apply(modifier=sub.name)
raised = [v.co.copy() for v in head.data.vertices]
flat = [v.co.copy() * .9 for v in base.data.vertices]
assert len(raised) == len(flat) and len(head.data.polygons) == len(base.data.polygons)
shift = Vector(np.median(np.asarray(raised)-np.asarray(flat), axis=0))
flat = [p+shift for p in flat]
delta = np.linalg.norm(np.asarray(raised)-np.asarray(flat),axis=1)
assert (delta<.000002).mean() > .90 and .075 < delta.max() < .19, (delta.max(),(delta<.000002).mean())
bpy.data.objects.remove(base, do_unlink=True)
head.data.calc_loop_triangles()
tri = [tuple(t.vertices) for t in head.data.loop_triangles]
bvh = BVHTree.FromPolygons(raised,tri,all_triangles=True)

def decimate(obj, ratio):
    focus(obj)
    m = obj.modifiers.new('Gameplay render mesh reduction', 'DECIMATE')
    m.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=m.name)

decimate(head,.086)
deltas = []
key = head.shape_key_add(name='Basis')
bald = head.shape_key_add(name='WartsBuried')
for v in head.data.vertices:
    p,n,j,d = bvh.find_nearest(v.co)
    a,b,c = tri[j]
    flat_p = barycentric_transform(p,raised[a],raised[b],raised[c],flat[a],flat[b],flat[c])
    dif = flat_p-p
    w = dif.length
    assert w < .20
    bald.data[v.index].co = v.co + dif
    deltas.append(w)
# Front and rear materials retain their v12 colours/UVs. Only the active crown region glows.
for m0,s in zip(list(head.data.materials),['Face','Back']):
    m = m0.copy()
    m.name = 'IbojitchWartGlow' + s
    head.data.materials.append(m)
for face in head.data.polygons:
    if max(deltas[i] for i in face.vertices) > .004:
        face.material_index += 2
assert sum(1 for p in head.data.polygons if p.material_index>=2) > 100
head.name = 'Ibojitch_Head'
for o in body:
    decimate(o,.19)
    o.name = o.name.removeprefix('v12 | ')
assert sum(len(o.data.polygons) for o in [head,*body]) < 40000

# Take a single seamless in-place stride from the v12 motion test.
walk = []
root = rig.pose.bones['root']
for i in range(33):
    S.frame_set(121+i)
    d = {b.name:b.rotation_quaternion.copy() for b in rig.pose.bones}
    loc = root.location + root.bone.matrix_local.to_3x3().inverted() @ Vector((0,.465*i/32,0))
    walk.append((d,loc.copy()))
assert (walk[0][1]-walk[-1][1]).length < .00003
rig.animation_data.action = None

# Use relative pose-to-pose rotations from the game's original clips, not the test poses.
bpy.ops.import_scene.gltf(filepath=str(legacy))
old = next(x for x in bpy.context.selected_objects if x.type=='ARMATURE')
source_map = {'root':'Root','chest':'Spine','head':'Head'}
for side in 'LR':
    for n,n0 in [('upper_arm','UpperArm'),('forearm','Forearm'),('thigh','Thigh'),('shin','Shin'),('foot','Foot')]:
        source_map[f'{n}.{side}'] = f'{n0}_{side}'
old.animation_data.use_nla = False
retarget = {}
for name,frames in [('Idle',48),('Attack',24),('Guard',24)]:
    action = next(a for a in bpy.data.actions if a.name.startswith(name+'_IbojitchRig'))
    old.animation_data.action = action
    a,z = action.frame_range
    clip = []
    for i in range(frames+1):
        f = a+(z-a)*i/frames
        S.frame_set(math.floor(f),subframe=f%1)
        clip.append(({n:old.pose.bones[o].matrix.to_quaternion() for n,o in source_map.items()},
                     old.pose.bones['Root'].head.copy()))
    q0,p0 = clip[0]
    retarget[name] = [({n:q @ q0[n].inverted() for n,q in qs.items()},p-p0) for qs,p in clip]

# Remove the input-only actions so Blender doesn't broadcast them to the export rig.
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)

def reset():
    for b in rig.pose.bones:
        b.location = (0,0,0)
        b.rotation_quaternion = (1,0,0,0)
    bpy.context.view_layer.update()

def keyframe(frame):
    for b in rig.pose.bones:
        b.keyframe_insert(data_path='rotation_quaternion',frame=frame,group=b.name)
    root.keyframe_insert(data_path='location',frame=frame,group=root.name)

# Correct for differing limb lengths without modifying gameplay movement.
feet = [o for o in body if o.name.startswith('leg and flat sole')]
rot = root.bone.matrix_local.to_3x3().inverted()
for name,samples in [('Idle',retarget['Idle']),('Walk',walk),('Attack',retarget['Attack']),('Guard',retarget['Guard'])]:
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    for i,(q,location) in enumerate(samples):
        reset()
        if name == 'Walk':
            for n,t in q.items(): rig.pose.bones[n].rotation_quaternion = t
            root.location = location
        else:
            root.location = rot @ location
            bpy.context.view_layer.update()
            for bone in rig.pose.bones:
                if bone.name not in q: continue
                goal = q[bone.name] @ bone.bone.matrix_local.to_quaternion()
                if name=='Idle' and bone.name=='head':
                    goal = bone.bone.matrix_local.to_quaternion()
                bone.rotation_quaternion = bone.matrix.to_quaternion().inverted() @ goal
                bpy.context.view_layer.update()
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        floor = min(v.co.z for o in feet for v in o.evaluated_get(dg).data.vertices)
        if floor < -.002:
            root.location += rot @ Vector((0,0,-floor))
        keyframe(i+1)
    for curve in action.fcurves:
        for k in curve.keyframe_points: k.interpolation = 'LINEAR'
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name,1,action)
    track.mute = True
    rig.animation_data.action = None
reset()
rig.animation_data.use_nla = True
S.frame_set(1)

bpy.ops.object.select_all(action='DESELECT')
for o in [rig,head,*body]: o.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,
    export_animations=True,export_animation_mode='ACTIONS',export_morph_normal=True,export_morph_animation=False)
# Keep the game-side procedural Spin's existing bone names without changing the v12 source rig.
raw = output.read_bytes()
n = struct.unpack_from('<I',raw,12)[0]
doc = json.loads(raw[20:20+n]); binary = raw[20+n:]
for node in doc['nodes']:
    for side in 'LR':
        for a,b in [('upper_arm','UpperArm'),('forearm','Forearm')]:
            if node.get('name')==a+'.'+side: node['name']=b+'_'+side
assert {a['name'] for a in doc['animations']}=={'Idle','Walk','Attack','Guard'}
assert max(deltas)>.075 and len(feet)==2
meta = json.dumps(doc,separators=(',',':')).encode()
meta += b' ' * (-len(meta)%4)
output.write_bytes(struct.pack('<4sIII4s',b'glTF',2,20+len(meta)+len(binary),len(meta),b'JSON')+meta+binary)
print('GAME_PLAYER_OK', len(head.data.vertices), [len(o.data.vertices) for o in body],output.stat().st_size,flush=True)

"""Structural validation of the shipping GLB. Runs in standard Python."""
import json,struct,math
from pathlib import Path
here=Path(__file__).resolve().parent
raw=((here/'boss_robot.glb') if (here/'boss_robot.glb').is_file() else here.parents[1]/'assets'/'boss_robot.glb').read_bytes()
_,version,length=struct.unpack_from('<4sII',raw)
assert raw[:4]==b'glTF' and version==2 and length==len(raw)
n,typ=struct.unpack_from('<I4s',raw,12)
assert typ==b'JSON'
j=json.loads(raw[20:20+n])
binlen,btype=struct.unpack_from('<I4s',raw,20+n)
assert btype==b'BIN\0'
data=memoryview(raw)[28+n:28+n+binlen]
read_types={5120:'b',5121:'B',5122:'h',5123:'H',5125:'I',5126:'f'}
read_width={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def get(i):
    a=j['accessors'][i];view=j['bufferViews'][a['bufferView']]
    fmt='<'+str(read_width[a['type']])+read_types[a['componentType']]
    step=view.get('byteStride',struct.calcsize(fmt))
    start=view.get('byteOffset',0)+a.get('byteOffset',0)
    for k in range(a['count']):
        yield struct.unpack_from(fmt,data,start+k*step)
nodes=j['nodes']
names={n.get('name'):i for i,n in enumerate(nodes)}
parent={c:i for i,n in enumerate(nodes) for c in n.get('children',[])}
sockets={'Eye':'Head','Chest':'Torso','Fist_L':'Fist.L','Fist_R':'Fist.R','Foot_L':'Foot.L','Foot_R':'Foot.R',
  'GroundImpact':'Root','Smoke_L':'Torso','Smoke_R':'Torso'}
for k,expected in sockets.items():
    assert sum(n.get('name')==k for n in nodes)==1,k
    assert names[expected]==parent[names[k]],(k,nodes[parent[names[k]]]['name'])
expected={'Idle':2,'Walk':1.2,'Punch':1.2,'SpinAttack':1.5,'GroundSlam':1.8,'Charge':1.2,'Guard':1,'Hit':.3,'Stagger':1.5,'Overheat':2,'Enrage':2,'Defeat':2}
loops={'Idle','Walk','Guard','Overheat'}
assert set(expected)=={a['name'] for a in j['animations']}
assert len(j['skins'])==1 and len(j['skins'][0]['joints'])==18
prims=[p for m in j['meshes'] for p in m['primitives']]
tris=sum(j['accessors'][p['indices']]['count']//3 for p in prims)
assert 5000<=tris<=10000 and len(prims)==7 and not j.get('textures')
for p in prims:
    for w in get(p['attributes']['WEIGHTS_0']):
        positive=[x for x in w if x>.00001]
        assert len(positive)==1 and abs(positive[0]-1)<1e-5,w
look={m['name']:m for m in j['materials']}
assert look['Sensor_Emissive']['emissiveFactor'][0]>0
assert look['Vent_Emissive']['emissiveFactor'][0]>0
assert look['Sensor_Emissive'] is not look['Vent_Emissive']
report={}
for a in j['animations']:
    name=a['name'];arrays=[]
    for ch in a['channels']:
        s=a['samplers'][ch['sampler']]; t=list(get(s['input'])); v=list(get(s['output']))
        arrays.append((t,v))
        k=nodes[ch['target']['node']].get('name')
        if k=='Root' and ch['target']['path']=='translation':
            assert all(math.dist(row,v[0])<1e-5 for row in v),(name,'root translation')
        if k=='Boss_Robot' and ch['target']['path']=='translation':
            assert all(math.dist(row,v[0])<1e-5 for row in v),(name,'object translation')
        if name in loops:
            d=math.dist(v[0],v[-1])
            if ch['target']['path']=='rotation':
                d=min(d,math.dist(v[0],tuple(-x for x in v[-1])))
            assert d<.006,(name,k,ch['target']['path'],d)
    t0=min(t[0][0] for t,_ in arrays); t1=max(t[-1][0] for t,_ in arrays)
    assert abs(t1-t0-expected[name])<.018,(name,t0,t1)
    assert len(a['channels'])>=6,(name,len(a['channels']))
    report[name]={'seconds':round(t1-t0,4),'tracks':len(arrays),'loop':name in loops}
report={'triangles':tris,'bones':18,'materials':len(look),'rigidWeights':True,'sockets':sockets,'animations':report}
print('BOSS_GLTF_CHECK '+json.dumps(report))

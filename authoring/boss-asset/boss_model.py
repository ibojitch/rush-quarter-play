"""Rigid procedural shell parts. Coordinates: X across, -Y forward, +Z up."""
import math
import bpy
from mathutils import Vector
from math import pi, sin, cos

def build_shell():
    mats={}
    def rgb(h):
        r,g,b=bytes.fromhex(h)
        return tuple(v/255/12.92 if v/255<.04045 else ((v/255+.055)/1.055)**2.4 for v in (r,g,b))
    def material(name,color,met,rough,em=None,strength=0):
        m=bpy.data.materials.new(name);m.use_nodes=True
        c=rgb(color);m.diffuse_color=(*c,1)
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=(*c,1);p.inputs['Metallic'].default_value=met
        p.inputs['Roughness'].default_value=rough
        if em:
            p.inputs['Emission Color'].default_value=(*rgb(em),1);p.inputs['Emission Strength'].default_value=strength
        mats[name]=m
    material('Armor_Graphite','303844',.63,.41)
    material('Armor_Blue_Slate','394C5F',.53,.42)
    material('Machined_Edges','728997',.48,.34)
    material('Joint_Carbon','141B26',.27,.52)
    material('Service_Amber','CE8B36',.30,.50)
    material('Sensor_Emissive','8F1020',.23,.26,'FF1326',2.10)
    material('Vent_Emissive','632B25',.38,.44,'FF5922',.90)
    A,B,E,K,Y,L,V=mats
    parts=[]
    def part(o,name,mat,bone,bevel=0,smooth=False):
        o.name=name;o.data.materials.append(mats[mat])
        if bevel:
            b=o.modifiers.new('Machined chamfer','BEVEL');b.width=bevel;b.segments=1
            bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=b.name)
        if smooth:
            for face in o.data.polygons:face.use_smooth=len(face.vertices)==4
        parts.append((o,bone));return o
    def box(name,p,dim,mat,bone,bevel=.065,angles=(0,0,0)):
        bpy.ops.mesh.primitive_cube_add(size=1,location=p)
        o=bpy.context.object;o.dimensions=dim
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.rotation_euler=angles
        return part(o,name,mat,bone,bevel)
    def rod(name,a,b,r1,r2,n,mat,bone,bevel=0):
        v=Vector(b)-Vector(a)
        bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r1,radius2=r2,depth=v.length,location=(Vector(a)+Vector(b))/2)
        o=bpy.context.object;o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
        return part(o,name,mat,bone,bevel)
    def rings(name,x,y,profiles,n,mat,bone,angle=pi/8,smooth=False):
        verts=[(x+sx*cos(angle+i*2*pi/n),y+dy+sy*sin(angle+i*2*pi/n),z)
            for z,sx,sy,dy in profiles for i in range(n)]
        faces=[tuple(range(n-1,-1,-1))]
        for j in range(len(profiles)-1):
            a=j*n
            faces.extend((a+i,a+(i+1)%n,a+n+(i+1)%n,a+n+i) for i in range(n))
        faces.append(tuple((len(profiles)-1)*n+i for i in range(n)))
        m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
        o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o)
        return part(o,name,mat,bone,smooth=smooth)
    def plate(name,points,yfront,yback,mat,bone):
        vs=[(x,y,z) for y in [yfront,yback] for x,z in points];n=len(points)
        fs=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]
        fs.extend((i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n))
        m=bpy.data.meshes.new(name);m.from_pydata(vs,[],fs)
        o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o)
        # Convex profile: material edge is formed by a small extrusion, not textures.
        return part(o,name,mat,bone)
    def washer(name,x,z,y,r,w,n,mat,bone,deep=.15):
        vs=[(x+q*cos(k*2*pi/n),y+d,z+q*sin(k*2*pi/n)) for d,q in [(0,r),(-deep,r*.98),(-deep,r-w),(0,r-w*.80)] for k in range(n)]
        fs=[(j*n+i,j*n+(i+1)%n,((j+1)%4)*n+(i+1)%n,((j+1)%4)*n+i) for j in range(4) for i in range(n)]
        m=bpy.data.meshes.new(name);m.from_pydata(vs,[],fs)
        o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o)
        return part(o,name,mat,bone)
    # Chassis. Contiguous silhouette, nested independent plates over darker joints.
    rings('Hip cast block',0,0,[(1.1,.40,.43,.04),(1.3,.92,.67,.03),(1.77,1,.67,0),(2.02,.74,.59,0)],12,K,'Pelvis')
    plate('Armored center keel',[(-.40,1.91),(-.33,1.43),(-.16,.98),(.16,.98),(.33,1.43),(.40,1.91)],-.73,-.49,B,'Pelvis')
    rings('Thorax pressure vessel',0,0,[(1.82,.49,.58,.16),(2.13,.96,.83,.14),(2.69,1.36,.99,.10),(3.63,1.43,1.00,.09),(4.34,1.32,.95,.08),(4.78,1.04,.75,.05),(5.07,.58,.61,.03),(5.22,.28,.39,0)],16,A,'Torso')
    rings('Crown ridge casting',0,.04,[(4.26,1.13,.92,0),(4.53,1.13,.89,0),(4.91,.88,.75,0),(5.23,.54,.58,0),(5.40,.22,.34,.01)],12,B,'Torso')
    box('Crown center spine',(0,-.42,4.94),(.32,.64,.83),E,'Torso',.11,(.30,0,0))
    box('Chest lower bumper',(0,-.66,2.30),(1.42,.55,.28),E,'Torso',.105,(.04,0,0))
    for s in (-1,1):
        plate(f'Abdominal split rail {s}',[(s*x,z) for x,z in [(.08,2.30),(.16,2.15),(.79,2.22),(1.13,2.68),(.98,2.94),(.71,2.55)]][::s],
            -.81,-.59,B,'Torso')
        box(f'Shoulder saddle {s}',(s*.88,-.39,4.43),(.45,.76,.46),A,'Torso',.11,(.27,s*.32,.08*s))
        for i in range(3):
            box(f'Ventral heat slit {s}/{i}',(s*(.53+.14*i),-.88+.04*i,2.60+.092*i),(.13,.055,.065),V,'Torso',.014,(0,-s*.50,0))
        # Rear radiator and smoke collar. No projectile assemblies.
        box(f'Heat pack {s}',(s*.75,.81,3.62),(.69,.68,1.49),K,'Torso',.14)
        box(f'Heat guard {s}',(s*.85,1.105,3.73),(.60,.21,1.39),B,'Torso',.075)
        for i in range(4):
            box(f'Rear fin {s}/{i}',(s*.85,1.256,3.21+.27*i),(.49,.19,.12),E,'Torso',.026)
            box(f'Rear heat stripe {s}/{i}',(s*.85,1.345,3.17+.27*i),(.39,.025,.035),V,'Torso',.006)
        rod(f'Exhaust neck {s}',(s*.71,.75,4.26),(s*.79,.90,4.89),.27,.27,12,E,'Torso',.032)
        rod(f'Exhaust dark well {s}',(s*.789,.90,4.87),(s*.795,.905,4.916),.196,.192,12,K,'Torso')
        box(f'Amber stripe {s}',(s*1.25,-.345,3.94),(.24,.04,.14),Y,'Torso',.012,(0,.36*s,0))
    # Single photoreceptor recessed in a round dark bonnet.
    rod('Sensor case',(0,-.62,3.32),(0,-1.14,3.32),.84,.75,16,K,'Head',.045)
    washer('Machined monocular bezel',0,3.32,-1.04,.80,.12,16,E,'Head',.14)
    rod('Black ceramic mask',(0,-1.10,3.32),(0,-1.17,3.32),.665,.639,16,A,'Head',.022)
    washer('Lens seat',0,3.27,-1.183,.42,.069,16,K,'Head',.064)
    rod('Eyeshade dim ring',(0,-1.186,3.27),(0,-1.246,3.27),.356,.333,16,E,'Head',.012)
    rod('Single red front optic',(0,-1.235,3.27),(0,-1.278,3.27),.301,.268,20,L,'Head',.008)
    rod('Single optic concentric center',(0,-1.276,3.27),(0,-1.313,3.27),.133,.111,14,L,'Head')
    plate('Angular brow cover',[(-.69,3.59),(-.46,3.97),(0,4.08),(.46,3.97),(.69,3.59),(.32,3.66),(0,3.73),(-.32,3.66)],-1.163,-.96,B,'Head')
    for s in (-1,1):
        box(f'Mask clasp {s}',(s*.62,-1.19,3.48),(.12,.075,.25),A,'Head',.035,(0,.25*s,0))
        rod(f'Mask pivot rivet {s}',(s*.568,-1.19,3.13),(s*.568,-1.247,3.13),.058,.054,8,E,'Head')
    for s,side in ((1,'L'),(-1,'R')):
        sh=f'Shoulder.{side}'; u=f'UpperArm.{side}'; f=f'Forearm.{side}'; hand=f'Fist.{side}'
        th=f'Thigh.{side}'; sn=f'Shin.{side}'; ft=f'Foot.{side}'
        p=lambda x,y,z:(s*x,y,z)
        rings(f'Bell shaped pauldron {side}',s*1.48,.025,[(2.98,.40,.58,-.02),(3.16,.74,.70,0),(3.63,.79,.70,.03),(4.08,.65,.62,.04),(4.39,.41,.44,.04),(4.46,.27,.28,.06)],12,B,sh)
        rings(f'Pauldron thick rim {side}',s*1.50,.015,[(3.09,.66,.65,0),(3.17,.78,.73,0),(3.27,.77,.71,0)],12,E,sh)
        rod(f'Forged shoulder lug {side}',p(1.85,.33,3.68),p(2.86,.39,4.33),.29,.108,6,A,sh,.037)
        rod(f'Chipped metal lug cap {side}',p(2.72,.385,4.244),p(2.96,.398,4.40),.135,.035,6,E,sh)
        rod(f'Shoulder hex rivet {side}',p(1.71,-.62,3.57),p(1.71,-.73,3.57),.132,.116,8,A,sh,.012)
        for i in range(2):
            box(f'Shoulder warning mark {side}/{i}',p(1.44+.20*i,-.638,3.87),(.09,.045,.28),Y,sh,.012,(0,.45*s,0))
        rod(f'Arm hydraulic core {side}',p(1.59,.01,3.35),p(1.92,-.06,2.37),.39,.30,12,K,u)
        rings(f'Upper arm bracer {side}',s*1.70,0,[(2.49,.35,.40,-.05),(2.56,.51,.52,-.06),(2.91,.49,.51,0),(3.15,.40,.42,.02)],10,A,u)
        rod(f'Elbow pivot {side}',p(1.60,-.04,2.43),p(2.30,-.04,2.43),.27,.265,12,E,f,.025)
        rod(f'Elbow carbon insert {side}',p(2.25,-.04,2.43),p(2.33,-.04,2.43),.175,.155,10,K,f)
        rings(f'Oversized gauntlet {side}',s*1.98,-.13,[(1.48,.43,.44,0),(1.66,.55,.53,-.01),(2.03,.62,.61,0),(2.32,.60,.58,.05),(2.43,.45,.52,.08)],12,B,f)
        rings(f'Gauntlet raised cuff {side}',s*1.98,-.09,[(2.22,.57,.56,0),(2.27,.68,.64,0),(2.38,.66,.63,0),(2.44,.46,.47,0)],12,E,f)
        box(f'Gauntlet front panel {side}',p(2.02,-.65,1.98),(.56,.18,.41),A,f,.061,(.11,0,s*.03))
        for i in range(3):
            box(f'Gauntlet grille {side}/{i}',p(1.82+.17*i,-.75,2.02),(.090,.025,.15),K,f,.013,(0,0,0))
        box(f'Fist structural core {side}',p(2.00,-.19,1.27),(.99,1.01,.71),K,hand,.19)
        box(f'Fist upper impact plate {side}',p(2.00,-.44,1.41),(.91,.59,.58),A,hand,.13)
        for i in range(3):
            box(f'Fist forged knuckle {side}/{i}',p(1.71+.29*i,-.694,1.26),(.242,.21,.39),E,hand,.045)
        box(f'Fist folded thumb {side}',p(1.55,-.41,1.25),(.25,.45,.41),B,hand,.071,(0,-.20*s,0))
        rod(f'Thigh drive {side}',p(.70,0,1.74),p(.79,-.03,.80),.37,.36,12,K,th)
        rings(f'Thigh heavy shield {side}',s*.75,-.035,[(.93,.38,.42,0),(1.03,.51,.55,-.05),(1.52,.50,.51,.03),(1.69,.43,.44,.05)],10,A,th)
        rod(f'Knee shield {side}',p(.80,-.35,.99),p(.80,-.53,.99),.34,.295,12,B,sn,.035)
        rod(f'Knee center {side}',p(.80,-.52,.99),p(.80,-.60,.99),.203,.167,10,K,sn)
        rings(f'Lower leg {side}',s*.81,-.02,[(.27,.37,.42,0),(.42,.46,.44,.02),(.78,.42,.41,.05),(.93,.34,.33,.02)],10,A,sn)
        rod(f'Rear calf piston {side}',p(.95,.34,.39),p(.88,.39,.91),.101,.10,8,E,sn,.015)
        box(f'Foot sole {side}',p(.82,-.248,.11),(.99,1.27,.22),K,ft,.049)
        box(f'Foot armored shoe {side}',p(.82,-.29,.27),(.94,1.19,.39),B,ft,.11)
        box(f'Toe face {side}',p(.82,-.823,.235),(.76,.165,.265),A,ft,.058)
        for i in range(2):
            box(f'Toe running light {side}/{i}',p(.68+.28*i,-.910,.257),(.115,.028,.069),Y,ft,.015)
        for i in range(3):
            box(f'Sole tread {side}/{i}',p(.82,-.65+.39*i,.041),(.90,.16,.082),K,ft,.016)
        box(f'Hip side bumper {side}',p(.94,-.02,1.63),(.44,.66,.43),B,'Pelvis',.092)
    return parts

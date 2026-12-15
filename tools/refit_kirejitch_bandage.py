
"""Replace only Kirejitch's skinned forehead dressings, leaving animation data intact."""
import argparse
import json
from math import cos, pi, sin, sqrt
from pathlib import Path
import struct

def read_glb(path):
    b = path.read_bytes()
    magic, version, size, n, tag = struct.unpack_from("<4sIII4s", b)
    if (magic, version, size, tag) != (b"glTF", 2, len(b), b"JSON"):
        raise ValueError("Expected a glTF 2.0 binary file")
    bn, btag = struct.unpack_from("<I4s", b, 20+n)
    if btag != b"BIN\0" or 28+n+bn != len(b):
        raise ValueError("Expected one binary buffer")
    return json.loads(b[20:20+n]), b[28+n:]

def accessor(doc, data, i):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    count = {"SCALAR":1, "VEC2":2, "VEC3":3, "VEC4":4, "MAT4":16}[a["type"]]
    fmt = struct.Struct("<" + {5121:"B", 5123:"H", 5125:"I", 5126:"f"}[a["componentType"]] * count)
    offset = a.get("byteOffset", 0) + v.get("byteOffset", 0)
    stride = v.get("byteStride", fmt.size)
    return [fmt.unpack_from(data, offset+i*stride) for i in range(a["count"])]

def project_onto(doc, data, primitives):
    # Work in the forehead's tangent plane, tilted ~36 degrees to hug its upper curve.
    c, s = .81, sqrt(1-.81**2)
    def project(p):
        x,y,z = p
        return x,c*y-s*z,s*y+c*z
    def unproject(x,y,z):
        return (x,c*y+s*z,-s*y+c*z)
    triangles = []
    for prim in primitives:
        verts = [project(v) for v in accessor(doc, data, prim["attributes"]["POSITION"])]
        idx = [i[0] for i in accessor(doc, data, prim["indices"])]
        for i in range(0,len(idx),3):
            (x,y,d),(bx,by,bd),(cx,cy,cd) = (verts[n] for n in idx[i:i+3])
            a,b,e,f = bx-x,by-y,cx-x,cy-y
            det = a*f-b*e
            if abs(det) > 1e-10:
                triangles.append((x,y,d,a,b,bd-d,e,f,cd-d,det))
    def depth(x,y):
        best = None
        for ax,ay,ad,a,b,d,e,f,g,det in triangles:
            dx,dy = x-ax,y-ay
            v,w = (dx*f-dy*e)/det,(a*dy-b*dx)/det
            if min(v,w,1-v-w) >= -1e-8:
                z = ad+v*d+w*g
                best = z if best is None else max(best,z)
        if best is None:
            raise ValueError(f"Dressing fell outside the forehead: {(x,y)}")
        return best
    return project, unproject, depth

def patch(src,dst):
    doc, data = read_glb(src)
    body = next(n for n in doc["nodes"] if n["name"]=="Kirejitch_Body")
    node = next(n for n in doc["nodes"] if n["name"]=="Kirejitch_Bandage")
    head = next(i for i,n in enumerate(doc["nodes"]) if n["name"]=="Head")
    joint = doc["skins"][node["skin"]]["joints"].index(head)
    skin, *seam = [p for p in doc["meshes"][body["mesh"]]["primitives"] if
        doc["materials"][p["material"]]["name"].startswith(("Skin / golden peach","Seam /"))]
    project, unproject, depth = project_onto(doc, data, [skin])
    center_x, center_y,_ = project((-.024,1.90,.465))
    old = doc["meshes"][node["mesh"]]["primitives"]
    roles = [p["material"] for p in old]
    meta = [(a["attributes"], a["indices"]) for a in old]
    # Preserve unrelated binaries verbatim; the old dressing data is replaced/repacked, not duplicated.
    # Tuck the stylized seam under the overlap while keeping it visible in BeamAttack.
    seam_verts = [(p["attributes"]["POSITION"], accessor(doc,data,p["attributes"]["POSITION"])) for p in seam]
    seam_points = [project(v) for _,vertices in seam_verts for v in vertices]
    sy = [v[1] for v in seam_points]
    sx = [v[0] for v in seam_points]
    mx,my = (min(sx)+max(sx))/2,(min(sy)+max(sy))/2
    obsolete = {a for attrs,i in meta for a in [*attrs.values(),i]} | {i for i,_ in seam_verts}
    direct_views = {doc["accessors"][i]["bufferView"] for i in obsolete}
    retained = {a["bufferView"] for i,a in enumerate(doc["accessors"]) if i not in obsolete}
    retained |= {im["bufferView"] for im in doc.get("images",[]) if "bufferView" in im}
    if direct_views & retained:
        raise ValueError("Dressing data shares a buffer view with unrelated model data")
    binary = bytearray()
    for i,v in enumerate(doc["bufferViews"]):
        if i in direct_views:
            continue
        off=v.get("byteOffset",0)
        v["byteOffset"]=len(binary)
        binary.extend(data[off:off+v["byteLength"]])
        binary.extend(b'\0'*(-len(binary)%4))

    def buffer(id, rows, struct_fmt, component, typ, bounds=False):
        a=doc["accessors"][id]
        fmt=struct.Struct("<"+struct_fmt)
        v=doc["bufferViews"][a["bufferView"]]
        v["byteOffset"]=len(binary)
        v["byteLength"]=fmt.size*len(rows)
        v.pop("byteStride",None)
        for row in rows: binary.extend(fmt.pack(*row))
        binary.extend(b'\0'*(-len(binary)%4))
        a.update(componentType=component, type=typ,count=len(rows))
        a.pop("byteOffset",None); a.pop("normalized",None)
        a.pop("min",None); a.pop("max",None)
        if bounds:
            a["min"]=[min(c) for c in zip(*rows)]
            a["max"]=[max(c) for c in zip(*rows)]

    for layer,(i,vertices) in enumerate(seam_verts):
        mapped=[]
        for v in vertices:
            x,y,_=project(v)
            x,y=center_x+(x-mx)*.33,center_y+(y-my)*.26
            mapped.append(unproject(x,y,depth(x,y)+.002+layer*.001))
        buffer(i,mapped,"fff",5126,"VEC3",True)
    groups=[([],[]) for _ in roles]
    def shape(mat, theta, half, rad, base, lip=.0, at=0, shift=0):
        """Rounded capsule with a tessellated face so it follows the head, not a flat decal."""
        pts,idx=groups[mat]
        m=len(pts); a,b=cos(theta),sin(theta)
        if half>.2:
            cap=half-rad
            tips=[cap+rad*sin(pi*i/8) for i in range(1,5)]
            us=[-t for t in tips[::-1]]+[-cap,-cap*.75,-cap*.5,-cap*.25,0,cap*.25,cap*.5,cap*.75,cap]+tips
            across=5
        else:
            n=7 if half>.03 else 5
            us=[-half+2*half*j/(n-1) for j in range(n)]
            across=5 if half>.03 else 3
        for u in us:
            radius=sqrt(max(.000001,rad*rad-max(0,abs(u)-(half-rad))**2))
            for k in range(across):
                w=-1+2*k/(across-1)
                v=w*radius
                x=center_x+(u+at)*a-(v+shift)*b
                y=center_y+(u+at)*b+(v+shift)*a
                z=depth(x,y)+base+lip*(1-w*w)
                pts.append(unproject(x,y,z))
        for i in range(len(us)-1):
            for k in range(across-1):
                p=m+i*across+k
                idx.extend((p,p+across,p+1,p+1,p+across,p+across+1))

    a,b=-pi*.255,pi*.25
    # Thin matte rounded adhesive strips. The long under strip intersects only beneath the top strip.
    shape(0,a,.229,.054,.009,.002)
    shape(1,a,.224,.049,.013,.002)
    shape(0,b,.221,.055,.019,.002)
    shape(1,b,.216,.050,.023,.002)
    # Slightly raised gauze and two pinholes per exposed end (subtle, not painted outlines).
    shape(2,b,.058,.040,.028,.001)
    for j,theta in enumerate((a,b)):
        for at in (-.145,.145):
            for side in (-1,1):
                shape(0,theta,.006,.0045,.017 if j==0 else .028,at=at,shift=side*.012)
    for i,(p,(attrs,inds),(verts,idx)) in enumerate(zip(old,meta,groups)):
        norms=[[0.,0.,0.] for _ in verts]
        for u,v,w in zip(idx[::3],idx[1::3],idx[2::3]):
            a1,b1,c1=(verts[v][k]-verts[u][k] for k in range(3))
            a2,b2,c2=(verts[w][k]-verts[u][k] for k in range(3))
            norm=(b1*c2-c1*b2,c1*a2-a1*c2,a1*b2-b1*a2)
            for j in (u,v,w):
                for k in range(3): norms[j][k]+=norm[k]
        norms=[tuple(v/sqrt(sum(x*x for x in n)) for v in n) for n in norms]
        buffer(attrs["POSITION"],verts,"fff",5126,"VEC3",True)
        buffer(attrs["NORMAL"],norms,"fff",5126,"VEC3")
        buffer(attrs["JOINTS_0"],[(joint,0,0,0)]*len(verts),"BBBB",5121,"VEC4")
        buffer(attrs["WEIGHTS_0"],[(1,0,0,0)]*len(verts),"ffff",5126,"VEC4")
        buffer(inds,[(i,) for i in idx],"H",5123,"SCALAR")
    # Small tonal separation, rather than an ink outline.
    for i,color in zip(roles,[(.44,.245,.115,1),(.76,.472,.26,1),(.91,.735,.503,1)]):
        pbr=doc["materials"][i]["pbrMetallicRoughness"]
        pbr["baseColorFactor"]=color
        pbr["roughnessFactor"]=.81
    doc["buffers"][0]["byteLength"]=len(binary)
    chunk=json.dumps(doc,ensure_ascii=False,separators=(",",":")).encode("utf-8")
    chunk+=b" "*(-len(chunk)%4)
    dst.write_bytes(struct.pack("<4sIII4s",b"glTF",2,28+len(chunk)+len(binary),len(chunk),b"JSON")
        +chunk+struct.pack("<I4s",len(binary),b"BIN\0")+binary)
    print(f"{dst.name}: {sum(len(idx)//3 for _,idx in groups)} triangles, Head joint {joint}")

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source",type=Path)
    cli.add_argument("output",type=Path)
    a=cli.parse_args()
    if a.source.resolve()==a.output.resolve():
        cli.error("Write a new GLB so the input is preserved.")
    patch(a.source,a.output)

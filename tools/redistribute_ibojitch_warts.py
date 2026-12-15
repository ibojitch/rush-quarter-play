
"""Redistribute the original nine Ibojitch warts over the crown without changing topology."""
from argparse import ArgumentParser
from math import sqrt
import json
from pathlib import Path
import struct

from refit_kirejitch_bandage import accessor, read_glb

# glTF coordinates: +y is up, +z is front. Keep front nubs above the forehead.
HEAD_INSIDE = (0., 1.50, .01)
CROWN_RAYS = ((-.76,.58,.025),(-.43,.91,.20),(-.50,.56,-.62),(-.03,.97,.20),
              (-.03,1.,-.35),(0.,.57,-.82),(.44,.90,.24),(.53,.64,-.61),(.80,.54,-.015))

def components(points, index):
    """Weld coincident vertices for grouping only; keep all original vertices and faces."""
    parent = list(range(len(points)))
    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    def union(a,b):
        parent[root(b)] = root(a)
    same = {}
    for i, p in enumerate(points):
        key = tuple(round(v, 5) for v in p)
        union(same.setdefault(key, i),i)
    for i in range(0, len(index), 3):
        a,b,c = index[i:i+3]
        union(a,b)
        union(a,c)
    groups = {}
    for i in range(len(points)):
        groups.setdefault(root(i), []).append(i)
    return list(groups.values())

def add(a,b): return tuple(x+y for x,y in zip(a,b))
def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def mul(a,t): return tuple(x*t for x in a)
def dot(a,b): return sum(x*y for x,y in zip(a,b))
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(a): return mul(a,1/sqrt(dot(a,a)))

def surface_hit(vertices, normals, faces, ray):
    """Cast from inside the head and interpolate the rendered surface normal."""
    d = unit(ray)
    closest = float("inf")
    found = None
    for i in range(0,len(faces),3):
        ai,bi,ci=faces[i:i+3]
        a,b,c=vertices[ai],vertices[bi],vertices[ci]
        e,f=sub(b,a),sub(c,a)
        h=cross(d,f)
        det=dot(e,h)
        if abs(det)<1e-10:
            continue
        q0=sub(HEAD_INSIDE,a)
        u=dot(q0,h)/det
        q=cross(q0,e)
        v=dot(d,q)/det
        t=dot(f,q)/det
        if min(u,v,1-u-v)>=-1e-8 and 0<t<closest:
            closest=t
            n=unit(add(mul(normals[ai],1-u-v),add(mul(normals[bi],u),mul(normals[ci],v))))
            found=add(HEAD_INSIDE,mul(d,t)),n if dot(n,d)>0 else mul(n,-1)
    if found is None:
        raise ValueError("No intersection on the head")
    return found

def align(v, before, after):
    """The shortest rigid rotation mapping the original tip axis onto the surface normal."""
    axis=cross(before,after)
    c=dot(before,after)
    if c < -1+1e-8:
        axis=unit(cross(before,(1,0,0) if abs(before[0])<.8 else (0,1,0)))
        return sub(mul(axis,2*dot(v,axis)),v)
    av=cross(axis,v)
    return add(v,add(av,mul(cross(axis,av),1/(1+c))))

def tip_axis(points, group, centre, outward):
    # Average the original outer tip cap instead of treating side vertices as the tip.
    rel=[sub(points[i],centre) for i in group]
    ranked=sorted(rel,key=lambda p:dot(p,outward),reverse=True)
    peak=dot(ranked[0],outward)
    cap=[p for p in ranked if dot(p,outward)>=peak-.010]
    return unit(tuple(sum(col) for col in zip(*cap)))

def main(src, dst):
    doc,data = read_glb(src)
    def mesh(name):
        return doc["meshes"][next(n["mesh"] for n in doc["nodes"] if n.get("name")==name)]
    wart, = mesh("Ibojitch_Warts")["primitives"]
    position = wart["attributes"]["POSITION"]
    points = accessor(doc,data,position)
    ids = [v[0] for v in accessor(doc,data,wart["indices"])]
    islands = sorted(components(points,ids), key=lambda g:min(points[i][0] for i in g))
    if len(islands) != len(CROWN_RAYS):
        raise ValueError(f"Expected nine warts; found {len(islands)}")
    head = next(p for p in mesh("Ibojitch_Body")["primitives"]
                if doc["materials"][p["material"]]["name"]=="Purple / lilac face")
    skin = accessor(doc,data,head["attributes"]["POSITION"])
    faces = [i[0] for i in accessor(doc,data,head["indices"])]
    skin_normals=accessor(doc,data,head["attributes"]["NORMAL"])
    normal=wart["attributes"]["NORMAL"]
    wart_normals=accessor(doc,data,normal)
    binary=bytearray(data)
    def write_vertex(acc,i,values):
        a=doc["accessors"][acc];v=doc["bufferViews"][a["bufferView"]]
        assert a["componentType"]==5126 and a["type"]=="VEC3"
        offset=v.get("byteOffset",0)+a.get("byteOffset",0)+i*v.get("byteStride",12)
        struct.pack_into("<fff",binary,offset,*values)
        return struct.unpack_from("<fff",binary,offset)
    new_positions=[None]*len(points)
    for group,ray in zip(islands,CROWN_RAYS):
        centre=tuple((min(c)+max(c))/2 for c in zip(*(points[i] for i in group)))
        _,old_normal=surface_hit(skin,skin_normals,faces,sub(centre,HEAD_INSIDE))
        old_tip=tip_axis(points,group,centre,old_normal)
        surface,new_normal=surface_hit(skin,skin_normals,faces,ray)
        target=add(surface,mul(new_normal,-.006))
        for i in group:
            rotated=align(sub(points[i],centre),old_tip,new_normal)
            new_positions[i]=write_vertex(position,i,add(target,rotated))
            write_vertex(normal,i,unit(align(wart_normals[i],old_tip,new_normal)))
        assert dot(align(old_tip,old_tip,new_normal),new_normal)>.99999
    a=doc["accessors"][position]
    a["min"]=[min(c) for c in zip(*new_positions)]
    a["max"]=[max(c) for c in zip(*new_positions)]
    j = json.dumps(doc,ensure_ascii=False,separators=(",",":")).encode()
    j += b" "*(-len(j)%4)
    dst.write_bytes(struct.pack("<4sIII4s",b"glTF",2,28+len(j)+len(binary),len(j),b"JSON")
        +j+struct.pack("<I4s",len(binary),b"BIN\0")+binary)
    print(f"{len(islands)} warts; {len(ids)//3} triangles, original mesh node and material preserved.")

if __name__=="__main__":
    ap=ArgumentParser(description=__doc__)
    ap.add_argument("original",type=Path)
    ap.add_argument("output",type=Path)
    a=ap.parse_args()
    if a.original.resolve()==a.output.resolve():
        ap.error("Write to a new path to preserve the original.")
    main(a.original,a.output)

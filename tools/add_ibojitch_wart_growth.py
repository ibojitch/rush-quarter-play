"""Add the buried wart pose to the Phase 5 player GLB without changing the rig."""
from argparse import ArgumentParser
import json
from pathlib import Path
import struct

from redistribute_ibojitch_warts import (
    HEAD_INSIDE, CROWN_RAYS, accessor, add, components, dot, mul, read_glb,
    sub, surface_hit,
)


def patch(source, output):
    doc, data = read_glb(source)
    def mesh(name):
        return doc["meshes"][next(n["mesh"] for n in doc["nodes"] if n["name"] == name)]

    wart_mesh = mesh("Ibojitch_Warts")
    wart, = wart_mesh["primitives"]
    if "targets" in wart:
        raise ValueError("Start from the player model without the buried pose")
    head = next(p for p in mesh("Ibojitch_Body")["primitives"]
                if doc["materials"][p["material"]]["name"] == "Purple / lilac face")
    def vertices(p, attribute):
        return accessor(doc, data, p["attributes"][attribute])

    skin, normals = (vertices(head, name) for name in ("POSITION", "NORMAL"))
    faces = [v[0] for v in accessor(doc, data, head["indices"])]
    points = vertices(wart, "POSITION")
    islands = components(points, [v[0] for v in accessor(doc, data, wart["indices"])])
    sites = [surface_hit(skin, normals, faces, ray) for ray in CROWN_RAYS]
    if len(islands) != len(sites):
        raise ValueError("Wart count does not match the crown layout")
    deltas = [None] * len(points)
    for group in islands:
        center = tuple((min(c) + max(c)) / 2 for c in zip(*(points[i] for i in group)))
        def distance(site):
            offset = sub(center, site[0])
            return dot(offset, offset)
        site = min(sites, key=distance)
        sites.remove(site)
        surface, normal = site
        if distance(site) > .060 ** 2:
            raise ValueError("Unexpected wart placement; use the redistributed asset")
        # Rigid translation along the exact surface normal used for placement.
        # Place even the tip below the skin, with extra clearance for curvature.
        depth = max(dot(sub(points[i], surface), normal) for i in group) + .030
        delta = mul(normal, -depth)
        for i in group:
            point = add(points[i], delta)
            boundary, _ = surface_hit(skin, normals, faces, sub(point, HEAD_INSIDE))
            radial, limit = sub(point, HEAD_INSIDE), sub(boundary, HEAD_INSIDE)
            if dot(radial, radial) >= dot(limit, limit):
                raise ValueError("The buried pose leaves a wart vertex above the head")
            deltas[i] = delta

    binary = bytearray(data)
    binary.extend(b"\0" * (-len(binary) % 4))
    index = len(doc["bufferViews"])
    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(binary),
                               "byteLength": 12 * len(points), "target": 34962})
    binary.extend(b"".join(struct.pack("<3f", *v) for v in deltas))
    doc["buffers"][0]["byteLength"] = len(binary)
    wart["targets"] = [{"POSITION": len(doc["accessors"])}]
    wart["material"] = head["material"]
    doc["accessors"].append({"bufferView": index, "componentType": 5126, "type": "VEC3",
                             "count": len(points), "min": list(map(min, zip(*deltas))),
                             "max": list(map(max, zip(*deltas)))})
    wart_mesh["weights"] = [0]
    wart_mesh.setdefault("extras", {})["targetNames"] = ["WartsBuried"]
    meta = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    meta += b" " * (-len(meta) % 4)
    output.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(meta) + len(binary), len(meta), b"JSON")
                       + meta + struct.pack("<I4s", len(binary), b"BIN\0") + binary)
    print(f"{len(islands)} warts: identical head material, verified buried vertices, unchanged rig")


if __name__ == "__main__":
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("original", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    if args.original.resolve() == args.output.resolve():
        cli.error("Write to a separate output path")
    patch(args.original, args.output)

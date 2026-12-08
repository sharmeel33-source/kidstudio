"""
Builds the app's boys' shirt from the imported Sketchfab model.

Run inside Blender with model-source/shirt-working.blend open. To also write
the app's model (public/models/boys-shirt.glb):
  blender --background shirt-working.blend --python build_shirt.py -- --export
Safe to re-run:
it only rebuilds the "boys_shirt" collection and never edits the imported
originals (they are just hidden).

Source model: "men's caro flannel shirt" by funlab117 (Sketchfab), CC BY 4.0.

Conventions of the result
  - metres, upright, front faces -Y (becomes +Z in glTF), centred on origin
  - left / right are the WEARER's left / right
  - UVs are the sewing pattern in millimetres (1 UV unit = 1 mm)
  - NOT yet scaled to a kids' size (waiting for the approved size chart)
"""
import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

O = bpy.data.objects
COLLECTION = "boys_shirt"

# Visual proportions for the preview only. These are NOT garment measurements.
# Fraction of the way from the top of the shoulder to the end of the cuff.
SLEEVE_CUT = {"half": 0.45, "threequarter": 0.74}
BAND_WIDTH = {"half": 0.024, "threequarter": 0.028}
BAND_RAISE = 0.0018    # how far the hem band stands off the sleeve (m)
BAND_OVERHANG = 0.0015  # how far it wraps past the cut edge (m)
BUTTON_TRIS = 420  # enough for a round outline close up

# (shell object(s) with millimetre UVs, thin visible layer that marks its outside)
PIECES = {
    "front_a": ([6], 8), "front_b": ([10], 12), "back": ([14, 15], 17), "yoke": ([19], 21),
    "sleeve_a": ([23], 25), "panel_a": ([27], 29), "placket_a": ([43], 45), "cuff_a": ([47], 49),
    "sleeve_b": ([39], 41), "panel_b": ([31], 33), "placket_b": ([35], 37), "cuff_b": ([51], 53),
    "collar": ([55], 57), "stand": ([59], 61),
}
STAND_THICKNESS = 0.0016  # gives the mandarin collar a solid, sewn-looking edge (m)


def obj(n):
    return O["Object_%d" % n]


# ── garment frame: undo the Sketchfab yaw / tilt and centre ──────────────────
ROT = O["Cloth_1"].matrix_world.inverted()
_all = [ROT @ (obj(p[1]).matrix_world @ v.co)
        for p in PIECES.values() for v in obj(p[1]).data.vertices]
CENTRE = Vector([(min(p[i] for p in _all) + max(p[i] for p in _all)) / 2 for i in range(3)])


def to_garment(world_co):
    return ROT @ world_co - CENTRE


# ── scene helpers ────────────────────────────────────────────────────────────
def fresh_collection():
    old = bpy.data.collections.get(COLLECTION)
    if old:
        for o in list(old.objects):
            me = o.data
            O.remove(o, do_unlink=True)
            if me and me.users == 0:
                bpy.data.meshes.remove(me)
        bpy.data.collections.remove(old)
    col = bpy.data.collections.new(COLLECTION)
    bpy.context.scene.collection.children.link(col)
    return col


def material(name, rgb, roughness):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = False  # single-layer cloth must show both sides
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    return m


def make_object(col, name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
        p.material_index = 0
    o = O.new(name, me)
    col.objects.link(o)
    return o


def add_triangles(bm, uv_layer, source, tri_ids, cache):
    """Copy chosen triangles of a source object into bm, in the garment frame."""
    me = source.data
    uvs = me.uv_layers[0].data
    for t in tri_ids:
        tri = me.loop_triangles[t]
        verts = []
        for vi in tri.vertices:
            key = (source.name, vi)
            if key not in cache:
                cache[key] = bm.verts.new(to_garment(source.matrix_world @ me.vertices[vi].co))
            verts.append(cache[key])
        try:
            face = bm.faces.new(verts)
        except ValueError:  # duplicate face
            continue
        for loop, li in zip(face.loops, tri.loops):
            loop[uv_layer].uv = uvs[li].uv


def tri_info(o):
    o.data.calc_loop_triangles()
    mw = o.matrix_world
    out = []
    for t in o.data.loop_triangles:
        p = [mw @ o.data.vertices[i].co for i in t.vertices]
        out.append(((p[0] + p[1] + p[2]) / 3, (p[1] - p[0]).cross(p[2] - p[0]).normalized()))
    return out


def outer_faces(shell_ids, skin_id):
    """The shell triangles that sit directly under the visible layer (= outside face)."""
    shell = []  # (object, triangle index, centre, normal)
    for n in shell_ids:
        shell += [(obj(n), i, c, no) for i, (c, no) in enumerate(tri_info(obj(n)))]
    kd = KDTree(len(shell))
    for i, s in enumerate(shell):
        kd.insert(s[2], i)
    kd.balance()
    chosen, retry, missed = {}, [], 0
    for c, no in tri_info(obj(skin_id)):
        target = c - no * 0.00043  # measured gap between the two layers
        for _, i, dist in kd.find_n(target, 8):
            if i not in chosen and shell[i][3].dot(no) > 0.7 and dist < 0.002:
                chosen[i] = shell[i]
                break
        else:
            retry.append((target, no))
    # second, looser pass for tightly folded edges
    for target, no in retry:
        for _, i, dist in kd.find_n(target, 40):
            if i not in chosen and shell[i][3].dot(no) > 0.1 and dist < 0.006:
                chosen[i] = shell[i]
                break
        else:
            missed += 1
    return list(chosen.values()), missed, len(obj(skin_id).data.loop_triangles)


def build_sheet(shell_ids, skin_id, log):
    faces, missed, total = outer_faces(shell_ids, skin_id)
    log.append((skin_id, total, len(faces), missed))
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    cache = {}
    for source, tri, _c, _n in faces:
        add_triangles(bm, uv, source, [tri], cache)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return bm


def join_bm(parts):
    """Merge several bmeshes (each with a UVMap) into one."""
    out = bmesh.new()
    uv = out.loops.layers.uv.new("UVMap")
    for bm in parts:
        src_uv = bm.loops.layers.uv.active
        verts = {v: out.verts.new(v.co) for v in bm.verts}
        for f in bm.faces:
            try:
                nf = out.faces.new([verts[v] for v in f.verts])
            except ValueError:
                continue
            for a, b in zip(nf.loops, f.loops):
                a[uv].uv = b[src_uv].uv
        bm.free()
    out.normal_update()
    return out


def centre_x(bm):
    return sum(v.co.x for v in bm.verts) / len(bm.verts)


def mean(points):
    return sum(points, Vector()) / len(points)


# ── shortened sleeves with a sewn hem band ───────────────────────────────────
def arm_axis(sleeve_pts, cuff_pts):
    top = max(p.z for p in sleeve_pts)
    shoulder = mean([p for p in sleeve_pts if p.z > top - 0.02])
    direction = (mean(cuff_pts) - shoulder).normalized()
    length = max((p - shoulder).dot(direction) for p in cuff_pts)
    return shoulder, direction, length


def cut_plane(sleeve_pts, axis, fraction):
    shoulder, direction, length = axis

    def ring(f):
        return mean([p for p in sleeve_pts
                     if abs((p - shoulder).dot(direction) / length - f) < 0.04])

    normal = (ring(fraction + 0.08) - ring(fraction - 0.08)).normalized()
    return ring(fraction), normal


def short_sleeve(source_bms, cuff_pts, kind):
    bm = join_bm([b.copy() for b in source_bms])
    pts = [v.co.copy() for v in bm.verts]
    co, no = cut_plane(pts, arm_axis(pts, cuff_pts), SLEEVE_CUT[kind])
    width = BAND_WIDTH[kind]

    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                           plane_co=co, plane_no=no, clear_outer=True)
    top = co - no * width
    near = [f for f in bm.faces if (f.calc_center_median() - co).dot(no) > -width * 2.5]
    geom = set(near)
    for f in near:
        geom.update(f.edges)
        geom.update(f.verts)
    bmesh.ops.bisect_plane(bm, geom=list(geom), plane_co=top, plane_no=no)
    bm.normal_update()

    # band = a copy of the last strip of sleeve, welded across the sleeve seams
    band = bm.copy()
    drop = [f for f in band.faces if (f.calc_center_median() - top).dot(no) < 0]
    bmesh.ops.delete(band, geom=drop, context="FACES")
    bmesh.ops.remove_doubles(band, verts=band.verts, dist=0.0022)
    bmesh.ops.dissolve_degenerate(band, edges=band.edges, dist=1e-5)
    band.normal_update()

    base = {v: v.co.copy() for v in band.verts}
    for v in band.verts:
        raised = base[v] + v.normal * BAND_RAISE
        if abs((base[v] - co).dot(no)) < 0.0015:
            raised += no * BAND_OVERHANG
        v.co = raised

    # close the two edges of the band down onto the sleeve
    uv = band.loops.layers.uv.active
    rim_edges = []
    for e in band.edges:
        if not e.is_boundary:
            continue
        d = [(base[v] - co).dot(no) for v in e.verts]
        if all(abs(x) < 0.002 for x in d) or all(abs(x + width) < 0.002 for x in d):
            rim_edges.append(e.link_loops[0])
    rim_base = {}
    for loop in rim_edges:
        a, b = loop.vert, loop.link_loop_next.vert
        for v in (a, b):
            if v not in rim_base:
                rim_base[v] = band.verts.new(base[v])
                base[rim_base[v]] = base[v]
        try:
            band.faces.new((b, a, rim_base[a], rim_base[b]))
        except ValueError:
            pass

    # band is its own straight-grain strip, still in millimetres
    e1 = no.orthogonal().normalized()
    e2 = no.cross(e1)
    girth = sum((base[l.vert] - base[l.link_loop_next.vert]).length
                for l in rim_edges
                if abs((base[l.vert] - co).dot(no)) < 0.002) * 1000

    def flat(v, mirror):
        d = base[v] - co
        u = math.atan2(d.dot(e2), d.dot(e1)) / (2 * math.pi) * girth * mirror
        return Vector((u, -d.dot(no) * 1000))

    def signed_area(f, mirror):
        p = [flat(l.vert, mirror) for l in f.loops]
        if max(q.x for q in p) - min(q.x for q in p) > girth / 2:
            return 0.0
        return sum(p[i - 1].x * p[i].y - p[i].x * p[i - 1].y for i in range(len(p)))

    mirror = 1 if sum(signed_area(f, 1) for f in band.faces) >= 0 else -1
    for f in band.faces:
        coords = [flat(l.vert, mirror) for l in f.loops]
        if max(q.x for q in coords) - min(q.x for q in coords) > girth / 2:
            for q in coords:
                if q.x < 0:
                    q.x += girth
        for loop, q in zip(f.loops, coords):
            loop[uv].uv = q

    return join_bm([bm, band]), girth


# ── mandarin collar ──────────────────────────────────────────────────────────
def finished_stand(bm):
    """Smooth the ragged edge of the collar stand and give it thickness."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
    edge = [v for v in bm.verts if v.is_boundary]
    for _ in range(6):
        target = {}
        for v in edge:
            near = [e.other_vert(v).co for e in v.link_edges if e.is_boundary]
            if len(near) == 2 and (near[0] - v.co).angle(near[1] - v.co, 0) > 1.9:  # keep corners
                target[v] = v.co * 0.5 + (near[0] + near[1]) * 0.25
        for v, co in target.items():
            v.co = co

    # the flap used to hide the join with the yoke: tuck the lower edge into the body
    tuck = {}
    for v in edge:
        inside = [e.other_vert(v).co for e in v.link_edges if not e.other_vert(v).is_boundary]
        if inside:
            away = (v.co - mean(inside)).normalized()
            if away.z < -0.3:
                tuck[v] = v.co + away * 0.006
    for v, co in tuck.items():
        v.co = co
    bm.normal_update()

    uv = bm.loops.layers.uv.active
    outer = bm.faces[:]
    rim = [(l.vert, l.link_loop_next.vert, l[uv].uv.copy(), l.link_loop_next[uv].uv.copy())
           for f in outer for l in f.loops if l.edge.is_boundary]
    inner = {v: bm.verts.new(v.co - v.normal * STAND_THICKNESS) for v in bm.verts[:]}
    for f in outer:
        lining = bm.faces.new([inner[l.vert] for l in reversed(f.loops)])
        for a, b in zip(lining.loops, reversed(f.loops[:])):
            a[uv].uv = b[uv].uv
    for a, b, uva, uvb in rim:
        side = bm.faces.new((b, a, inner[a], inner[b]))
        for loop, value in zip(side.loops, (uvb, uva, uva, uvb)):
            loop[uv].uv = value
    bm.normal_update()
    return bm


# ── buttons ──────────────────────────────────────────────────────────────────
def low_button(n):
    source = obj(n)
    temp = O.new("tmp_button", source.data.copy())
    bpy.context.scene.collection.objects.link(temp)
    mod = temp.modifiers.new("dec", "DECIMATE")
    mod.ratio = BUTTON_TRIS / len(source.data.polygons)
    evaluated = temp.evaluated_get(bpy.context.evaluated_depsgraph_get())
    bm = bmesh.new()
    bm.from_mesh(evaluated.to_mesh())
    evaluated.to_mesh_clear()
    mw = source.matrix_world
    for v in bm.verts:
        v.co = to_garment(mw @ v.co)
    if mw.determinant() < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    old = temp.data
    O.remove(temp, do_unlink=True)
    bpy.data.meshes.remove(old)
    bm.normal_update()
    return bm


# ── chest pockets ────────────────────────────────────────────────────────────
# EXAMPLE shapes for the 3D preview only. These are NOT a factory specification
# and are never read by the app as measurements. Millimetres of the pattern.
POCKET = {"from_centre": 105, "below_shoulder": 195, "width": 112, "depth": 125, "point": 13}
FLAP = {"width": 116, "depth": 38, "point": 14, "above_pocket": 9}
HEM_DEPTH = 18  # folded band at the mouth of a plain pocket
POCKET_LIFT, HEM_LIFT, FLAP_LIFT = 0.0018, 0.0026, 0.0040  # metres above the shirt
STITCH_LIFT = 0.00035
BEVEL = 1.3  # mm over which an edge rounds down
STITCH_INSET, STITCH_LENGTH, STITCH_GAP, STITCH_WIDTH = 2.5, 2.4, 0.9, 0.5  # mm
FLAP_BUTTON_SCALE = 0.8
SHADOW = 1.8  # overall strength of the contact shadows


class Cloth:
    """Looks up the 3D point and outward direction at a pattern position."""

    def __init__(self, bm):
        bm.normal_update()
        uv = bm.loops.layers.uv.active
        copy = bm.copy()
        bmesh.ops.triangulate(copy, faces=copy.faces)
        copy.normal_update()
        layer = copy.loops.layers.uv.active
        self.tris = [([l[layer].uv.copy() for l in f.loops],
                      [l.vert.co.copy() for l in f.loops],
                      [l.vert.normal.copy() for l in f.loops]) for f in copy.faces]
        copy.free()
        uvs = [l[uv].uv for f in bm.faces for l in f.loops]
        self.top = max(p.y for p in uvs)  # high point of the shoulder

    def at(self, u, v):
        best = None
        for (a, b, c), cos, normals in self.tris:
            det = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
            if abs(det) < 1e-9:
                continue
            w0 = ((b.y - c.y) * (u - c.x) + (c.x - b.x) * (v - c.y)) / det
            w1 = ((c.y - a.y) * (u - c.x) + (a.x - c.x) * (v - c.y)) / det
            w = (w0, w1, 1 - w0 - w1)
            outside = -min(0.0, *w)
            if best is None or outside < best[0]:
                best = (outside, w, cos, normals)
            if outside == 0:
                break
        _, w, cos, normals = best
        point = sum((cos[i] * w[i] for i in range(3)), Vector())
        normal = sum((normals[i] * w[i] for i in range(3)), Vector()).normalized()
        return point, normal


def button_line(cloth_bm, buttons):
    """Pattern u of the front button line, from the buttons' 3D positions."""
    uv = cloth_bm.loops.layers.uv.active
    corners = [(l.vert.co, l[uv].uv.x) for f in cloth_bm.faces for l in f.loops]
    us = sorted(min(corners, key=lambda c: (c[0] - centre).length)[1]
                for centre in (mean([v.co for v in b.verts]) for b in buttons))
    return us[len(us) // 2]


def outline(width, depth, point):
    """Corners of a pocket or flap, anticlockwise from the top left (mm, y up)."""
    w = width / 2
    corners = [(-w, 0), (-w, -depth)]
    if point:
        corners.append((0, -(depth + point)))
    return corners + [(w, -depth), (w, 0)]


def offset(corners, distances):
    """Move every edge of an outline inwards (+) or outwards (-) by its own distance."""
    count = len(corners)
    lines = []
    for i in range(count):
        a, b = Vector(corners[i]), Vector(corners[(i + 1) % count])
        along = (b - a).normalized()
        lines.append((a + Vector((-along.y, along.x)) * distances[i], along))
    out = []
    for i in range(count):
        (p, r), (q, s) = lines[i - 1], lines[i]
        cross = r.x * s.y - r.y * s.x
        k = ((q - p).x * s.y - (q - p).y * s.x) / cross if abs(cross) > 1e-6 else (q - p).dot(r)
        out.append(p + r * k)
    return out


def steps(low, high, count):
    """Even positions, with an extra one just inside each end to round the edge."""
    inner = [low + BEVEL + (high - low - 2 * BEVEL) * i / count for i in range(count + 1)]
    return [low] + inner + [high]


def patch_piece(cloth, centre_u, top_v, width, depth, point, lift, floor=0.0001, rows=18):
    """A layer of the same cloth, lying on the shirt, with the same pattern position."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    grid, uvs = [], {}
    half = width / 2
    xs = steps(-half, half, 18)
    if point and not any(abs(x) < 0.01 for x in xs):
        xs = sorted(xs + [0.0])
    for i, x in enumerate(xs):
        bottom = -(depth + (point * (1 - abs(x) / half) if point else 0))
        column = []
        ys = steps(bottom, 0, rows)[::-1]
        for j, y in enumerate(ys):
            edge = i in (0, len(xs) - 1) or j in (0, len(ys) - 1)
            u, v = centre_u + x, top_v + y
            co, normal = cloth.at(u, v)
            vert = bm.verts.new(co + normal * (floor + (lift - floor) * (0.55 if edge else 1)))
            uvs[vert] = (u, v)
            column.append(vert)
        grid.append(column)

    def face(verts):
        f = bm.faces.new(verts)
        for loop in f.loops:
            loop[uv].uv = uvs[loop.vert]

    for i in range(len(grid) - 1):
        for j in range(len(grid[0]) - 1):
            face((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))

    # close the edge down so it has thickness
    ring = ([c[0] for c in grid] + grid[-1][1:] + [c[-1] for c in grid[::-1]][1:]
            + grid[0][::-1][1:-1])
    below = {}
    for vert in ring:
        u, v = uvs[vert]
        co, normal = cloth.at(u, v)
        low = bm.verts.new(co + normal * floor)
        uvs[low] = (u, v)
        below[vert] = low
    for a, b in zip(ring, ring[1:] + ring[:1]):
        face((b, a, below[a], below[b]))
    bm.normal_update()
    return bm


def quad(bm, uv, cloth, centre_u, top_v, corners, lift):
    verts = []
    for x, y in corners:
        co, normal = cloth.at(centre_u + x, top_v + y)
        verts.append(bm.verts.new(co + normal * lift))
    f = bm.faces.new(verts)
    for loop, (x, y) in zip(f.loops, corners):
        loop[uv].uv = (centre_u + x, top_v + y)
    return f


def stitch_line(cloth, centre_u, top_v, path, lift):
    """Small separate stitches along a path."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for a, b in zip(path, path[1:]):
        a, b = Vector(a), Vector(b)
        length = (b - a).length
        along = (b - a).normalized()
        side = Vector((-along.y, along.x)) * STITCH_WIDTH / 2
        count = max(1, round(length / (STITCH_LENGTH + STITCH_GAP)))
        for i in range(count):
            start = a + along * (length * i / count + STITCH_GAP / 2)
            end = a + along * (length * (i + 1) / count - STITCH_GAP / 2)
            quad(bm, uv, cloth, centre_u, top_v,
                 [start + side, start - side, end - side, end + side], lift + STITCH_LIFT)
    bm.normal_update()
    return bm


def contact_shadow(cloth, centre_u, top_v, corners, reach, strength, lift):
    """A soft dark fringe around an edge.

    Its strength is stored twice: as vertex colour for the Blender renders, and
    in the UV's u for the app (the exporter drops the vertex colour).
    """
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    shade = bm.loops.layers.float_color.new("shade")
    # start just under the edge, fade out beyond it
    rings = [(offset(corners, [0.6] * len(corners)), 1.0),
             (offset(corners, [-r * 0.5 for r in reach]), 0.45),
             (offset(corners, [-r * 1.2 for r in reach]), 0.0)]
    count = len(corners)
    for edge in range(count):
        nxt = (edge + 1) % count
        pieces = max(1, int((Vector(corners[nxt]) - Vector(corners[edge])).length / 6))
        for i in range(pieces):
            for (inner, a), (outer, b) in zip(rings, rings[1:]):
                p = [r[edge].lerp(r[nxt], k / pieces) for r, k in
                     ((inner, i), (outer, i), (outer, i + 1), (inner, i + 1))]
                f = quad(bm, uv, cloth, centre_u, top_v, p, lift)
                for loop, value in zip(f.loops, (a, b, b, a)):
                    alpha = min(0.85, value * strength[edge] * SHADOW)
                    loop[shade] = (0, 0, 0, alpha)
                    loop[uv].uv = (alpha, 0)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.normal_update()
    return bm


def edge_light(cloth, centre_u, top_v, corners, strength, lift, floor=0.0001):
    """A fine rim along the rounded edge. The app fades it in on dark fabrics."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    shade = bm.loops.layers.float_color.new("shade")
    outer = offset(corners, [0.0] * len(corners))
    inner = offset(corners, [BEVEL] * len(corners))
    low = floor + (lift - floor) * 0.55 + 0.00015
    high = lift + 0.00015
    count = len(corners)
    for edge in range(count):
        if not strength[edge]:
            continue
        nxt = (edge + 1) % count
        pieces = max(1, int((Vector(corners[nxt]) - Vector(corners[edge])).length / 6))
        for i in range(pieces):
            points = [outer[edge].lerp(outer[nxt], i / pieces), inner[edge].lerp(inner[nxt], i / pieces),
                      inner[edge].lerp(inner[nxt], (i + 1) / pieces),
                      outer[edge].lerp(outer[nxt], (i + 1) / pieces)]
            verts = []
            for (x, y), height in zip(points, (low, high, high, low)):
                co, normal = cloth.at(centre_u + x, top_v + y)
                verts.append(bm.verts.new(co + normal * height))
            f = bm.faces.new(verts)
            for loop, (x, y), alpha in zip(f.loops, points, (1.0, 0.25, 0.25, 1.0)):
                loop[uv].uv = (alpha * strength[edge], 0)
                loop[shade] = (1, 1, 1, alpha * strength[edge])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.normal_update()
    return bm


def flat_button_uvs(button, cloth_points):
    """Maps a button's face onto the square 0..1, for the wood grain."""
    centre, _, x, y, _, radius = button_frame(button, cloth_points)
    uv = button.loops.layers.uv.active or button.loops.layers.uv.new("UVMap")
    for f in button.faces:
        for loop in f.loops:
            d = loop.vert.co - centre
            loop[uv].uv = (0.5 + d.dot(x) / (2 * radius), 0.5 + d.dot(y) / (2 * radius))


def shadow_material():
    m = bpy.data.materials.get("shadow") or bpy.data.materials.new("shadow")
    m.use_nodes = True
    m.blend_method = "BLEND"
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    attribute = nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "shade"
    clear = nodes.new("ShaderNodeBsdfTransparent")
    black = nodes.new("ShaderNodeEmission")
    black.inputs["Color"].default_value = (0, 0, 0, 1)
    mix = nodes.new("ShaderNodeMixShader")
    out = nodes.new("ShaderNodeOutputMaterial")
    links.new(attribute.outputs["Alpha"], mix.inputs["Fac"])
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(black.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs["Surface"])
    return m


# ── button stitching ─────────────────────────────────────────────────────────
def button_frame(button, cloth_points):
    """Centre, outward direction, in-plane axes, thickness and radius of a button."""
    pts = np.array([v.co for v in button.verts])
    centre = pts.mean(axis=0)
    _, _, axes = np.linalg.svd(pts - centre)
    x, y, n = (Vector(a) for a in axes)
    centre = Vector(centre)
    nearest = min(cloth_points, key=lambda p: (p - centre).length)
    if n.dot(centre - nearest) < 0:
        n = -n
    heights = [(v.co - centre).dot(n) for v in button.verts]
    radius = max(((v.co - centre) - n * (v.co - centre).dot(n)).length for v in button.verts)
    return centre, n, x.normalized(), n.cross(x).normalized(), max(heights), radius


def cross_stitch(button, cloth_points):
    """Two short threads crossing on the face of a button."""
    centre, n, x, y, height, radius = button_frame(button, cloth_points)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    length, width = radius * 0.42, radius * 0.09
    for turn, lift in ((1, 0.00018), (-1, 0.00030)):
        along = (x + y * turn).normalized()
        across = n.cross(along).normalized()
        top = [centre + n * (height + lift) + along * a + across * b
               for a, b in ((length, width), (-length, width), (-length, -width), (length, -width))]
        upper = [bm.verts.new(p) for p in top]
        lower = [bm.verts.new(p - n * 0.0006) for p in top]
        faces = [upper] + [[upper[i], lower[i], lower[(i + 1) % 4], upper[(i + 1) % 4]] for i in range(4)]
        for verts in faces:
            f = bm.faces.new(verts)
            for loop in f.loops:
                loop[uv].uv = (0, 0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def moved_button(template, cloth_points, point, normal):
    """A copy of a front button, laid flat at a new place."""
    centre, n, *_ = button_frame(template, cloth_points)
    bm = template.copy()
    turn = n.rotation_difference(normal)
    low = min((v.co - centre).dot(n) for v in bm.verts)
    for v in bm.verts:
        v.co = point + turn @ (v.co - centre) - normal * low
        v.co = point + (v.co - point) * FLAP_BUTTON_SCALE
    bm.normal_update()
    return bm


def build_pockets(col, sheets, front_l, front_r, front_buttons, fabric, button, topstitch):
    cloth_points = [v.co.copy() for key in (front_l, front_r) for v in sheets[key].verts]
    shadow = shadow_material()
    light = material("edge", (1, 1, 1), 0.8)
    flap_buttons = {}
    for side, key, sign in (("left", front_l, 1), ("right", front_r, -1)):
        cloth = Cloth(sheets[key])
        u = button_line(sheets[key], front_buttons) + sign * POCKET["from_centre"]
        top = cloth.top - POCKET["below_shoulder"]

        def add(name, bm, mat):
            make_object(col, name + "_" + side, bm, mat)

        # pocket: stitched down both sides and the bottom
        shape = (POCKET["width"], POCKET["depth"], POCKET["point"])
        edge = outline(*shape)
        sides = [STITCH_INSET] * (len(edge) - 1) + [0]
        add("pocket", patch_piece(cloth, u, top, *shape, POCKET_LIFT), fabric)
        add("stitching_pocket", stitch_line(cloth, u, top, offset(edge, sides), POCKET_LIFT), topstitch)
        add("shadow_pocket", contact_shadow(
            cloth, u, top, edge, [2.6, 3.8, 3.8, 2.6, 1.2], [0.34, 0.45, 0.45, 0.30, 0.15], 0.00018), shadow)

        add("edge_pocket", edge_light(cloth, u, top, edge, [1, 1, 1, 1, 0], POCKET_LIFT), light)

        # plain style: a folded hem band across the mouth, with its own stitching
        hem = (POCKET["width"], HEM_DEPTH, 0)
        add("hem", patch_piece(cloth, u, top, *hem, HEM_LIFT, floor=POCKET_LIFT, rows=3), fabric)
        low = -HEM_DEPTH + STITCH_INSET
        reach = POCKET["width"] / 2 - STITCH_INSET
        # the side seams carry on up through the hem
        lines = [stitch_line(cloth, u, top, path, HEM_LIFT) for path in
                 ([(-reach, low), (reach, low)], [(-reach, 0), (-reach, -HEM_DEPTH)],
                  [(reach, 0), (reach, -HEM_DEPTH)])]
        add("stitching_hem", join_bm(lines), topstitch)
        add("shadow_hem", contact_shadow(
            cloth, u, top, outline(*hem), [0.4, 2.8, 0.4, 0.4], [0.0, 0.42, 0.0, 0.0],
            POCKET_LIFT + 0.00012), shadow)
        add("edge_hem", edge_light(cloth, u, top, outline(*hem), [1, 1, 1, 0], HEM_LIFT, POCKET_LIFT), light)

        # flap: stitched all round, with a shadow falling on the pocket
        flap_top = top + FLAP["above_pocket"]
        flap = (FLAP["width"], FLAP["depth"], FLAP["point"])
        edge = outline(*flap)
        inner = offset(edge, [STITCH_INSET] * len(edge))
        add("flap", patch_piece(cloth, u, flap_top, *flap, FLAP_LIFT), fabric)
        add("stitching_flap", stitch_line(cloth, u, flap_top, inner + inner[:1], FLAP_LIFT), topstitch)
        add("shadow_flap", contact_shadow(
            cloth, u, flap_top, edge, [2.4, 5.0, 5.0, 2.4, 1.4], [0.30, 0.55, 0.55, 0.28, 0.18],
            POCKET_LIFT + 0.00025), shadow)
        add("edge_flap", edge_light(cloth, u, flap_top, edge, [1, 1, 1, 1, 0.4], FLAP_LIFT), light)

        point, normal = cloth.at(u, flap_top - FLAP["depth"] + 2)
        placed = moved_button(front_buttons[1], cloth_points, point + normal * FLAP_LIFT, normal)
        flap_buttons[side] = placed
        add("buttons_flap", join_bm([placed.copy()]), button)
    return flap_buttons


# ── build ────────────────────────────────────────────────────────────────────
def build():
    for o in O:
        if o.type == "MESH" and o.name.startswith("Object_"):
            o.hide_set(True)
            o.hide_render = True

    col = fresh_collection()
    fabric = material("fabric", (0.72, 0.68, 0.62), 0.8)
    button = material("button", (0.03, 0.033, 0.043), 0.85)  # matte
    log = []

    sheets = {k: build_sheet(v[0], v[1], log) for k, v in PIECES.items()}

    # wearer's left is +X when the shirt faces -Y
    def sides(prefix):
        a, b = prefix + "_a", prefix + "_b"
        return (a, b) if centre_x(sheets[a]) > centre_x(sheets[b]) else (b, a)

    front_l, front_r = sides("front")
    cuff_l, cuff_r = sides("cuff")
    girths = {}

    for side, cuff_key in (("left", cuff_l), ("right", cuff_r)):
        s = cuff_key[-1]
        cuff_pts = [v.co.copy() for v in sheets[cuff_key].verts]
        arm = [sheets["sleeve_" + s], sheets["panel_" + s]]
        for kind in SLEEVE_CUT:
            bm, girths[(kind, side)] = short_sleeve(arm, cuff_pts, kind)
            make_object(col, "sleeve_%s_%s" % (kind, side), bm, fabric)
        full = join_bm([b.copy() for b in arm] + [sheets["placket_" + s].copy()])
        make_object(col, "sleeve_full_" + side, full, fabric)
        make_object(col, "cuff_" + side, sheets[cuff_key].copy(), fabric)

    make_object(col, "body_front_left", sheets[front_l].copy(), fabric)
    make_object(col, "body_front_right", sheets[front_r].copy(), fabric)
    make_object(col, "body_back", sheets["back"].copy(), fabric)
    make_object(col, "body_yoke", sheets["yoke"].copy(), fabric)
    make_object(col, "collar_regular", sheets["collar"].copy(), fabric)

    make_object(col, "collar_mandarin", finished_stand(sheets["stand"].copy()), fabric)

    cuff_buttons = [82, 85, 88, 91, 94, 97]
    low = {n: low_button(n) for n in cuff_buttons}
    groups = {
        "buttons_front": [low_button(n) for n in (64, 67, 70, 73, 76, 79)],
        "buttons_collar_stand": [low_button(100)],
        "buttons_collar_points": [low_button(103), low_button(106)],
        "buttons_cuff_left": [low[n] for n in cuff_buttons if centre_x(low[n]) > 0],
        "buttons_cuff_right": [low[n] for n in cuff_buttons if centre_x(low[n]) <= 0],
    }
    thread = material("thread", (0.22, 0.21, 0.2), 0.8)
    topstitch = material("topstitch", (0.16, 0.15, 0.14), 0.7)
    for parts in groups.values():
        for p in parts:
            if not p.loops.layers.uv.active:
                p.loops.layers.uv.new("UVMap")

    cloth = [v.co.copy() for sheet in sheets.values() for v in sheet.verts]
    for parts in groups.values():
        for p in parts:
            flat_button_uvs(p, cloth)

    flap_buttons = build_pockets(col, sheets, front_l, front_r, groups["buttons_front"],
                                 fabric, button, topstitch)
    for side, placed in flap_buttons.items():
        groups_for_thread = [placed]
        cloth = [v.co.copy() for v in O["flap_" + side].data.vertices]
        make_object(col, "thread_flap_" + side,
                    join_bm([cross_stitch(b, cloth) for b in groups_for_thread]), thread)
        placed.free()

    cloth = [v.co.copy() for key, sheet in sheets.items() for v in sheet.verts]
    for name, parts in groups.items():
        make_object(col, name.replace("buttons_", "thread_"),
                    join_bm([cross_stitch(p, cloth) for p in parts]), thread)
        make_object(col, name, join_bm(parts), button)

    for b in sheets.values():
        b.free()

    for o in col.objects:
        if o.name.startswith("buttons_"):  # round face, crisp rim
            o.data.use_auto_smooth = True
            o.data.auto_smooth_angle = math.radians(40)

    for o in col.objects:
        o.data.calc_loop_triangles()
    return {
        "tris": {o.name: len(o.data.loop_triangles) for o in col.objects},
        "outer_face_match (layer, expected, found, missed)": log,
        "band_girth_mm": {"%s_%s" % k: round(v) for k, v in girths.items()},
    }


def export():
    """Writes the boys_shirt collection to the file the app loads."""
    target = os.path.join(os.path.dirname(bpy.data.filepath), "..", "public", "models", "boys-shirt.glb")
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in bpy.data.collections[COLLECTION].objects:
        o.hide_set(False)
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.normpath(target), export_format="GLB",
                              use_selection=True, export_yup=True, export_colors=True)


result = build()
for key, value in result.items():
    print(key, value)
if "--export" in sys.argv:
    export()

"""
Builds the app's boys' shirt from the imported Sketchfab model.

Run inside Blender with model-source/shirt-working.blend open. Safe to re-run:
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
import bpy
import bmesh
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
BUTTON_TRIS = 100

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


# ── build ────────────────────────────────────────────────────────────────────
def build():
    for o in O:
        if o.type == "MESH" and o.name.startswith("Object_"):
            o.hide_set(True)
            o.hide_render = True

    col = fresh_collection()
    fabric = material("fabric", (0.72, 0.68, 0.62), 0.8)
    button = material("button", (0.03, 0.033, 0.043), 0.5)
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
    for name, parts in groups.items():
        for p in parts:
            if not p.loops.layers.uv.active:
                p.loops.layers.uv.new("UVMap")
        make_object(col, name, join_bm(parts), button)

    for b in sheets.values():
        b.free()

    for o in col.objects:
        o.data.calc_loop_triangles()
    return {
        "tris": {o.name: len(o.data.loop_triangles) for o in col.objects},
        "outer_face_match (layer, expected, found, missed)": log,
        "band_girth_mm": {"%s_%s" % k: round(v) for k, v in girths.items()},
    }


result = build()
for key, value in result.items():
    print(key, value)

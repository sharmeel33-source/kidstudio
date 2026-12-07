"""
Renders front / back / side previews of every sleeve and collar option into
model-source/previews/. Run inside Blender after build_shirt.py.
The check pattern is the source model's own image, tiled every 9 cm using the
millimetre UVs, so it also verifies the fabric scale.
"""
import os
import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.dirname(bpy.data.filepath)
OUT = os.path.join(ROOT, "previews")
os.makedirs(OUT, exist_ok=True)
TILE_MM = 90
SIZE = 640

col = bpy.data.collections["boys_shirt"]
scene = bpy.context.scene

SLEEVES = {
    "full": ["sleeve_full_left", "sleeve_full_right", "cuff_left", "cuff_right",
             "buttons_cuff_left", "buttons_cuff_right"],
    "threequarter": ["sleeve_threequarter_left", "sleeve_threequarter_right"],
    "half": ["sleeve_half_left", "sleeve_half_right"],
}
COLLARS = {
    "regular": ["collar_mandarin", "collar_regular", "buttons_collar_stand", "buttons_collar_points"],
    "mandarin": ["collar_mandarin", "buttons_collar_stand"],
}
BASE = ["body_front_left", "body_front_right", "body_back", "body_yoke", "buttons_front"]


def show(sleeve, collar):
    wanted = set(BASE + SLEEVES[sleeve] + COLLARS[collar])
    for o in col.objects:
        o.hide_set(o.name not in wanted)
        o.hide_render = o.name not in wanted


def check_pattern(on):
    mat = bpy.data.materials["fabric"]
    nt = mat.node_tree
    for n in [n for n in nt.nodes if n.name.startswith("preview_")]:
        nt.nodes.remove(n)
    if not on:
        return
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.name = "preview_uv"
    scale = nt.nodes.new("ShaderNodeVectorMath")
    scale.name = "preview_scale"
    scale.operation = "SCALE"
    scale.inputs["Scale"].default_value = 1 / TILE_MM
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.name = "preview_tex"
    tex.image = bpy.data.images["Image_0"]
    nt.links.new(uv.outputs["UV"], scale.inputs[0])
    nt.links.new(scale.outputs[0], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])


def render_set(rows, name, views, ortho, centre):
    temp = []
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = ortho
    scene.collection.objects.link(cam)
    temp.append(cam)
    for i, (rot, energy) in enumerate((((0.9, 0, -0.5), 2.2), ((1.2, 0, 2.4), 1.8), ((1.3, 0, 1.2), 0.8))):
        sun = bpy.data.objects.new("pv_sun%d" % i, bpy.data.lights.new("pv_sun%d" % i, "SUN"))
        sun.data.energy = energy
        sun.rotation_euler = rot
        sun.data.use_shadow = False
        scene.collection.objects.link(sun)
        temp.append(sun)
    world = bpy.data.worlds.new("pv_world")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.8, 0.77, 0.72, 1)
    bg.inputs["Strength"].default_value = 0.7
    old_world, old_cam = scene.world, scene.camera
    scene.world, scene.camera = world, cam
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.image_settings.file_format = "PNG"

    grid = []
    for label, (sleeve, collar) in rows:
        show(sleeve, collar)
        row = []
        for direction in views:
            d = Vector(direction).normalized()
            cam.location = centre + d * 3
            cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
            path = os.path.join(OUT, "_tile.png")
            scene.render.filepath = path
            bpy.ops.render.render(write_still=True)
            img = bpy.data.images.load(path)
            px = np.empty(SIZE * SIZE * 4, np.float32)
            img.pixels.foreach_get(px)
            row.append(px.reshape(SIZE, SIZE, 4).copy())
            bpy.data.images.remove(img)
            os.remove(path)
        grid.append(np.concatenate(row, axis=1))
    for g in grid:
        g[:3, :, :3] = 0.2
    sheet = np.concatenate(grid[::-1], axis=0)  # image rows are stored bottom-up
    out = bpy.data.images.new("sheet", sheet.shape[1], sheet.shape[0], alpha=True)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw = os.path.join(OUT, name)
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)

    scene.world, scene.camera = old_world, old_cam
    bpy.data.worlds.remove(world)
    for o in temp:
        data = o.data
        bpy.data.objects.remove(o)
        (bpy.data.cameras if isinstance(data, bpy.types.Camera) else bpy.data.lights).remove(data)
    return os.path.join(OUT, name)


FRONT, BACK, SIDE = (0, -1, 0), (0, 1, 0), (1, 0, 0)
check_pattern(True)
print(render_set([(s, (s, "regular")) for s in ("full", "threequarter", "half")],
                 "sleeves.png", (FRONT, BACK, SIDE), 0.9, Vector((0, 0, 0))))
print(render_set([(c, ("half", c)) for c in ("regular", "mandarin")],
                 "collars.png", ((0, -1, 0.25), (0, 1, 0.25), (1, 0, 0.1)), 0.34, Vector((0, 0, 0.29))))
check_pattern(False)
show("full", "regular")

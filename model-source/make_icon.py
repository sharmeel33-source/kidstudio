"""
Renders the KIDSTUDIO app icon options (and the final icon) with Blender.

Run from model-source/ (no dev server, no Blender window needed):
  blender --background shirt-working.blend --python make_icon.py -- <option> <out.png> [samples] [size]
  option: a (3D shirt) | b (3D K monogram) | c (shirt + swatch + needle and thread)

It opens shirt-working.blend only to borrow the shirt; it never saves over it. The scene it builds is
saved next to the PNG as app-icon-<option>.blend so it can be tweaked in Blender.
FINAL ICON (chosen 16 Dec 2026): option a. app-icon.png = `-- a app-icon.png 128 1024` (camera 1.95), and
app-icon-maskable.png = `-- a app-icon-maskable.png 96 1024 2.4` (camera further back for Android's safe zone). app-icon.blend is
the saved scene. Options b and c were not chosen. make_icons.mjs makes every size; k_path.py makes the K outline.
The picture is a FULL-BLEED square (no rounded corners, no transparency); the rounded-square preview
and every icon size are made from it by make_icons.mjs.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
OPTION = args[0]
OUT = os.path.abspath(args[1])
SAMPLES = int(args[2]) if len(args) > 2 else 96
SIZE = int(args[3]) if len(args) > 3 else 1024
# how far the camera stands from the shirt (option a): smaller = bigger shirt in the picture
DISTANCE = float(args[4]) if len(args) > 4 else 1.95

HERE = os.path.dirname(bpy.data.filepath) or os.getcwd()

# brand colours (CLAUDE.md section 3)
TERRACOTTA = "#C8743C"
CREAM = "#F3E7D9"
OFFWHITE = "#FAF7F2"
NAVY = "#2A3F6B"


def lin(hex_colour, alpha=1.0):
    """sRGB hex to the linear colour Blender expects."""
    h = hex_colour.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return (c[0], c[1], c[2], alpha)


def principled(name, colour, roughness=0.6, metallic=0.0, sheen=0.0, specular=0.5, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = lin(colour)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Sheen Weight"].default_value = sheen
    bsdf.inputs["Specular IOR Level"].default_value = specular
    bsdf.inputs["Coat Weight"].default_value = coat
    return mat, bsdf


def cloth(name, colour):
    """Soft woven cloth: slightly rough with a sheen and a very fine weave bump."""
    mat, bsdf = principled(name, colour, roughness=0.8, sheen=0.3, specular=0.2)
    nt = mat.node_tree
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 900
    noise.inputs["Detail"].default_value = 1
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.0005
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def backdrop(top_left, bottom_right, y=0.34, lit=0.4, emission=0.72):
    """A big plane behind everything, with a diagonal colour gradient. It is mostly self-lit (so
    the colours stay true) and a little lit by the lamps (so objects cast a soft shadow on it)."""
    bpy.ops.mesh.primitive_plane_add(size=4.0, location=(0, y, 0), rotation=(math.radians(90), 0, 0))
    plane = bpy.context.object
    plane.name = "backdrop"
    mat = bpy.data.materials.new("backdrop")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(coord.outputs["Generated"], sep.inputs["Vector"])
    # t = (x + (1 - y)) / 2: 0 at the top left, 1 at the bottom right
    add = nt.nodes.new("ShaderNodeMath")
    add.operation = "SUBTRACT"
    add.inputs[0].default_value = 1.0
    nt.links.new(sep.outputs["Y"], add.inputs[1])
    total = nt.nodes.new("ShaderNodeMath")
    total.operation = "ADD"
    nt.links.new(sep.outputs["X"], total.inputs[0])
    nt.links.new(add.outputs["Value"], total.inputs[1])
    half = nt.nodes.new("ShaderNodeMath")
    half.operation = "MULTIPLY"
    half.inputs[1].default_value = 0.5
    nt.links.new(total.outputs["Value"], half.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = lin(top_left)
    ramp.color_ramp.elements[1].color = lin(bottom_right)
    # the plane is 4 m wide but the camera only sees the middle: stretch the gradient over that part
    ramp.color_ramp.elements[0].position = 0.34
    ramp.color_ramp.elements[1].position = 0.66
    nt.links.new(half.outputs["Value"], ramp.inputs["Fac"])
    emit = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    emit.inputs["Strength"].default_value = emission
    diffuse = nt.nodes.new("ShaderNodeBsdfDiffuse")
    nt.links.new(ramp.outputs["Color"], diffuse.inputs["Color"])
    mixer = nt.nodes.new("ShaderNodeMixShader")
    mixer.inputs["Fac"].default_value = lit
    nt.links.new(emit.outputs["Emission"], mixer.inputs[1])
    nt.links.new(diffuse.outputs["BSDF"], mixer.inputs[2])
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(mixer.outputs["Shader"], out.inputs["Surface"])
    plane.data.materials.append(mat)
    return plane


def lamp(name, location, energy, size, target=(0, 0, 0), colour=(1, 0.97, 0.92)):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.size = size
    data.color = colour
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    direction = Vector(target) - Vector(location)
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return obj


def camera(distance, lens=70):
    data = bpy.data.cameras.new("cam")
    data.lens = lens
    obj = bpy.data.objects.new("cam", data)
    bpy.context.collection.objects.link(obj)
    obj.location = (0, -distance, 0)
    obj.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.scene.camera = obj
    return obj


def setup_render(world_colour=(0.9, 0.84, 0.76), world_strength=0.55):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = True
    scene.render.resolution_x = SIZE
    scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (*world_colour, 1)
    bg.inputs["Strength"].default_value = world_strength


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def borrow_shirt(colour, button_colour, scale=1.0, location=(0, 0, 0), yaw=14, tilt=-7, sleeves="half"):
    """The real shirt from shirt-working.blend, with simple icon materials. Returns a parent empty."""
    group = bpy.data.collections["boys_shirt"]
    keep = {
        "body_front_left", "body_front_right", "body_back", "body_yoke", "buttons_front",
        "collar_regular", "collar_mandarin", "buttons_collar_stand", "buttons_collar_points",
        f"sleeve_{sleeves}_left", f"sleeve_{sleeves}_right",
    }
    fabric = cloth("icon-fabric", colour)
    button, _ = principled("icon-button", button_colour, roughness=0.25, coat=0.6)
    parent = bpy.data.objects.new("shirt", None)
    bpy.context.collection.objects.link(parent)
    for obj in list(group.objects):
        if obj.name not in keep:
            bpy.data.objects.remove(obj, do_unlink=True)
            continue
        obj.hide_render = False
        obj.hide_viewport = False
        obj.data.materials.clear()
        obj.data.materials.append(button if obj.name.startswith("buttons") else fabric)
        group.objects.unlink(obj)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        for mod in obj.modifiers:
            if mod.type == "SUBSURF":
                mod.render_levels = 2
        for poly in obj.data.polygons:
            poly.use_smooth = True
    parent.scale = (scale, scale, scale)
    parent.location = location
    parent.rotation_euler = (math.radians(tilt), 0, math.radians(yaw))
    return parent


def build_a():
    """The chosen icon: navy shirt, ~70 percent of the picture, on the deep terracotta gradient."""
    setup_render(world_colour=(0.95, 0.85, 0.75), world_strength=0.3)
    backdrop("#DE9462", "#A9531F", y=0.5, lit=0.26, emission=0.9)
    borrow_shirt("#22355C", OFFWHITE, scale=1.0, location=(0, 0, 0.015), yaw=15, tilt=-6)
    camera(DISTANCE)
    # a large soft key from the upper left throws the soft shadow to the lower right
    lamp("key", (-1.4, -2.0, 2.2), 175, 1.4)
    lamp("fill", (2.2, -2.0, 0.4), 28, 3.0, colour=(1, 0.9, 0.8))
    lamp("rim", (1.4, 0.3, 2.3), 90, 1.5)


def build_b():
    setup_render(world_colour=(0.95, 0.85, 0.75), world_strength=0.5)
    backdrop("#DE9462", "#A9531F")
    curve = bpy.data.curves.new("K", "FONT")
    curve.body = "K"
    curve.font = bpy.data.fonts.load("C:/Windows/Fonts/georgiab.ttf")
    curve.extrude = 0.07
    curve.bevel_depth = 0.02
    curve.bevel_resolution = 6
    curve.offset = 0.0
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    obj = bpy.data.objects.new("K", curve)
    bpy.context.collection.objects.link(obj)
    obj.rotation_euler = (math.radians(90), 0, math.radians(-10))
    bpy.context.view_layer.update()
    tallest = max(obj.dimensions[0], obj.dimensions[2]) or 1.0
    obj.scale = (0.62 / tallest,) * 3  # the K fills about 60 percent of the picture height
    mat, _ = principled("k-ivory", CREAM, roughness=0.38, sheen=0.2, coat=0.4)
    obj.data.materials.append(mat)
    bpy.context.view_layer.update()
    camera(2.6)
    lamp("key", (-1.6, -2.2, 2.1), 150, 2.4)
    lamp("fill", (2.2, -2.0, 0.2), 40, 3.0, colour=(1, 0.9, 0.8))
    lamp("rim", (1.4, 0.3, 2.2), 70, 1.4)


def gingham(name, checks=6, px=384):
    """A gingham picture made with numpy (white, light navy, navy), used as the swatch's cloth."""
    import numpy as np
    n = px
    band = (np.arange(n) * checks * 2 // n) % 2 == 0          # alternate half-checks
    horizontal = band[:, None] & np.ones((1, n), bool)
    vertical = np.ones((n, 1), bool) & band[None, :]
    both = horizontal & vertical
    one = horizontal ^ vertical
    img = np.zeros((n, n, 4), np.float32)
    img[...] = lin(OFFWHITE)
    img[one] = lin("#7F93BC")
    img[both] = lin(NAVY)
    image = bpy.data.images.new(name, n, n, alpha=False)
    image.pixels = img.ravel().tolist()
    image.pack()
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(x for x in nt.nodes if x.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.85
    bsdf.inputs["Sheen Weight"].default_value = 0.3
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def build_c():
    setup_render(world_colour=(0.95, 0.85, 0.75), world_strength=0.5)
    backdrop("#DE9462", "#A9531F")
    # fabric swatch peeking out behind the shirt, bottom right
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.27, 0.10, -0.2),
                                     rotation=(math.radians(90), math.radians(-14), 0))
    swatch = bpy.context.object
    swatch.name = "swatch"
    swatch.scale = (0.46, 0.46, 0.46)
    thick = swatch.modifiers.new("thickness", "SOLIDIFY")
    thick.thickness = 0.03
    thick.offset = 1.0
    bevel = swatch.modifiers.new("bevel", "BEVEL")
    bevel.width = 0.012
    bevel.segments = 3
    bpy.ops.object.shade_smooth()
    swatch.data.materials.append(gingham("gingham"))
    # the shirt in front, a little to the left
    borrow_shirt("#EADFCF", NAVY, scale=0.82, location=(-0.12, -0.02, 0.1), yaw=14, tilt=-6)
    # needle and thread across the swatch
    needle_mat, _ = principled("needle", "#D9DCE0", roughness=0.18, metallic=1.0)
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.0085, radius2=0.0012, depth=0.62,
                                    location=(0.30, -0.17, -0.30),
                                    rotation=(0, math.radians(-52), 0))
    needle = bpy.context.object
    needle.name = "needle"
    needle.data.materials.append(needle_mat)
    bpy.ops.object.shade_smooth()
    # the eye: a thin ring at the blunt (upper left) end
    end = Vector((0.30, -0.17, -0.30)) + Vector((-math.sin(math.radians(52)), 0, math.cos(math.radians(52)))) * 0.27
    bpy.ops.mesh.primitive_torus_add(major_radius=0.012, minor_radius=0.0028, major_segments=32, minor_segments=12,
                                     location=end + Vector((0, -0.002, 0)),
                                     rotation=(math.radians(90), 0, math.radians(-52)))
    eye = bpy.context.object
    eye.scale = (0.75, 1.0, 1.9)
    eye.data.materials.append(needle_mat)
    # thread: from the eye in a loose curve down to the swatch
    thread = bpy.data.curves.new("thread", "CURVE")
    thread.dimensions = "3D"
    thread.bevel_depth = 0.0042
    thread.bevel_resolution = 6
    spline = thread.splines.new("BEZIER")
    points = [
        (end.x + 0.004, end.y - 0.004, end.z + 0.004),
        (end.x - 0.07, end.y - 0.05, end.z + 0.10),
        (end.x - 0.17, end.y - 0.07, end.z - 0.02),
        (end.x - 0.06, end.y - 0.04, end.z - 0.16),
        (end.x + 0.08, end.y - 0.025, end.z - 0.12),
        (end.x + 0.05, end.y - 0.02, end.z - 0.30),
    ]
    spline.bezier_points.add(len(points) - 1)
    for p, co in zip(spline.bezier_points, points):
        p.co = co
        p.handle_left_type = p.handle_right_type = "AUTO"
    thread_obj = bpy.data.objects.new("thread", thread)
    bpy.context.collection.objects.link(thread_obj)
    thread_mat, _ = principled("thread", "#F0B93A", roughness=0.55, sheen=0.5)
    thread.materials.append(thread_mat)
    cam = camera(2.95)
    cam.location.x, cam.location.z = 0.075, -0.06  # centre the shirt + swatch group
    lamp("key", (-1.6, -2.2, 2.1), 150, 2.4)
    lamp("fill", (2.2, -2.0, 0.2), 40, 3.0, colour=(1, 0.9, 0.8))
    lamp("rim", (1.4, 0.3, 2.2), 70, 1.4)


if OPTION in ("a", "c"):
    # keep the borrowed shirt, drop the working file's own leftovers
    for obj in list(bpy.data.objects):
        if obj.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(obj, do_unlink=True)
else:
    clear_scene()

{"a": build_a, "b": build_b, "c": build_c}[OPTION]()

bpy.context.scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(OUT)[0] + ".blend", copy=True, compress=True)
print("DONE", OUT)

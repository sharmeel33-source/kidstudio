"""
Renders the pocket choices into model-source/previews/pocket-tiles/.
Run after build_shirt.py:
  blender --background shirt-working.blend --python build_shirt.py --python render_pockets.py
Saves nothing into the .blend file.
"""
import os
import bpy
from mathutils import Vector

here = os.path.dirname(bpy.data.filepath)
# borrow the lighting, check pattern and render set-up of render_previews.py
source = open(os.path.join(here, "render_previews.py"), encoding="utf-8").read()
exec(source.split("FRONT, BACK, SIDE =")[0])

TILES = os.path.join(OUT, "pocket-tiles")
os.makedirs(TILES, exist_ok=True)


def parts_for(count, style, button):
    names = BASE + SLEEVES["half"] + COLLARS["regular"]
    names += [n.replace("buttons_", "thread_") for n in names if n.startswith("buttons_")]
    for side in ("left", "right")[:count]:
        names += ["pocket_" + side, "stitching_pocket_" + side, "shadow_pocket_" + side]
        if style == "plain":
            names += ["hem_" + side, "stitching_hem_" + side, "shadow_hem_" + side]
        else:
            names += ["flap_" + side, "stitching_flap_" + side, "shadow_flap_" + side]
            if button:
                names += ["buttons_flap_" + side, "thread_flap_" + side]
    return set(names)


def show(choice, _unused):
    wanted = parts_for(*choice)
    for o in col.objects:
        o.hide_set(o.name not in wanted)
        o.hide_render = o.name not in wanted


CHOICES = {
    "none": (0, "plain", False),
    "one_plain": (1, "plain", False),
    "one_flap": (1, "flap", False),
    "one_flap_button": (1, "flap", True),
    "two_plain": (2, "plain", False),
    "two_flap": (2, "flap", False),
    "two_flap_button": (2, "flap", True),
}

pocket = col.objects["pocket_left"]
near = sum((pocket.matrix_world @ v.co for v in pocket.data.vertices), Vector()) / len(pocket.data.vertices)

def thread_like_fabric():
    """Default topstitching: the fabric's main colour, a little darker."""
    image = bpy.data.images["Image_0"]
    px = np.empty(len(image.pixels), np.float32)
    image.pixels.foreach_get(px)
    rgb = px.reshape(-1, 4)[:, :3]
    bands = (rgb * 5).astype(int)  # coarse, so a noisy background colour counts as one
    keys, counts = np.unique(bands, axis=0, return_counts=True)
    main = rgb[(bands == keys[counts.argmax()]).all(axis=1)].mean(axis=0)
    print("main fabric colour", [int(c * 255) for c in main])
    darker = (main * 0.75) ** 2.2  # Blender wants linear colour
    bsdf = next(n for n in bpy.data.materials["topstitch"].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*[float(c) for c in darker], 1)
    bsdf.inputs["Specular IOR Level"].default_value = 0.2


thread_like_fabric()
check_pattern(True)
for name, choice in CHOICES.items():
    SIZE = 640
    render_set([(name, (choice, None))], "pocket-tiles/%s_front.png" % name,
               ((0, -1, 0),), 0.62, Vector((0, 0, 0.08)))
    SIZE = 1000
    render_set([(name, (choice, None))], "pocket-tiles/%s_close.png" % name,
               ((0.25, -1, 0.12),), 0.2, near)
check_pattern(False)

# the same close-ups on a plain light cloth, where depth is easier to judge
bsdf = next(n for n in bpy.data.materials["topstitch"].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
cloth = next(n for n in bpy.data.materials["fabric"].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
cloth.inputs["Base Color"].default_value = (0.62, 0.58, 0.5, 1)
bsdf.inputs["Base Color"].default_value = (0.33, 0.31, 0.27, 1)
SIZE = 1000
for name in ("one_plain", "one_flap", "one_flap_button"):
    render_set([(name, (CHOICES[name], None))], "pocket-tiles/%s_light.png" % name,
               ((0.25, -1, 0.12),), 0.2, near)

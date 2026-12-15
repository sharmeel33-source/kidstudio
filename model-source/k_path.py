import bpy, json, sys
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
c = bpy.data.curves.new("K", "FONT"); c.body = "K"
c.font = bpy.data.fonts.load("C:/Windows/Fonts/georgiab.ttf")
o = bpy.data.objects.new("K", c); bpy.context.collection.objects.link(o)
bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.convert(target='CURVE')
parts = []
xs = []; ys = []
for sp in o.data.splines:
    pts = sp.bezier_points
    n = len(pts)
    def P(v): return (v.x, -v.y)
    d = "M%.4f %.4f" % P(pts[0].co)
    for i in range(n):
        a = pts[i]; b = pts[(i + 1) % n]
        if i == n - 1 and not sp.use_cyclic_u: break
        d += " C%.4f %.4f %.4f %.4f %.4f %.4f" % (*P(a.handle_right), *P(b.handle_left), *P(b.co))
        for v in (a.co, a.handle_right, b.handle_left, b.co): xs.append(v.x); ys.append(-v.y)
    parts.append(d + " Z")
print("KPATH_JSON" + json.dumps({"d": " ".join(parts), "bbox": [min(xs), min(ys), max(xs), max(ys)], "splines": len(o.data.splines)}))

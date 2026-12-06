# Gjør tekst om til SVG-baner: blender --background --python tekst.py -- <font.ttf> <tekst> <ut.json>
import bpy, sys, json
font, text, out = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
cu = bpy.data.curves.new('t', 'FONT'); cu.body = text; cu.font = bpy.data.fonts.load(font); cu.size = 100
ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.convert(target='CURVE')
d = []; xs = []; ys = []
f = lambda v: f'{v.x:.2f} {-v.y:.2f}'
for sp in ob.data.splines:
    if sp.type == 'BEZIER':
        p = sp.bezier_points; d.append('M' + f(p[0].co))
        for i in range(len(p)):
            a, b = p[i], p[(i + 1) % len(p)]
            d.append(f'C{f(a.handle_right)} {f(b.handle_left)} {f(b.co)}')
        d.append('Z'); xs += [q.co.x for q in p]; ys += [-q.co.y for q in p]
    else:
        p = sp.points; d.append('M' + ' L'.join(f'{q.co.x:.2f} {-q.co.y:.2f}' for q in p) + 'Z'); xs += [q.co.x for q in p]; ys += [-q.co.y for q in p]
json.dump({'d': ''.join(d), 'box': [min(xs), min(ys), max(xs), max(ys)]}, open(out, 'w'))
print('OK', len(d), min(xs), min(ys), max(xs), max(ys))

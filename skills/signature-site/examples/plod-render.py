import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix
import importlib; globals().update(vars(importlib.import_module("plod-shoe")))
OUT_, phases = sys.argv[-2], sys.argv[-1].split(',')
C = lambda knit, over, foam, out, lace, lining, accent: dict(knit=knit, over=over, foam=foam, out=out, lace=lace, lining=lining, accent=accent)
V = {
 'amble': {'tomato': C('#d8391f','#b92c14','#efe3c8','#d8391f','#f3ead6','#eeb29f','#1d2b24'), 'pea': C('#86a83f','#5f7f26','#efe6cc','#5f7f26','#f3ead6','#dfe6bd','#2a2f1c'), 'ink': C('#262b31','#16191d','#efece4','#e8b62c','#efece4','#8b939b','#e8b62c')},
 'saunter': {'bottle': C('#2f6b4a','#24543a','#e9dfc6','#e8b62c','#e9dfc6','#c9d8b8','#e8b62c'), 'butter': C('#eec95a','#d6a836','#f3ead6','#d8391f','#f3ead6','#f6e7b4','#d8391f'), 'oat': C('#d3c09a','#ae9160','#efe6d0','#2f6b4a','#efe6d0','#efe6d0','#2f6b4a')},
 'trudge': {'biscuit': C('#b98a4e','#7a5230','#e8d9b8','#2a221c','#2a221c','#e8d9b8','#2a221c'), 'spruce': C('#2c5a52','#1b3b36','#e6dcc2','#1b3b36','#e8b62c','#b9cdc2','#e8b62c'), 'rust': C('#b4552b','#6f2d13','#e9d8bd','#6f2d13','#f1e2c6','#f0c39f','#2a1a12')},
 'potter': {'sky': C('#4f86c6','#3a6ba8','#f0ead9','#3a6ba8','#f0ead9','#f0ead9','#e2582c'), 'clay': C('#c46a45','#9c4a2a','#efe2cc','#9c4a2a','#efe2cc','#f1e4cf','#efe2cc'), 'charcoal': C('#4d5056','#33363b','#e9e6de','#e8b62c','#e9e6de','#c9c9c6','#e8b62c')},
}
T0 = time.time()
def shot(path, res, spp):
    if os.path.exists(path): return
    sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = res; sc.cycles.samples = spp; sc.render.filepath = path; bpy.ops.render.render(write_still=True); print('R', os.path.basename(path), round(time.time()-T0), flush=True)
VIEWS = {'q': (-38, 22, 8.9), 'top': (0, 86, 8.9), 'back': (142, 16, 8.9), 'sole': (0, -78, 8.9)}
def place(objs, loc, rot, mirror=False):
    M = Matrix.Translation(loc) @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X') @ (Matrix.Scale(-1, 4, (0, 1, 0)) if mirror else Matrix()) @ Matrix.Translation((-1.42, 0, 0))
    for o in objs:
        if not o.name.endswith('p') or o.type != 'CURVE': o.matrix_world = M @ o.matrix_world
def slab(loc, size, col, bev=.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False); b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 4; o.data.materials.append(material('sl', col, 'suede' if 0 else 'rubber')); return o
for ph in phases:
    if ph in ('main', 'spin', 'layers'):
        for m, cols in V.items():
            for i, (cn, col) in enumerate(cols.items()):
                pass
                d = f'{OUT_}/{m}-{cn}'; os.makedirs(d, exist_ok=True)
                bpy.ops.wm.read_factory_settings(use_empty=True); build(m, col); co = scene((800, 572), 32)
                if ph == 'main':
                    aim(co, 0, 8, 8.9); shot(f'{d}/side.png', (1680, 1200), 64)
                    for n, v in VIEWS.items(): aim(co, *v); shot(f'{d}/{n}.png', (1120, 800), 40)
                elif ph == 'spin':
                    for k in range(20): aim(co, 18*k, 8, 8.9); shot(f'{d}/s{k:02d}.png', (770, 550), 20)
                else:
                    aim(co, -24, 14, 8.9)
                    for part in ('sole', 'outsole', 'insole', 'upper', 'laces'):
                        for o in bpy.context.scene.objects:
                            if 'part' in o: o.hide_render = o['part'] != part
                        shot(f'{d}/l-{part}.png', (1400, 1000), 48)
    elif ph == 'steps':
        # Four shoes climbing a flight of steps.
        bpy.ops.wm.read_factory_settings(use_empty=True); pick = [('potter', 'sky'), ('saunter', 'butter'), ('amble', 'tomato'), ('trudge', 'spruce')]; sets = []
        for i, (m, c) in enumerate(pick):
            old = set(bpy.data.objects); build(m, V[m][c]); new = [o for o in bpy.data.objects if o not in old]; sets.append(new)
            bpy.context.view_layer.update(); place(new, (i*3.35, 0, i*1.25), (0, 0, 0)); w_ = 3.35 if i < 3 else 14; slab((i*3.35-1.675+w_/2, 0, i*1.25-.03-6), (w_, 5.2, 12), '#ff6b3d', .012)
        co = scene((2400, 1200), 64); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type == 'LIGHT']; bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = .95
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.2; l.angle = .06; lo = bpy.data.objects.new('sun', l); lo.rotation_euler = (math.radians(42), math.radians(-28), 0); bpy.context.scene.collection.objects.link(lo)
        co.data.type = 'ORTHO'; co.data.ortho_scale = 15.4; aim(co, -14, 14, 30, (5.0, 0, 2.55)); shot(f'{OUT_}/steps.png', (2400, 1200), 64)
        co.data.ortho_scale = 9.2; aim(co, -14, 14, 30, (6.6, 0, 3.4)); shot(f'{OUT_}/steps-m.png', (1000, 1250), 48)
    elif ph == 'flat':
        # Twelve colourways in rows, seen from straight above.
        bpy.ops.wm.read_factory_settings(use_empty=True); order = [(m, c) for j in range(3) for m in V for c in [list(V[m])[j]]]
        for i, (m, c) in enumerate(order):
            old = set(bpy.data.objects); build(m, V[m][c]); new = [o for o in bpy.data.objects if o not in old]; bpy.context.view_layer.update()
            place(new, ((i % 6)*1.75, -(i//6)*3.7, 0), (0, 0, 90 if (i+i//6) % 2 else -90), mirror=bool(i % 2))
        co = scene((2400, 1500), 48); floor()
        for o in list(bpy.data.objects):
            if o.type == 'LIGHT': o.location.x += 3
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = 2.4; l.angle = .08; lo = bpy.data.objects.new('sun', l); lo.rotation_euler = (math.radians(35), math.radians(30), 0); bpy.context.scene.collection.objects.link(lo)
        co.data.type = 'ORTHO'; co.data.ortho_scale = 12.2; co.location = (4.375, -1.85, 20); co.rotation_euler = (0, 0, 0); shot(f'{OUT_}/flat.png', (2400, 1500), 48)
print('ALLDONE', round(time.time()-T0))

"""Contact sheets of the characters for visual QA: blender -b --python-exit-code 1 --python tools/asset_sheet.py
Writes renders/diagnostics/AKWA_characters{,_close,_faces,_faces2,_back,_riders}.png and prints triangle counts."""
import bpy, sys, math
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / 'blender/generators')); sys.dont_write_bytecode = True
import core, props, vehicles, scene
from materials import M

bpy.ops.wm.read_factory_settings(use_empty=True)
OUT = 'renders/diagnostics'
CAST = [(100, 'stand'), (101, 'stand'), (102, 'stand'), (103, 'stand'), (200, 'walk'), (201, 'walk'), (400, 'carry'), (300, 'sit'), (104, 'stand'), (205, 'walk')]
GAP = 0.82

def floor(c):
    g = core.MB('floor'); g.quad((-20, -14, 0), (20, -14, 0), (20, 14, 0), (-20, 14, 0), M('sidewalk'), core.lin('#8E8578')); g.finish(c)

def shot(name, pos, target, lens, res):
    sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = res
    scene.render({name: scene.camera('CAM_' + name, pos, target, lens)}, OUT)

c = core.coll('SHEET'); people = []
for i, (seed, pose) in enumerate(CAST):
    o = props.person(f'P{i}', seed, pose).finish(c, loc=((i - (len(CAST)-1)/2)*GAP, 0, 0), rot=math.pi - 0.28, smooth=True, remove_doubles=True)
    people.append(o); core.log(f"{seed}/{pose}: {sum(len(p.vertices) - 2 for p in o.data.polygons)} triangles")
floor(c); scene.lighting(); scene.render_setup('BLENDER_EEVEE', (2000, 640), 32)
bpy.data.objects['AKWA_Sun'].rotation_euler = (math.radians(50), 0, math.radians(-35))      # studio angle: light on the faces
shot('characters', (0, -11, 1.35), (0, 0, 1.02), 46, (2200, 760))
shot('characters_close', (-2.45, -3.2, 1.5), (-2.45, 0, 1.33), 44, (1800, 900))
z = lambda o: max((o.matrix_world @ v.co).z for v in o.data.vertices)
for name, ids, x0 in (('characters_faces', (0, 1, 2, 3), -12), ('characters_faces2', (4, 5, 8, 9), -17)):
    for k, i in enumerate(ids): o = people[i]; o.location = (x0 + (k - 1.5)*0.40, 0, 1.72 - z(o)); o.rotation_euler[2] = math.pi - 0.12
    shot(name, (x0, -2.6, 1.56), (x0, 0, 1.53), 58, (2000, 760))
for o in people: o.location.z = 0
for i, o in enumerate(people): o.location.x = (i - (len(CAST)-1)/2)*GAP; o.rotation_euler[2] = 0.35
shot('characters_back', (0, -11, 1.35), (0, 0, 1.02), 46, (2200, 760))
for o in people: o.hide_render = True
for x, seed, two, rot in ((-1.1, 40, True, 215), (1.1, 42, False, 140)):
    vehicles.motorcycle(f'moto{seed}', '#B3261E', True, two, seed=seed).finish(c, loc=(x, 0, 0), rot=math.radians(rot), remove_doubles=True)
shot('characters_riders', (0, -6, 1.35), (0, 0, 0.92), 50, (1800, 900))

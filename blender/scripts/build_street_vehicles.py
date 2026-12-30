"""Build shared vehicle templates and their low-poly distance silhouettes."""
from pathlib import Path
import sys
import bpy

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'blender/generators'))
sys.dont_write_bytecode = True
import core
import export
import street_vehicles as street

bpy.ops.wm.read_factory_settings(use_empty=True)
COLLECTION = bpy.context.scene.collection


def finish(builder, props=None, budget=None):
    ob = builder.finish(COLLECTION, props=props, remove_doubles=True)
    # Remove unused slots before glTF export, including the original rider materials.
    used = sorted({p.material_index for p in ob.data.polygons})
    if len(used) != len(ob.data.materials):
        remap = {old: new for new, old in enumerate(used)}
        slots = [ob.data.materials[i] for i in used]
        keys = [remap[p.material_index] for p in ob.data.polygons]
        ob.data.materials.clear()
        for material in slots:
            ob.data.materials.append(material)
        for polygon, index in zip(ob.data.polygons, keys):
            polygon.material_index = index
    if budget:
        tris = sum(len(p.vertices)-2 for p in ob.data.polygons)
        modifier = ob.modifiers.new('Vehicle geometry budget', 'DECIMATE')
        modifier.ratio = min(1, budget / tris)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return ob


def pair(name, build, close_budget=None, far_budget=None):
    finish(build(name, True), budget=close_budget)
    finish(build('LOD_' + name, False), budget=far_budget)
    print(f'Vehicle template: {name}', flush=True)


for state, colors in [('clean',('#f2c13d','#edb82d')), ('used',('#e0ac30','#eab42a')), ('old',('#caa344','#d1a739'))]:
    for hatch, color in zip((False,True),colors):
        name = f"VEH_taxi_{state}_{'hatch' if hatch else 'sedan'}"
        pair(name,lambda n,f: street.saloon(n,color,hatch,True,f),far_budget=540)
for i,color in enumerate(('#e2dfd4','#a3acb0','#365575','#884740','#414849','#577565')):
    pair(f'VEH_car_{i:02d}',lambda n,f: street.saloon(n,color,i%2,False,f),far_budget=500)
for variant,color,stripe in [('white','#e6e1d4','#466a90'),('blue','#557a97','#e5d6b7')]:
    pair(f'VEH_minibus_{variant}',lambda n,f: street.van(n,color,stripe,f),far_budget=580)
for variant,color in [('red','#a94c37'),('blue','#4a6780')]:
    pair(f'VEH_truck_{variant}',lambda n,f: street.lorry(n,color,f),far_budget=650)
for i,color in enumerate(('#ae3828','#353839','#466092','#a83a30','#393737','#9d4537')):
    passenger = i % 3 == 0
    pair(f'VEH_mototaxi_{i:02d}',lambda n,f: street.utility_bike(n,color,True,passenger,40+i,f),
         close_budget=3550 if passenger else 2600,far_budget=900 if passenger else 640)
for i,color in enumerate(('#496951','#73797b')):
    pair(f'VEH_moto_{i:02d}',lambda n,f: street.utility_bike(n,color,False,False,60+i,f),far_budget=440)
for kind in ('saloon','van','lorry'):
    finish(street.cab_occupants('OCCUPANT_' + kind,kind))

export.export_all(core.load_data(), ROOT / 'web/public/art/street-vehicles.glb')

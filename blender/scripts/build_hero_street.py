"""Export only the detailed buildings, preserving the original district GLB and collision map."""
import bpy,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'blender/generators'));sys.dont_write_bytecode=True
import core,buildings,hero_facades,export
bpy.ops.wm.read_factory_settings(use_empty=True)
data, cfg=core.load_data(),core.load_cfg()
buildings.build_buildings(data,cfg,hero_facades.HERO_IDS)
for o in list(bpy.context.scene.objects):
    if o.type=='MESH' and o.get('osm_id') not in hero_facades.HERO_IDS:
        bpy.data.objects.remove(o,do_unlink=True)
expected={'BLD_'+str(n) for n in hero_facades.HERO_IDS}
actual={o.name for o in bpy.context.scene.objects if o.type=='MESH'}
assert expected==actual, (expected,actual)
for o in bpy.context.scene.objects:
    if o.type=='MESH':print(o.name,len(o.data.vertices),sum(len(p.vertices)-2 for p in o.data.polygons))
export.export_all(data,ROOT/'web/public/art/hero-street.glb')

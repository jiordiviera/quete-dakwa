"""Silhouettes lointaines des personnages et véhicules, à partir de la scène déjà construite (quelques secondes) :
blender -b --python-exit-code 1 --python blender/scripts/build_lod.py
Écrit blender/exports/AKWA_LOD.glb. Les maillages gardent leur nom et leurs matériaux :
le jeu les associe à ceux du quartier. À relancer après build_akwa.py."""
import bpy, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / 'blender/generators')); sys.dont_write_bytecode = True
import export

# triangles visés par silhouette
BUDGET = {'CHR': 450, 'VEH_moto': 1100, 'VEH': 900}

bpy.ops.wm.open_mainfile(filepath=str(ROOT / 'blender/scenes/AKWA_BLOCKOUT.blend'))
export._strip_grime()
meshes = {}
for o in bpy.context.scene.objects:
    if o.type == 'MESH' and o.name.startswith(('CHR_', 'VEH_')):
        meshes.setdefault(o.data.name, (o.data, o.name))

coll = bpy.data.collections.new('LOD'); bpy.context.scene.collection.children.link(coll)
before = after = 0
made = []
for name, (mesh, owner) in meshes.items():
    budget = next(v for k, v in BUDGET.items() if owner.startswith(k))
    tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
    ob = bpy.data.objects.new('lod', mesh.copy()); coll.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, budget / max(1, tris))
    low = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear(); ob.data = low
    # une seule couche de couleur, la même que dans le quartier
    for extra in [a.name for a in low.color_attributes if a.name != 'Col']:
        low.color_attributes.remove(low.color_attributes[extra])
    low.color_attributes.active_color = low.color_attributes['Col']
    ob.name = f'LOD_{name}'; low['source'] = name
    made.append(ob)
    before += tris; after += sum(len(p.vertices) - 2 for p in low.polygons)

bpy.ops.object.select_all(action='DESELECT')
for o in made: o.select_set(True)
path = ROOT / 'blender/exports/AKWA_LOD.glb'
bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_extras=True,
                          export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=True, export_normals=True, export_image_format='NONE',
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                          export_draco_position_quantization=14, export_draco_color_quantization=10)
print(f'LOD {len(made)} maillages : {before} -> {after} triangles, {path.stat().st_size / 1e6:.1f} Mo', flush=True)

"""GLB export (glTF 2.0) for Three.js. Render-only nodes are bypassed; templates and cameras are excluded."""
import bpy
from core import ROOT, log

OUT = ROOT / 'blender/exports/AKWA_PREVIEW.glb'


def _strip_grime():
    for m in bpy.data.materials:
        if not m.get('grime'): continue
        nt = m.node_tree
        bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        mx = next(n for n in nt.nodes if n.type == 'MIX')
        nt.links.new(next(o for o in mx.outputs if o.identifier == 'Result_Color'), bs.inputs['Base Color'])


def export_all(data, path=OUT):
    _strip_grime()           # in memory only: the .blend has already been saved
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    lib = bpy.data.collections.get('AKWA_ASSET_LIBRARY')
    skip = set(lib.objects) if lib else set()
    n = 0
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'EMPTY') and o not in skip:
            o.select_set(True); n += 1
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_extras=True,
                              export_apply=False, export_cameras=False, export_lights=False, export_vertex_color='MATERIAL',
                              export_texcoords=True, export_normals=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                              export_draco_position_quantization=16, export_draco_color_quantization=10,
                              export_copyright='Map data (c) OpenStreetMap contributors (ODbL). Models: NOVA 3D - Quete d\'Akwa.')
    log(f"exported {n} nodes to {path.name}: {path.stat().st_size/1e6:.1f} MB")

"""Build the Akwa environment.

  blender -b --python blender/scripts/build_akwa.py -- [--no-render] [--no-export]
        [--only STREET,AERIAL] [--engine CYCLES] [--res 960x540] [--samples 16] [--draft-dir renders/diagnostics]
Re-runnable: only AKWA_* collections are removed and regenerated."""
import bpy, sys, argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'blender/generators'))
sys.dont_write_bytecode = True
import core, city, buildings, scene
from core import log

ap = argparse.ArgumentParser()
ap.add_argument('--no-render', action='store_true'); ap.add_argument('--no-export', action='store_true')
ap.add_argument('--only'); ap.add_argument('--engine', default='BLENDER_EEVEE'); ap.add_argument('--res', default='1600x900')
ap.add_argument('--samples', type=int, default=32); ap.add_argument('--draft-dir', default='renders/previews')
args = ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])

BLEND = ROOT / 'blender/scenes/AKWA_BLOCKOUT.blend'


def main():
    if BLEND.exists():
        bpy.ops.wm.open_mainfile(filepath=str(BLEND))     # keep anything that is not ours
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    core.purge_owned()
    bpy.context.scene.unit_settings.system = 'METRIC'
    cfg, data = core.load_cfg(), core.load_data()
    import people; people.DETAIL = cfg.get('people_detail', 1.0)
    ri = city.RoadIndex(data['roads'])
    puddles = city.build_city(data, cfg, ri)
    signs, binfo, loose_pois = buildings.build_buildings(data, cfg)
    extra = {}
    for mod in ('props', 'vehicles', 'life'):
        if (ROOT / f'blender/generators/{mod}.py').exists():
            extra[mod] = __import__(mod)
    if 'life' in extra:
        cams = extra['life'].populate(data, cfg, ri, signs, binfo, loose_pois, puddles)
    else:
        cams = {'AERIAL': ((-260, -300, 250), (0, 0, 0), 35)}
    scene.lighting()
    cameras = {k: scene.camera('CAM_' + k, *v) for k, v in cams.items()}
    scene.render_setup(args.engine, tuple(int(v) for v in args.res.split('x')), args.samples)
    bpy.context.scene.camera = cameras.get('STREET') or next(iter(cameras.values()))
    BLEND.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 1
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND), compress=True)
    log('scene saved')
    if not args.no_export:
        if (ROOT / 'blender/generators/export.py').exists():
            import export
            export.export_all(data)
    if not args.no_render:
        scene.render(cameras, args.draft_dir, args.only.split(',') if args.only else None)
    tris = sum(len(p.vertices)-2 for o in bpy.context.scene.objects if o.type == 'MESH' for p in o.data.polygons)
    log(f"objects {len(bpy.context.scene.objects)}, triangles (with instances) {tris}")
    (ROOT / 'logs/build_last.log').write_text('\n'.join(core.LOG_LINES) + '\n')


main()

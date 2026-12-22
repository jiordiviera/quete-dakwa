"""Personnages squelettés : blender -b --python-exit-code 1 --python blender/scripts/build_characters.py
Écrit game/assets/characters/*.glb, blender/scenes/AKWA_CHARACTERS.blend et une planche de contrôle."""
import bpy, sys, math, json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / 'blender/generators')); sys.dont_write_bytecode = True
import core, people, rig, scene
from materials import M

SEEDS = [100, 101, 102, 103, 104, 108]
OUT = ROOT / 'game/assets/characters'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = rig.FPS
coll = core.coll('CHARACTERS')
OUT.mkdir(parents=True, exist_ok=True)
cast = []
for i, seed in enumerate(SEEDS):
    mb = core.MB(f'BODY_{i:02d}')
    _, look, J = people.build(mb, seed, 'stand')
    body = mb.finish(coll, smooth=True, remove_doubles=True)
    armature = rig.make_armature(f'CHAR_{i:02d}', J, coll)
    legs, arms, follow = rig.style(look)
    rig.skin(body, armature, J, follow)
    rig.animate(armature, legs, arms)
    cast.append((armature, body))
    bpy.ops.object.select_all(action='DESELECT')
    armature.select_set(True); body.select_set(True)
    path = OUT / f'char_{i:02d}.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=False, export_skins=True, export_animations=True, export_animation_mode='NLA_TRACKS',
                              export_force_sampling=True, export_vertex_color='MATERIAL', export_texcoords=True, export_normals=True,
                              export_draco_mesh_compression_enable=True, export_draco_position_quantization=16)
    core.log(f'{path.name}: {len(body.data.vertices)} sommets, {look["outfit"]}, {path.stat().st_size/1e6:.1f} Mo')
(OUT / 'index.json').write_text(json.dumps({'files': [f'char_{i:02d}.glb' for i in range(len(SEEDS))], 'clips': list(rig.CLIPS)}, indent=2) + '\n')

# rangée dans le fichier .blend, puis planche : chaque personnage à un instant différent de la marche et de la course
for i, (armature, _) in enumerate(cast):
    armature.location.x = (i - 2.5) * 1.1
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'blender/scenes/AKWA_CHARACTERS.blend'))
g = core.MB('floor'); g.quad((-20, -14, 0), (20, -14, 0), (20, 14, 0), (-20, 14, 0), M('sidewalk'), core.lin('#8E8578')); g.finish(coll)
scene.lighting(); scene.render_setup('BLENDER_EEVEE', (2000, 700), 24)
bpy.data.objects['AKWA_Sun'].rotation_euler = (math.radians(50), 0, math.radians(-35))
cam = scene.camera('CAM_rig', (0, -10, 1.3), (0, 0, 0.95), 50)
for clip, frames in (('walk', (1, 9, 5, 17, 13, 25)), ('run', (1, 6, 3, 11, 8, 16))):
    for i, (armature, _) in enumerate(cast):
        armature.rotation_euler[2] = math.pi / 2          # de profil
        for t in armature.animation_data.nla_tracks:
            t.mute = True
        armature.animation_data.action = bpy.data.actions[f'{armature.name}_{clip}']
    # un instant par personnage : on fige la pose évaluée image par image
    for i, (armature, _) in enumerate(cast):
        bpy.context.scene.frame_set(frames[i])
        pose = {pb.name: (pb.rotation_quaternion.copy(), pb.location.copy()) for pb in armature.pose.bones}
        armature.animation_data.action = None
        for name, (q, loc) in pose.items():
            armature.pose.bones[name].rotation_quaternion, armature.pose.bones[name].location = q, loc
    scene.render({'AKWA_rig_' + clip: cam}, 'renders/diagnostics')

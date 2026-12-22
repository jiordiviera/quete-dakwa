"""Tropical light, sky, cameras and renders."""
import bpy, math
from mathutils import Vector
from core import coll, log, ROOT


def _try(obj, attr, val):
    try: setattr(obj, attr, val)
    except Exception: log(f"render setting unavailable: {attr}")


def lighting():
    sc = bpy.context.scene
    c = coll('LIGHTING')
    sun = bpy.data.lights.new('AKWA_Sun', 'SUN'); sun.energy = 4.2; sun.color = (1.0, 0.89, 0.72); sun.angle = math.radians(0.8)
    o = bpy.data.objects.new('AKWA_Sun', sun); c.objects.link(o)
    o.rotation_euler = (math.radians(43), 0, math.radians(-52))     # late morning, warm, long enough shadows
    w = bpy.data.worlds.get('AKWA_Sky') or bpy.data.worlds.new('AKWA_Sky'); sc.world = w
    w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld'); bg = nt.nodes.new('ShaderNodeBackground')
    geo = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB'); noise = nt.nodes.new('ShaderNodeTexNoise'); mp = nt.nodes.new('ShaderNodeMapping')
    cl = nt.nodes.new('ShaderNodeValToRGB'); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
    nt.links.new(geo.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0; cr.elements[0].color = (0.72, 0.66, 0.56, 1)      # dusty humid horizon
    cr.elements[1].position = 0.12; cr.elements[1].color = (0.55, 0.66, 0.76, 1)
    e = cr.elements.new(0.7); e.color = (0.16, 0.32, 0.62, 1)
    mp.inputs['Scale'].default_value = (1.0, 1.0, 3.0)
    nt.links.new(geo.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], noise.inputs['Vector'])
    noise.inputs['Scale'].default_value = 1.7; noise.inputs['Detail'].default_value = 9; noise.inputs['Roughness'].default_value = 0.62
    nt.links.new(noise.outputs['Fac'], cl.inputs['Fac'])
    cl.color_ramp.elements[0].position = 0.5; cl.color_ramp.elements[1].position = 0.72
    s = lambda coll_, ident: next(k for k in coll_ if k.identifier == ident)
    nt.links.new(cl.outputs['Color'], s(mx.inputs, 'Factor_Float'))
    nt.links.new(ramp.outputs['Color'], s(mx.inputs, 'A_Color'))
    s(mx.inputs, 'B_Color').default_value = (0.95, 0.93, 0.9, 1)
    nt.links.new(s(mx.outputs, 'Result_Color'), bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.85
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


def camera(name, pos, target, lens=28.0):
    c = coll('CAMERAS')
    cam = bpy.data.cameras.new(name); cam.lens = lens; cam.clip_end = 4000
    o = bpy.data.objects.new(name, cam); c.objects.link(o)
    o.location = pos
    o.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    return o


def render_setup(engine='BLENDER_EEVEE', res=(1600, 900), samples=32):
    sc = bpy.context.scene
    sc.render.engine = engine
    sc.render.resolution_x, sc.render.resolution_y = res; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    if engine == 'CYCLES':
        sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True
        sc.cycles.max_bounces = 4
    else:
        ee = sc.eevee
        _try(ee, 'taa_render_samples', samples)
        _try(ee, 'use_shadows', True)
        _try(ee, 'use_raytracing', True)
        _try(ee, 'shadow_ray_count', 2)
        _try(ee, 'shadow_step_count', 8)
    vs = sc.view_settings
    _try(vs, 'view_transform', 'AgX')
    _try(vs, 'look', 'AgX - Medium High Contrast')
    vs.exposure = 0.1


def render(cameras, out_dir='renders/previews', only=None):
    sc = bpy.context.scene
    for name, cam in cameras.items():
        if only and name not in only: continue
        sc.camera = cam
        sc.render.filepath = str(ROOT / out_dir / f"AKWA_{name}.png")
        bpy.ops.render.render(write_still=True)
        log(f"rendered {name}")

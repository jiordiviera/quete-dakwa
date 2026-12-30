"""GPU render of reusable scalar surface tiles for Akwa's real-time materials.

Usage: blender -b --python-exit-code 1 --python bake_realtime_surfaces.py -- OUTPUT_DIRECTORY [CPU|GPU]
RGB = asphalt mineral aggregate, aged plaster, concrete paving; linear, seamless.
Original procedural artwork, not photographs or third-party textures.
"""
import bpy, math, sys
from pathlib import Path
args = sys.argv[sys.argv.index('--')+1:]
out = Path(args[0]); out.mkdir(parents=True, exist_ok=True)
device = args[1] if len(args)>1 else 'GPU'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine='CYCLES'; scene.cycles.samples=12; scene.cycles.use_denoising=False
scene.cycles.max_bounces=0
if device=='GPU':
    p=bpy.context.preferences.addons['cycles'].preferences
    for backend in ('OPTIX','CUDA'):
        try:
            p.compute_device_type=backend; p.get_devices(); devices=[d for d in p.devices if d.type==backend]
            if devices:
                for d in p.devices: d.use=d.type==backend
                scene.cycles.device='GPU'; print('GPU_TILE',backend,[d.name for d in devices],flush=True); break
        except Exception as e: print('GPU probe',backend,str(e))
    else: raise RuntimeError('No GPU available, aborting rather than silently using CPU')
else: scene.cycles.device='CPU'
bpy.ops.mesh.primitive_plane_add(size=2)
plane=bpy.context.object
mat=bpy.data.materials.new('Akwa original packed surface variation'); mat.use_nodes=True
plane.data.materials.append(mat); nt=mat.node_tree; nt.nodes.clear()
def node(typ,label):
    n=nt.nodes.new(typ); n.label=label; return n
def assign(sock, value):
    if isinstance(value,(float,int)): sock.default_value=value
    else: nt.links.new(value,sock)
def calc(op,a,b=0):
    n=node('ShaderNodeMath',op); n.operation=op; assign(n.inputs[0],a); assign(n.inputs[1],b); return n.outputs[0]
def add(a,b): return calc('ADD',a,b)
def mul(a,b): return calc('MULTIPLY',a,b)
def sub(a,b): return calc('SUBTRACT',a,b)
def mix(a,b,t): return add(mul(a,1-t),mul(b,t))
def clamp(a): return calc('MINIMUM',calc('MAXIMUM',a,0),1)
coord=node('ShaderNodeTexCoord','Plane UV'); xyz=node('ShaderNodeSeparateXYZ','Tile UV'); nt.links.new(coord.outputs['UV'],xyz.inputs[0]); u,v=xyz.outputs['X'],xyz.outputs['Y']
# A torus in 4D gives exact repetition in both directions, including at the mip seams.
ua=mul(u,2*math.pi); va=mul(v,2*math.pi)
vec=node('ShaderNodeCombineXYZ','Periodic coordinates: cos u, sin u, cos v')
for i,t in enumerate((calc('COSINE',ua),calc('SINE',ua),calc('COSINE',va))): assign(vec.inputs[i],t)
w=calc('SINE',va)
def noise(scale,detail=2,rough=.65,offset=0):
    n=node('ShaderNodeTexNoise',f'Seamless noise {scale}'); n.noise_dimensions='4D'; n.inputs['Scale'].default_value=scale
    n.inputs['Detail'].default_value=detail; n.inputs['Roughness'].default_value=rough
    assign(n.inputs['Vector'],vec.outputs[0]); assign(n.inputs['W'],add(w,offset)); return n.outputs['Fac']
base=noise(1.05,3, .65); fine=noise(16,2,.75,3); pits=noise(38,1,.6,6); medium=noise(5,2,.75,2)
# mottled binder, flecks of exposed aggregate, occasional worn seams (subtle, not decorative).
road=clamp(add(add(mul(base,.34),mul(medium,.28)),mul(fine,.38)))
# Plaster: broad weathering, small pores and vertical runoff. Different periodic coordinates
# sampled from layers yield repeated mineral variation, never advertising or added geometry.
plaster=clamp(add(add(mul(noise(1.6,3,.65,9),.48),mul(noise(7,2,.65,12),.32)),mul(pits,.20)))
# Expansion joints stagger every other row, preserving exact tile periodicity.
def line(x):
    f=calc('FRACT',x); return calc('MINIMUM',f,sub(1,f))
row=calc('FLOOR',mul(v,4)); joints=calc('MINIMUM',mul(line(mul(v,4)),.25),mul(line(add(mul(u,2),mul(row,.5))),.5))
recess=clamp(sub(1,mul(joints,115)))
paving=clamp(sub(add(add(.22,mul(base,.38)),mul(fine,.34)),mul(recess,.23)))
comb=node('ShaderNodeCombineColor','Packed linear R road / G wall / B sidewalk')
for i,x in enumerate((road,plaster,paving)): assign(comb.inputs[i],x)
em=node('ShaderNodeEmission','Data-only emission'); assign(em.inputs['Color'],comb.outputs[0]); output=node('ShaderNodeOutputMaterial','Surface'); nt.links.new(em.outputs[0],output.inputs['Surface'])
camera=bpy.data.cameras.new('Tile orthographic'); camera.type='ORTHO'; camera.ortho_scale=2
cam=bpy.data.objects.new('Tile camera',camera); scene.collection.objects.link(cam);cam.location=(0,0,3);scene.camera=cam
scene.render.resolution_x=scene.render.resolution_y=256;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.image_settings.color_depth='8'
scene.view_settings.view_transform='Raw';scene.view_settings.look='None';scene.view_settings.exposure=0;scene.view_settings.gamma=1
scene.render.dither_intensity=0;scene.render.filepath=str(out/'street-grain-realism.png')
bpy.ops.render.render(write_still=True);print('REALTIME_TILE_READY',scene.render.filepath,flush=True)

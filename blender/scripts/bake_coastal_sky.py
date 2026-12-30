"""Original tropical coastal sky equirectangular image for the game, using Blender Cycles.
Usage blender -b --python-exit-code 1 --python bake_coastal_sky.py -- OUTPUT_DIRECTORY [CPU|GPU]
"""
import bpy,math,sys
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]);out.mkdir(parents=True,exist_ok=True);device=args[1] if len(args)>1 else 'GPU'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=16;sc.cycles.use_denoising=False;sc.cycles.max_bounces=0
if device=='GPU':
    p=bpy.context.preferences.addons['cycles'].preferences
    for backend in ('OPTIX','CUDA'):
        try:
            p.compute_device_type=backend;p.get_devices();devices=[d for d in p.devices if d.type==backend]
            if devices:
                for d in p.devices:d.use=d.type==backend
                sc.cycles.device='GPU';print('SKY_GPU',backend,[d.name for d in devices],flush=True);break
        except Exception as e:print(backend,e,flush=True)
    else:raise RuntimeError('No GPU available')
else:sc.cycles.device='CPU'
bpy.ops.mesh.primitive_plane_add(size=2)
plane=bpy.context.object;ma=bpy.data.materials.new('Coastal atmosphere');ma.use_nodes=True;plane.data.materials.append(ma)
nt=ma.node_tree;nt.nodes.clear()
def node(typ,label):n=nt.nodes.new(typ);n.label=label;return n
def put(sock,x):
    if isinstance(x,(float,int,tuple)):sock.default_value=x
    else:nt.links.new(x,sock)
def op(mode,a,b=0):n=node('ShaderNodeMath',mode);n.operation=mode;put(n.inputs[0],a);put(n.inputs[1],b);return n.outputs[0]
def mul(a,b):return op('MULTIPLY',a,b)
def add(a,b):return op('ADD',a,b)
def sub(a,b):return op('SUBTRACT',a,b)
def smooth(a,lo,hi):
    n=node('ShaderNodeMapRange','smooth');n.clamp=True;n.interpolation_type='SMOOTHERSTEP';put(n.inputs['Value'],a);n.inputs['From Min'].default_value=lo;n.inputs['From Max'].default_value=hi;return n.outputs['Result']
def col(hex):
    rgb=[int(hex[i:i+2],16)/255 for i in [0,2,4]]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb)+(1,)
def mix(a,b,t):
    n=node('ShaderNodeMixRGB','Atmosphere blend');put(n.inputs[0],t);put(n.inputs[1],a);put(n.inputs[2],b);return n.outputs[0]
uv=node('ShaderNodeTexCoord','Panorama UV');sep=node('ShaderNodeSeparateXYZ','u/v');put(sep.inputs[0],uv.outputs['UV'])
az=mul(sep.outputs['X'],2*math.pi);el=mul(sub(sep.outputs['Y'],.5),math.pi)
z=op('SINE',el);h=op('COSINE',el);x=mul(op('COSINE',az),h);y=mul(op('SINE',az),h)
# Project onto the underside of an imaginary cloud layer. Guard horizon,
# and fade cloud density to zero toward the horizon below.
den=op('MAXIMUM',z,.10);pos=node('ShaderNodeCombineXYZ','Perspective cloud layer')
put(pos.inputs[0],op('DIVIDE',x,den));put(pos.inputs[1],op('DIVIDE',y,den));pos.inputs[2].default_value=.31
def cloud(scale,detail):
    n=node('ShaderNodeTexNoise','Cloud fBm');put(n.inputs['Vector'],pos.outputs[0]);n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=detail;n.inputs['Roughness'].default_value=.62;return n.outputs['Fac']
density=add(mul(cloud(1.48,5),.74),mul(cloud(5.1,3),.26))
mask=mul(smooth(density,.47,.68),smooth(z,.025,.22))
base=mix(col('CDDCD9'),col('9AC4DA'),smooth(z,0,.33));base=mix(base,col('5E90B6'),smooth(z,.27,.95))
shade=mix(col('D5DFE1'),col('F0EDE2'),smooth(density,.48,.76))
sky=mix(base,shade,mul(mask,.93))
em=node('ShaderNodeEmission','Sky');put(em.inputs['Color'],sky);o=node('ShaderNodeOutputMaterial','Surface');put(o.inputs['Surface'],em.outputs[0])
camdata=bpy.data.cameras.new('Panorama plane');camdata.type='ORTHO';camdata.ortho_scale=2;cam=bpy.data.objects.new('Camera',camdata);sc.collection.objects.link(cam);cam.location=(0,0,3);sc.camera=cam
# Plane must fill 2:1 camera aspect; UV stays 0..1 in both directions.
plane.scale.y=.5
sc.render.resolution_x=1024;sc.render.resolution_y=512;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=93;sc.render.image_settings.color_mode='RGB'
sc.view_settings.view_transform='Standard';sc.view_settings.look='None';sc.view_settings.exposure=0;sc.view_settings.gamma=1
sc.render.filepath=str(out/'coastal-sky.jpg');bpy.ops.render.render(write_still=True);print('COASTAL_SKY_READY',sc.render.filepath,flush=True)

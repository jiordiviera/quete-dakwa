"""Bake the playable district's original street-light mask and tile.
Run with: blender -b --python blender/scripts/bake_street_light.py
The orthographic Cycles render is used in the actual game, not a concept image.
Footprints, courtyards and estimated heights: data/processed/akwa_local.json (OSM).
Materials, weather and time of day are artistic interpretations, not a survey.
"""
import json, math, struct, tempfile, zlib
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'web/public/art'
ART.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
d = json.loads((ROOT / 'data/processed/akwa_local.json').read_text())
vertices, faces = [], []

for b in d['buildings']:
    rings = [b['ext'], *b.get('holes', [])]
    loops = [[Vector((x, y, b['height'])) for x, y in r] for r in rings if len(r) >= 3]
    if not loops:
        continue
    base = len(vertices)
    for loop in loops:
        vertices.extend(loop)
    for tri in tessellate_polygon(loops):
        faces.append(tuple(base + i for i in tri))
    for loop in loops:
        k = len(vertices)
        vertices.extend(loop)
        vertices.extend((p.x, p.y, 0) for p in loop)
        n = len(loop)
        for i in range(n):
            j = (i + 1) % n
            faces.append((k+i, k+j, k+n+j, k+n+i))

mesh = bpy.data.meshes.new('OSM footprint shadow proxies')
mesh.from_pydata(vertices, [], faces)
mesh.update()
proxy = bpy.data.objects.new('Estimated-height OSM footprints', mesh)
sc.collection.objects.link(proxy)
proxy.visible_camera = False  # ground mask continues underneath eaves
bpy.ops.mesh.primitive_plane_add(size=540)
ground = bpy.context.object
mat = bpy.data.materials.new('Lambert receiver')
mat.use_nodes = True
nodes = mat.node_tree.nodes
nodes.clear()
bs = nodes.new('ShaderNodeBsdfDiffuse')
bs.inputs['Color'].default_value = (1,1,1,1)
out = nodes.new('ShaderNodeOutputMaterial')
mat.node_tree.links.new(bs.outputs[0], out.inputs[0])
ground.data.materials.append(mat)

camera = bpy.data.cameras.new('Top orthographic'); camera.type = 'ORTHO'; camera.ortho_scale = 512
obj = bpy.data.objects.new('Top', camera); sc.collection.objects.link(obj)
obj.location = (0,0,180); camera.clip_end = 350; sc.camera = obj
direction = Vector((0.72,-0.50,0.86))  # Blender x,y,z -> web x,z,-y
lamp = bpy.data.lights.new('Midmorning', 'SUN'); lamp.energy = math.pi / direction.normalized().z
lamp.angle = math.radians(3.2)
obj = bpy.data.objects.new('Sun', lamp); sc.collection.objects.link(obj)
obj.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.cycles.max_bounces = 1
sc.cycles.use_denoising = False
sc.world = bpy.data.worlds.new('Black'); sc.world.color = (0,0,0)
sc.render.resolution_x = sc.render.resolution_y = 1024
sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'Raw'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'BW'
# Pack to four bits. The light plate is softly filtered and never used as colour.
with tempfile.TemporaryDirectory() as tmp:
    sc.render.filepath = str(Path(tmp) / 'raw.png')
    bpy.ops.render.render(write_still=True)
    mask = bpy.data.images.load(sc.render.filepath)
    mask.colorspace_settings.name = 'Non-Color'
    w, h = mask.size
    values = np.empty(w*h*4, dtype='float32')
    mask.pixels.foreach_get(values)
    a = values.reshape(h,w,4)[::-1,:,0]
    # Remove Cycles' subpixel Monte-Carlo grain instead of shipping it.
    a = (4*a + 2*(np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1)) +
         np.roll(np.roll(a,1,0),1,1)+np.roll(np.roll(a,-1,0),1,1)+
         np.roll(np.roll(a,1,0),-1,1)+np.roll(np.roll(a,-1,0),-1,1))/16
    q = np.rint(np.clip((a-.035)/.93,0,1)*15).astype('uint8')
    packed = (q[:,0::2]<<4) | q[:,1::2]
    def chunk(tag, data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    scan = b''.join(bytes([0])+row.tobytes() for row in packed)
    (ART / 'quarter-light.png').write_bytes(bytes.fromhex('89504e470d0a1a0a')+
        chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,4,0,0,0,0))+
        chunk(b'IDAT',zlib.compress(scan,9))+chunk(b'IEND',b''))

# One repeatable linear RGB tile: R mineral aggregate, G plaster run-off,
# B pavement aggregate with recessed, staggered concrete expansion joints.
N = 128
rng = np.random.default_rng(4307)
def field(nx,ny):
    g = rng.random((ny,nx)); x = np.arange(N)*nx/N; y = np.arange(N)*ny/N
    ax,ay = x.astype(int),y.astype(int)
    fx,fy = x-ax,y-ay
    fx,fy = fx*fx*(3-2*fx),fy*fy*(3-2*fy)
    s = np.ix_
    a = g[s(ay,ax)]*(1-fx)+g[s(ay,(ax+1)%nx)]*fx
    b = g[s((ay+1)%ny,ax)]*(1-fx)+g[s((ay+1)%ny,(ax+1)%nx)]*fx
    return a*(1-fy[:,None])+b*fy[:,None]
def line(a):
    t = np.mod(a,1); return np.minimum(t,1-t)
y,x = np.mgrid[:N,:N] / N
silt = field(4,4); grit = rng.random((N,N)); broad = field(9,8)
aggregate = .35*silt + .28*broad + .37*grit
plaster = .26*grit + .29*field(5,5) + .29*field(35,3) + .16*field(12,2)
joints = np.minimum(line(y*4)/4,line(x*2+np.floor(y*4)*.5)/2)
paving = (.37 + .31*field(4,4) + .20*grit - .36*np.maximum(0,1-joints/.015))
tile = np.stack([aggregate,plaster,paving,np.ones_like(x)],axis=-1).astype('float32')
im=bpy.data.images.new('Three street surfaces',width=N,height=N,alpha=False)
im.colorspace_settings.name='Non-Color'
im.pixels.foreach_set(tile.ravel()); im.filepath_raw=str(ART/'street-grain.png')
im.file_format='PNG'; im.save()
print('Street art baked from',len(d['buildings']),'footprints.')

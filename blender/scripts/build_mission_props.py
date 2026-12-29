"""Small, original Akwa market props, real metre scales and one vertex-colour material.
blender -b --python blender/scripts/build_mission_props.py -- [--render]
Then compress using gltf-transform draco (edgebreaker) before committing.
No stock assets, brands, or added research claims: all merchandise is ARTISTIC.
"""
import bpy, sys, random, math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'blender/generators'))
from core import MB, mat, lin
bpy.ops.wm.read_factory_settings(use_empty=True)
m = mat('mission_prop', color=(1,1,1),vcol=True,rough=.72,spec=.35)
lib=bpy.context.scene.collection
plastic=mat('sachet_film',color=lin('#a9d8e6'),rough=.24,metal=.08,alpha=.72)

r=random.Random(822)
def box(b, p, size, c, **kw): b.box(p,size,m,lin(c),**kw)
def cyl(b,p,rad,h,c,**kw): b.cyl(p,rad,h,m,lin(c),**kw)
def tube(b,pts,rad,c,**kw): b.tube(pts,rad,m,lin(c),**kw)
def ball(b,p,rad,c,**kw): b.sphere(p,rad,m,lin(c),**kw)
def label(b, text, p, s, color):
    # Font converted to tiny geometry, integrated into the single material.
    t=bpy.data.curves.new('label','FONT');t.body=text;t.align_x='CENTER';t.align_y='CENTER';t.size=s;t.resolution_u=1
    o=bpy.data.objects.new('lettering',t); lib.objects.link(o);o.rotation_euler=(math.pi/2,0,0);o.location=p
    bpy.context.view_layer.update()
    mesh=o.to_mesh()
    for poly in mesh.polygons:
        b.poly([o.matrix_world@mesh.vertices[i].co for i in poly.vertices],m,lin(color))
    o.to_mesh_clear();bpy.data.objects.remove(o,do_unlink=True);bpy.data.curves.remove(t)
def finish(b): return b.finish(lib,props={'provenance':'ARTISTIC original project prop','license':'project_owned'},remove_doubles=True)

# Glacière ouverte : insulated side walls, hinge, blue shell, latches, tightly
# packed crushed ice / water sachets and capped bottles on a wooden stand.
b=MB('water')
for x in [-.30,.30]:
    for y in [-.19,.19]: box(b,(x,y,.24),(.06,.06,.48),'#826144')
box(b,(0,0,.49),(.75,.49,.055),'#ad8b59')
box(b,(0,0,.56),(.67,.42,.09),'#d0e7e8')
for x in [-.322,.322]:
    box(b,(x,0,.73),(.049,.46,.32),'#216e9b')
    box(b,(x,0,.897),(.059,.47,.035),'#e9eee9')
for y in [-.215,.215]:
    box(b,(0,y,.73),(.66,.043,.32),'#216e9b')
    box(b,(0,y,.897),(.68,.063,.035),'#e9eee9')
for x in [-.21,.21]:
    box(b,(x,-.248,.83),(.07,.024,.10),'#c4d2cc')
    box(b,(x,.228,.91),(.075,.04,.055),'#667579')
box(b,(0,.32,1.08),(.68,.07,.39),'#e5e9e3',tilt_x=-.32)
box(b,(0,.285,1.09),(.60,.016,.32),'#abc9d1',tilt_x=-.32)
for j in range(22):
    x,y=r.uniform(-.27,.27),r.uniform(-.15,.15)
    box(b,(x,y,.65+r.uniform(.02,.12)),(.09,.08,.08),r.choice(['#cfe4e9','#eef6f1','#a8d1df']),rot_z=r.uniform(-1,1),tilt_x=r.uniform(-.3,.3))
# Sealed pillow sachets on top of the ice. Thin crimped film at both ends,
# bulging translucent body with a visible blue seam.
for j,(x,y) in enumerate([(-.22,-.13),(-.07,-.12),(.08,-.13),(.23,-.12)]):
    z=.86
    rings=[[(x+.07*math.cos(a*math.pi/4),y+t,z+rr*.026*math.sin(a*math.pi/4)) for a in range(8)] for t,rr in [(-.053,.12),(-.035,1),(.035,1),(.053,.12)]]
    b.loft(rings,plastic)
    for side in [-1,1]:box(b,(x,y+side*.053,z),(.14,.013,.008),'#d9ece9')
for j in range(4):
    x=-.25+(j%4)*.16;y=.05
    cyl(b,(x,y,.78),.038,.20,'#a8d5d9',seg=9);cyl(b,(x,y,.89),.038,.035,'#76aeb8',seg=9,r2=.021)
    cyl(b,(x,y,.925),.022,.038,'#f1f3eb',seg=8)
    cyl(b,(x,y,.955),.023,.022,'#326da0',seg=8)
    cyl(b,(x,y,.80),.039,.055,'#e1eee7',seg=9)
box(b,(0,-.238,.70),(.50,.007,.13),'#edf1e9')
label(b,'EAU GLACÉE',(0,-.244,.70),.069,'#174a70')
finish(b)

def stand(b,w,d):
    for x in [-w*.42,w*.42]:
        for y in [-d*.40,d*.40]: box(b,(x,y,.36),(.055,.055,.72),'#6b4d34')
    box(b,(0,0,.73),(w,d,.055),'#a58251')
    box(b,(0,0,.26),(w*.9,d*.9,.04),'#806342')
def plantain(b,x,y,z,a,ripeness):
    d=Vector((math.cos(a),math.sin(a),0)); t=Vector((-d.y,d.x,0)); p=Vector((x,y,z))
    pts=[p-d*.145+t*.032,p-d*.07,p+d*.02-t*.025,p+d*.10,p+d*.15+t*.024]
    tube(b,pts,.025,ripeness,seg=8)
    for end in (pts[0],pts[-1]): ball(b,end,.017,'#624831',seg=5,rings=3)
b=MB('plantain');stand(b,.96,.52)
# Half-display, half-braised plantain (wood charcoal and wire grate).
box(b,(-.23,0,.84),(.43,.43,.15),'#3c3b35')
box(b,(-.23,0,.919),(.40,.39,.02),'#242721')
for j in range(9):
    x=-.40+j*.042
    tube(b,[(x,-.19,.945),(x,.19,.945)],.006,'#9b9990',seg=4)
for j in range(4): plantain(b,-.39+j*.10,-.01,.975,math.pi/2,r.choice(['#d0a33c','#e4bf62','#be7e2e']))
for j in range(9):
    plantain(b,.12+(j%3)*.10,-.12+(j//3)*.12,.81+(j//6)*.035,r.uniform(.8,2.1),r.choice(['#aeb149','#c8ae42','#d4bd50']))
box(b,(-.23,-.264,.81),(.40,.012,.07),'#e0d9ba'); label(b,'PLANTAINS',(-.23,-.273,.81),.055,'#59422b')
finish(b)

b=MB('fruit');stand(b,.83,.50)
for i,(c,cx) in enumerate([('#d88834',-.25),('#6a8835',0),('#613e67',.25)]):
    box(b,(cx,0,.79),(.24,.38,.07),'#af895a')
    for j in range(9): ball(b,(cx+r.uniform(-.08,.08),r.uniform(-.135,.135),.86+r.random()*.045),.039 if i==2 else .052,c,seg=9,rings=6,scale=(1.2,1,1))
finish(b)

def crate(b,cx,cy,z,c):
    box(b,(cx,cy,z+.025),(.43,.30,.05),c)
    for dx in [-.2,.2]:
        for dy in [-.13,.13]: box(b,(cx+dx,cy+dy,z+.145),(.035,.035,.28),c)
    for j in range(3):
        h=z+.07+j*.092
        for dx in [-.2,.2]: box(b,(cx+dx,cy,h),(.034,.29,.047),c)
        for dy in [-.13,.13]: box(b,(cx,cy+dy,h),(.40,.032,.047),c)
b=MB('loader');crate(b,0,0,0,'#527c55');crate(b,0,0,.285,'#537952');crate(b,0,0,.57,'#bd945d')
for j in range(4):
    x=(j%2-.5)*.16;y=(j//2-.5)*.12
    box(b,(x,y,.82),(.15,.11,.14),'#b89059',rot_z=.06*(j-1))
finish(b)

b=MB('client')
# Woven basket plus a wrapped parcel, for the basket-return storyline.
cyl(b,(0,0,.12),.22,.24,'#b19154',r2=.29,seg=18)
cyl(b,(0,0,.242),.29,.032,'#735331',seg=18)
for j in range(4):
    cyl(b,(0,0,.04+j*.055),.233+j*.014,.014,'#87633c',seg=18)
box(b,(0,0,.28),(.31,.22,.16),'#e1d3ad',rot_z=.19)
tube(b,[(-.23,0,.22),(-.18,0,.39),(0,0,.47),(.18,0,.39),(.23,0,.22)],.023,'#9a7744',seg=7)
basket=finish(b)
# Canonical detachable item nodes for a later inventory/carry animation.
carry_basket=basket.copy();carry_basket.data=basket.data;carry_basket.name='carry_basket';lib.objects.link(carry_basket)
b=MB('carry_water')
cyl(b,(0,0,.115),.038,.20,'#a8d5d9',seg=9);cyl(b,(0,0,.225),.038,.035,'#76aeb8',seg=9,r2=.021)
cyl(b,(0,0,.259),.022,.038,'#f1f3eb',seg=8);cyl(b,(0,0,.289),.023,.022,'#326da0',seg=8)
cyl(b,(0,0,.13),.039,.055,'#e1eee7',seg=9);finish(b)

b=MB('taxi_sign')
# Compact taxi stand marker independent of road traffic and collisions.
box(b,(0,0,.045),(.40,.28,.09),'#555657')
box(b,(0,0,.52),(.045,.045,1.02),'#656766')
box(b,(0,0,1.00),(.50,.055,.23),'#dcb43f')
label(b,'TAXI',(0,-.033,1.0),.14,'#32352f')
finish(b)

# Full-size taxi from the game's existing artistic vehicle template; placement
# later checks road clearance and avoids occupied stand/traffic space.
from vehicles import sedan
cab=sedan('taxi','#dfb12f','used',True,False,4)
cab.finish(lib,props={'provenance':'ARTISTIC template taxi','license':'project_owned'})
out=ROOT/'web/public/art/mission-props.glb'
if '--preview-only' not in sys.argv:
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB',export_extras=True,export_yup=True)
    print('Exported',out.stat().st_size,'bytes')

if '--render' in sys.argv:
    # Same exported models, presented at metre scale; no fabricated gameplay.
    objs={o.name:o for o in lib.objects if o.type=='MESH'}
    for name in ['taxi','carry_water','carry_basket']: objs[name].hide_render=True
    for name,p in [('water',(-1.5,.4,0)),('plantain',(0,.4,0)),('fruit',(1.5,.4,0)),('loader',(-1.5,-1.0,0)),('client',(0,-1.0,0)),('taxi_sign',(1.5,-1.0,0))]: objs[name].location=p
    bpy.ops.mesh.primitive_plane_add(size=200)
    floor=mat('floor',color=lin('#a19a85'),rough=.92);bpy.context.object.data.materials.append(floor)
    sc=bpy.context.scene
    sc.world=bpy.data.worlds.new('warm air');sc.world.color=(.34,.40,.48)
    light=bpy.data.lights.new('Sun','SUN');light.energy=2.9;light.angle=.10;ob=bpy.data.objects.new('Sun',light);lib.objects.link(ob);ob.rotation_euler=(.39,-.63,-.2)
    cam=bpy.data.cameras.new('Camera');cam.type='ORTHO';cam.ortho_scale=5.8;ob=bpy.data.objects.new('Camera',cam);lib.objects.link(ob);ob.location=(2.0,-6.8,5.25);ob.rotation_euler=(Vector((0,-.16,.5))-ob.location).to_track_quat('-Z','Y').to_euler();sc.camera=ob
    sc.render.engine='CYCLES';sc.cycles.samples=18;sc.cycles.use_denoising=False
    sc.render.resolution_x=1200;sc.render.resolution_y=840;sc.render.resolution_percentage=100
    sc.render.filepath='/tmp/akwa-vendor-assets.png';bpy.ops.render.render(write_still=True)

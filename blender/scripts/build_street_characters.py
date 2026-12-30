"""Generate role-specific, rigged, ARTISTIC characters for the hero-street test.
The six standard character files remain unmodified; no geometry for collision changes.
"""
import bpy,sys,math,random
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]; sys.path.insert(0,str(ROOT/'blender/generators'));sys.dont_write_bytecode=True
import core,people,rig
from materials import M
from core import lin,shade,MB
OUT=ROOT/'web/public/art'
people.DETAIL=1.15
def accessory_mesh(name,mb,arm,coll,bone='spine'):
    ob=mb.finish(coll,remove_doubles=True)
    vg=ob.vertex_groups.new(name=bone);vg.add(list(range(len(ob.data.vertices))),1,'REPLACE')
    ob.parent=arm;ob.modifiers.new('Armature','ARMATURE').object=arm
    return ob

def pack(J,L,arm,coll):
    k=L['h']/1.75;c=J['pelvis'].x;mb=MB('sac_dos')
    C=lin('#334C46');F=lin('#253934');T=lin('#A69571')
    # rounded rectangular cross-section, curved top and a smaller separate front pocket
    def rounded(x,y,z,w,d,h,col):
        rings=[]
        # chamfered perimeter in XY, tapered shoulder and base layers
        for dz,scale in [(-.5,.84),(-.39,1),(.31,1),(.5,.78)]:
            p=[(-.38,-.50),(.38,-.50),(.50,-.36),(.50,.36),(.38,.50),(-.38,.50),(-.50,.36),(-.50,-.36)]
            rings.append([(c+k*(x+u*w*scale),k*(y+v*d*scale),k*(z+dz*h)) for u,v in p])
        mb.loft(rings,M('cloth'),col)
    rounded(0,-.183,1.235,.28,.18,.39,C)
    rounded(0,-.286,1.16,.228,.076,.155,shade(C,1.12))
    # external piping, zipper, small woven blank patch (no actual brand)
    for sx in (-1,1):
        mb.tube([(c+sx*.10*k,-.316*k,1.09*k),(c+sx*.11*k,-.322*k,1.22*k),(c+sx*.10*k,-.304*k,1.24*k)],.003*k,M('cloth'),F,seg=6)
        # narrow webbing straps follow chest / shoulder from back to front
        x=c+sx*.112*k
        for start,end in zip([(-.15,1.365),(-.055,1.455),(.055,1.426),(.127,1.285),(.105,1.14)],
                             [(-.055,1.455),(.055,1.426),(.127,1.285),(.105,1.14),(.025,1.06)]):
            y,z=start;Y,Z=end
            mb.quad((x-.022*k,y*k,z*k),(x+.022*k,y*k,z*k),(x+.022*k,Y*k,Z*k),(x-.022*k,Y*k,Z*k),M('cloth'),F)
        mb.box((x,.123*k,1.265*k),(.05*k,.015*k,.028*k),M('paint'),lin('#393D3B'))
    mb.tube([(c-.09*k,-.320*k,1.23*k),(c+.09*k,-.320*k,1.23*k)],.005*k,M('metal'),lin('#817B63'),seg=6)
    mb.box((c,-.328*k,1.16*k),(.055*k,.006*k,.025*k),M('cloth'),T)
    return accessory_mesh('sac_dos',mb,arm,coll)

def apron(J,L,arm,coll,kind):
    k=L['h']/1.75;c=J['pelvis'].x;mb=MB('tablier_'+kind)
    C=lin('#835541' if kind=='plantain' else '#315A49');edge=shade(C,.66)
    # upper fabric panel and waist belt; a practical work apron over existing clothing.
    P=lambda x,y,z:(c+x*k,y*k,z*k)
    for a,b,w0,w1,y0,y1 in [(1.37,1.22,.105,.135,.17,.19),(1.22,1.04,.135,.168,.19,.16), (1.04,.90,.168,.171,.16,.18),(.90,.77,.171,.156,.18,.17)]:
        mb.quad(P(-w0,y0,a),P(w0,y0,a),P(w1,y1,b),P(-w1,y1,b),M('cloth'),C,colors=[shade(C,1.03),shade(C,.96),shade(C,.85),shade(C,1.1)])
    for sx in (-1,1):
        mb.quad(P(sx*.07-.013,.173,1.37),P(sx*.07+.013,.173,1.37),P(sx*.07+.013,.06,1.46),P(sx*.07-.013,.06,1.46),M('cloth'),edge)
    mb.quad(P(-.165,.169,1.038),P(.165,.169,1.038),P(.165,.169,1.067),P(-.165,.169,1.067),M('cloth'),edge)
    mb.quad(P(-.09,.187,.88),P(.09,.187,.88),P(.075,.187,.982),P(-.075,.187,.982),M('cloth'),shade(C,1.11))
    return accessory_mesh('tablier_'+kind,mb,arm,coll)

for name,seed,female,outfit in [('joueur',104,None,None),('eau',222,True,'jeans'),('plantain',108,True,'pagne')]:
    bpy.ops.wm.read_factory_settings(use_empty=True);people._tex.clear();core._mat_cache.clear();bpy.context.scene.render.fps=rig.FPS
    coll=core.coll('CHARACTER_'+name);mb=MB('BODY_'+name);r=random.Random(seed)
    look=people.look(r,female,outfit);J=people.standing_joints(look['h'],look['female'],'stand',r);people.human(mb,r,look,J)
    body=mb.finish(coll,smooth=True,remove_doubles=True);arm=rig.make_armature('CHAR_'+name,J,coll)
    legs,arms,follow=rig.style(look);rig.skin(body,arm,J,follow);rig.animate(arm,legs,arms)
    extra=pack(J,look,arm,coll) if name=='joueur' else apron(J,look,arm,coll,name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (arm,body,extra):o.select_set(True)
    output=OUT/f'char-street-{name}.glb'
    bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,export_yup=True,export_apply=False,export_skins=True,
        export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_vertex_color='MATERIAL',export_texcoords=True,
        export_normals=True,export_draco_mesh_compression_enable=True,export_draco_position_quantization=16)
    core.log(f'{output.name}: {len(body.data.vertices)} vertices, {look["outfit"]}, {output.stat().st_size/1e6:.2f}MB')

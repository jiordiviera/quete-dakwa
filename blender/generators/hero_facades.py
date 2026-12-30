"""Street-level art for the first commercial corridor. All new details are ARTISTIC.
The existing facade bay layout, openings, OSM footprints and sign locations remain.
"""
import math, random
from pathlib import Path
import bpy
from core import lin, shade, mix, mat, ROOT
from materials import M

# The initial street, both sides, and the next intersection. Exact OSM IDs,
# but facade construction and colours are an original interpretation.
HERO_IDS = {456075549,456075550,456075551,456075548,456075533,456075535,456075539,456075532,299546486}
INKS = ['#254F55','#85503B','#A77B46','#354D67','#646951','#8F4939']

def colour(e, s):
    return lin(INKS[(round(e.a.x*10)+round(e.a.y*10)+int(s*2)) % len(INKS)])

def photo_panel(mb,e,s0,s1,z0,z1,o,tile):
    """Original typographic decals: a single packed texture, UV gutter for mipmaps."""
    name='Akwa retail artwork'
    image=bpy.data.images.get(name)
    if image is None:
        image=bpy.data.images.load(str(ROOT/'blender/assets/hero_shop_atlas.png')); image.name=name; image.pack()
    m=mat('hero_poster',color=(1,1,1),rough=.86,vcol=True,image=image)
    f=mb.quad(e.P(s0,z0,o),e.P(s1,z0,o),e.P(s1,z1,o),e.P(s0,z1,o),m)
    if f:
        uv=mb.bm.loops.layers.uv.verify()
        mb.col=mb.bm.loops.layers.float_color['Col']
        u0=(tile%4+.035)/4;u1=(tile%4+.965)/4
        v0=(1-tile//4+.035)/2; v1=(1-tile//4+.965)/2
        for loop,co in zip(f.loops,[(u0,v0),(u1,v0),(u1,v1),(u0,v1)]):loop[uv].uv=co

def window(mb,e,s,z,w,h,frame):
    """Stone sill with drip edge, shadow liner, narrow aluminium mullions."""
    metal=M('metal'); stone=M('concrete'); dark=lin('#373F3D')
    # surround, not an overlapping pane: keep the original aperture.
    for x in (s-w/2-.11,s+w/2+.065):
        e.slab(mb,x,x+.045,z-.07,z+h+.07,.08,.15,M('paint'),shade(frame,.8))
    e.slab(mb,s-w/2-.15,s+w/2+.15,z-.16,z-.10,.03,.24,stone,lin('#B5AC95'))
    e.slab(mb,s-w/2-.13,s+w/2+.13,z+h+.065,z+h+.115,.02,.17,stone,lin('#BCB6A4'))
    # sliding window rail and bottom weather seal
    e.panel(mb,s-w/2,s+w/2,z+.045,z+.065,.112,metal,dark)
    e.panel(mb,s-.018,s+.018,z+.05,z+h-.03,.115,metal,lin('#DBD3C0'))

def modern(mb,e,z0,fh):
    """An articulated curtain wall instead of a uniform strip of flat glass."""
    x=.3; i=0
    while x+.5<e.L-.3:
        b=min(x+1.6,e.L-.3); tone=lin(['#52767A','#68858A','#365D66','#446B72','#6A7777'][i%5])
        # Each pane carries its own actual vertex-colour tone and a reflected
        # pale upper sky/faint warm lower ground band. No brand imagery.
        e.panel(mb,x+.055,b-.055,z0+.89,z0+fh-.39,.061,mat('hero_glass',color=(1,1,1),rough=.24,metal=.12,vcol=True),colors=[shade(tone,.54),shade(tone,.68),shade(tone,1.15),shade(tone,1.06)])
        e.panel(mb,x+.055,b-.055,z0+1.02,z0+1.047,.063,M('paint'),lin('#263C42'))
        e.slab(mb,x+.01,x+.045,z0+.82,z0+fh-.32,.06,.15,M('paint'),lin('#D7D1C2'))
        x=b;i+=1
    e.slab(mb,.10,e.L-.1,z0+.75,z0+.82,.02,.19,M('concrete'),lin('#ABA99B'))

def shop(mb,e,s0,s1,kind,gh,accent):
    """Three-dimensional shop surrounds, display types and printed notices.
    All added hard surfaces below 2.4m stay within the existing 0.30m envelope.
    """
    if s1-s0<1.6:return
    dark=lin('#293331'); ivory=lin('#E2D6BA')
    paint=M('paint'); stone=M('concrete'); wood=M('bark'); mtl=M('metal')
    # tiled lower plinth with narrow grouted seams beneath shop fronts
    e.slab(mb,s0,s1,.02,.14,.01,.11,stone,lin('#8D8272'))
    for i in range(math.ceil((s1-s0)/.32)):
        a=s0+i*.32;b=min(a+.304,s1)
        if b>a:e.panel(mb,a,b,.035,.126,.112,paint,shade(accent,.70+.06*(i%3)))
    # lintel and reveal: 12cm painted jambs give real shop openings a silhouette
    for a,b in ((s0-.05,s0+.055),(s1-.055,s1+.05)):
        e.slab(mb,a,b,.14,2.77,.035,.16,paint,accent)
        e.slab(mb,a+.01,b-.01,.16,2.77,.16,.18,mtl,shade(accent,.6))
    e.slab(mb,s0-.05,s1+.05,2.64,2.78,.035,.22,paint,accent)
    e.slab(mb,s0-.05,s1+.05,2.78,2.83,.04,.20,stone,ivory)
    e.slab(mb,s0,s1,2.59,2.63,.02,.20,mtl,dark)
    label={'open':'OUVERT','vitrine':'BIENVENUE','shutter':'BOUTIQUE','door':'ENTRÉE'}[kind]
    lettering(mb,e,(s0+s1)/2,2.71,label,s1-s0-.26,.095,.224,ivory)

    # LED fluorescent tube suggested by a pale support strip (no per-shop lights)
    if kind=='open':
        e.slab(mb,s0+.15,s1-.15,2.39,2.43,.04,.17,paint,lin('#DFDACA'))
        for x in (s0+.12,s1-.12):
            e.slab(mb,x-.035,x+.035,.18,2.40,.035,.29,wood,lin('#6D553C'))
        # shelf lips, varying inventory (bottles/cans/sacks not just identical boxes)
        for z in (.55,1.15,1.75):
            e.slab(mb,s0+.10,s1-.10,z-.015,z+.045,.235,.30,wood,lin('#A48859'))
            e.panel(mb,s0+.10,s1-.10,z-.015,z+.015,.302,paint,lin('#C5B28D'))
        r=random.Random(f'{e.a.x}:{e.a.y}:{s0:.3f}')
        for i in range(10):
            x=s0+.16+(s1-s0-.32)*(i+.5)/10
            # Tiny tin lids on top shelf; painted bottles underside with different heights.
            h=r.uniform(.09,.18)
            p=e.P(x,2.04+h/2,.16)
            mb.cyl(p,.045,h,paint,lin(r.choice(['#D3A352','#729083','#AB6246','#C9C0A2'])),seg=9)
            mb.cyl(e.P(x,2.04+h+.015,.16),.046,.028,mtl,lin('#B6AA92'),seg=9)
        # small lower end panel with a weathered retail notice
        photo_panel(mb,e,s0+.07,s0+.39,.21,.65,.195,2)
    elif kind=='vitrine':
        # Lower opaque display case, door threshold, layered profiles and handles
        e.slab(mb,s0+.055,s1-.055,.17,.48,.07,.17,paint,shade(accent,.72))
        for x in (s0+(s1-s0)*.36,s0+(s1-s0)*.68):
            e.slab(mb,x-.028,x+.028,.51,2.56,.082,.14,mtl,lin('#A6AAA4'))
        e.slab(mb,s0+.06,s1-.06,1.36,1.41,.085,.12,mtl,lin('#A9A9A1'))
        mid=s0+(s1-s0)*.68
        e.slab(mb,mid-.095,mid-.050,1.02,1.30,.13,.19,mtl,lin('#CCC4AD'))
        photo_panel(mb,e,s0+.13,s0+.59,.69,1.29,.116,0)
        if s1-s0>3.1:photo_panel(mb,e,s1-.59,s1-.13,.69,1.29,.116,1)
    elif kind=='shutter':
        e.slab(mb,s0+.04,s1-.04,.15,.29,.075,.14,mtl,shade(accent,.64))
        mid=(s0+s1)*.5
        e.slab(mb,mid-.12,mid+.12,.73,.85,.075,.15,mtl,lin('#7C7565'))
        photo_panel(mb,e,s0+.12,s0+.52,1.48,2.03,.10,3)
    else:
        mid=(s0+s1)*.5
        e.slab(mb,mid+.43,mid+.49,1.07,1.30,.08,.18,mtl,lin('#A8AEA3'))
        photo_panel(mb,e,mid-.45,mid+.03,1.59,2.24,.092,4)
    # coloured portrait posters go between shops, not over main sign lettering.
    if kind!='door' and s1-s0>2.9:
        photo_panel(mb,e,s1-.36,s1-.09,1.91,2.29,.188,5+(int(s0)%3))

# Triangulated typography, physically on each sign board (no canvas impostor
# and no omission from the global generic-sign limit).
_letter_cache={}
def lettering(mb,e,s,z,text,width,height,depth,ink):
    key=text.upper()[:30]
    if key not in _letter_cache:
        cu=bpy.data.curves.new('HeroSignTmp','FONT');cu.body=key;cu.align_x='CENTER';cu.align_y='CENTER';cu.size=1;cu.resolution_u=1
        path='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
        if Path(path).exists():cu.font=bpy.data.fonts.load(path,check_existing=True)
        ob=bpy.data.objects.new('HeroSignTmp',cu);bpy.context.scene.collection.objects.link(ob)
        me=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        vs=[(v.co.x,v.co.y) for v in me.vertices]
        faces=[list(f.vertices) for f in me.polygons]
        w=max(v[0] for v in vs)-min(v[0] for v in vs);h=max(v[1] for v in vs)-min(v[1] for v in vs)
        # align exactly to the bounds (font metrics vary between glyphs)
        midx=(max(v[0] for v in vs)+min(v[0] for v in vs))/2;midz=(max(v[1] for v in vs)+min(v[1] for v in vs))/2
        _letter_cache[key]=([(x-midx,y-midz) for x,y in vs],faces,w,h)
        bpy.data.objects.remove(ob,do_unlink=True);bpy.data.curves.remove(cu);bpy.data.meshes.remove(me)
    vs,faces,w,h=_letter_cache[key];scale=min(width/max(w,.01),height/max(h,.01))
    points=[e.P(s+x*scale,z+y*scale,depth) for x,y in vs]
    for f in faces:mb.poly([points[i] for i in f],M('paint'),ink)

def sign(mb,e,s0,s1,z,h,bg,text):
    # Cover just the old sign's outer face, including any existing separately
    # exported lettering, so the new typography cannot z-fight it.
    ink=lin('#272C27') if max(bg[:3])>.60 else lin('#F3E8C9')
    e.slab(mb,s0,s1,z,z+h,.12,.155,M('paint'),bg)
    e.panel(mb,s0+.035,s1-.035,z+.035,z+.067,.156,M('paint'),ink)
    e.panel(mb,s0+.035,s1-.035,z+h-.067,z+h-.035,.156,M('paint'),ink)
    lettering(mb,e,(s0+s1)*.5,z+h*.50,text,s1-s0-.22,h*.62,.164,ink)

def shop_title(kind,original,named,edge,s):
    if named: return original   # preserve the already authored fictional POI names
    options={
        'open':['ALIMENTATION','ÉPICERIE','VENTE EN DÉTAIL','PRODUITS DU JOUR'],
        'vitrine':['GALERIE','MOBILE MONEY','BOUTIQUE','ACCESSOIRES'],
        'shutter':['QUINCAILLERIE','BOUTIQUE','PRÊT-À-PORTER','COSMÉTIQUES'],
        'door':['SERVICE','ATELIER','BUREAU','ACCUEIL'],
    }[kind]
    return options[(round(edge.a.x*10)+round(edge.a.y*10)+int(s*2))%len(options)]

"""Original, metre-scale street vehicles. Ground origin and +Y forward match the district."""
import math
import random

from mathutils import Vector
from core import MB, lin, mat, mix, shade
from vehicles import _rider, _shell

INK = lin('#252827')
TYRE = lin('#242322')
STEEL = lin('#9ba0a0')
LAMP = lin('#e8e2c3')
TAIL = lin('#a72c23')
AMBER = lin('#d78524')


def body_material():
    return mat('traffic_body', (1, 1, 1), rough=.51, metal=.05, vcol=True)


def window_material():
    m = mat('traffic_windows', (.045, .095, .12), rough=.24, alpha=.61)
    m.use_backface_culling = True
    return m


def tyre(mesh, x, y, radius, width, fine, hub=True):
    """Rounded shoulders, sidewalls and recessed wheel discs."""
    m = body_material()
    segments = (16 if width > .15 else 20) if fine else 10
    profile = [(-.5, .61), (-.5, .89), (-.33, 1), (.33, 1), (.5, .89), (.5, .61)]
    rings = [[(x + axis*width, y + math.cos(i*math.tau/segments)*radius*r,
               radius + math.sin(i*math.tau/segments)*radius*r)
              for i in range(segments)] for axis, r in profile]
    mesh.loft(rings, m, cap=False, colors=lambda row, _: shade(TYRE, 1.18 if row in (0, 4) else .83))
    if hub:
        mesh.cyl((x, y, radius), radius*.62, width*.91, m, STEEL, seg=segments, axis='x')
        s = 1 if x > 0 else -1
        face = x + s*width*.47
        mesh.cyl((face, y, radius), radius*.38, .013, m, INK, seg=8, axis='x')
        mesh.cyl((face + s*.013, y, radius), radius*.21, .018, m, STEEL, seg=8, axis='x')
        if fine:
            for i in range(5):
                a = i*math.tau/5
                mesh.poly([(face+s*.007, y+math.cos(a+t)*radius*r, radius+math.sin(a+t)*radius*r)
                           for t,r in ((-.18,.28),(-.15,.52),(.15,.52),(.18,.28))], m, INK)


def sill_body(mesh, stations, axles, radius, paint):
    """Build the shoulder and lower body with actual clearance over each tyre."""
    m = body_material()
    ys = {p[0] for p in stations}
    arch = radius + .035
    ys.update(y + arch*t for y in axles for t in (-1, -.83, -.52, 0, .52, .83, 1))
    rings = []
    for y in sorted(ys):
        if not stations[0][0] <= y <= stations[-1][0]:
            continue
        a, b = next((a,b) for a,b in zip(stations, stations[1:]) if a[0] <= y <= b[0])
        t = (y-a[0])/(b[0]-a[0])
        width, belt, hood = [v+(w-v)*t for v,w in zip(a[1:], b[1:])]
        distance = min(abs(y - axle) for axle in axles)
        cut = radius + math.sqrt(max(0, arch**2-distance**2)) if distance < arch - .00001 else .24
        rings.append((y, width, belt, hood, min(cut,belt-.018)))
    for a, b in zip(rings, rings[1:]):
        ya, wa, za, ha, la = a
        yb, wb, zb, hb, lb = b
        mesh.quad((-wa*.83,ya,ha), (wa*.83,ya,ha), (wb*.83,yb,hb), (-wb*.83,yb,hb), m, paint)
        for s in (-1,1):
            mesh.quad((s*wa*.83,ya,ha),(s*wa,ya,za),(s*wb,yb,zb),(s*wb*.83,yb,hb), m, shade(paint,.96))
            mesh.quad((s*wa,ya,za),(s*wa*.94,ya,la),(s*wb*.94,yb,lb),(s*wb,yb,zb), m,
                      colors=[paint, mix(paint,lin('#756149'),.2),mix(paint,lin('#756149'),.25),paint])
    for y,w,z,h,low in (rings[0],rings[-1]):
        mesh.poly([(-w*.94,y,low),(w*.94,y,low),(w,y,z),(w*.83,y,h),(-w*.83,y,h),(-w,y,z)], m,paint)


def quad_patch(mesh, points, u0, u1, v0, v1, material, color):
    a,b,c,d = map(Vector, points)
    lo, hi = a.lerp(b, u0), a.lerp(b, u1)
    top_lo, top_hi = d.lerp(c, u0), d.lerp(c, u1)
    mesh.quad(lo.lerp(top_lo,v0), hi.lerp(top_hi,v0), hi.lerp(top_hi,v1), lo.lerp(top_lo,v1), material, color)


def cabin(mesh, floor, roof, sections, paint, fine):
    """Trapezoidal greenhouse. Visible pillars and belt rails frame single-sided glazing."""
    m = body_material()
    pane = window_material() if fine else body_material()
    mesh.quad(*roof, m, shade(paint,1.04))
    for side in range(4):
        k = (side+1)%4
        points = (floor[side], floor[k], roof[k], roof[side])
        # Exterior-facing winding for the glass. Roof and floor rings run counter-clockwise.
        cols = sections if side in (1,3) else 1
        gap = .045 if cols > 1 else .055
        quad_patch(mesh,points,0,1,0,.1,m,paint)
        quad_patch(mesh,points,0,1,.93,1,m,paint)
        for i in range(cols):
            u,v = i/cols,(i+1)/cols
            quad_patch(mesh,points,u,u+gap,.1,.93,m,paint)
            quad_patch(mesh,points,v-gap,v,.1,.93,m,paint)
            quad_patch(mesh,points,u+gap,v-gap,.1,.93,pane,lin('#3b575c'))
    mesh.box((0,(floor[0][1]+floor[2][1])/2,floor[0][2]-.025),
             (abs(floor[0][0])*1.9,abs(floor[0][1]-floor[2][1])*.94,.04),body_material(),INK)


def ring(width, rear, front, z):
    return [(-width,rear,z),(width,rear,z),(width,front,z),(-width,front,z)]


def bumpers(mesh, width, front, rear, z, fine):
    m = body_material()
    for y, side in ((front,1),(rear,-1)):
        mesh.box((0,y,z-.19),(width*1.93,.105,.15),m,INK)
        mesh.box((0,y+side*.06,z-.15),(.39,.012,.095),m,lin('#e2deca'))
        for s in (-1,1):
            mesh.box((s*width*.70,y+side*.012,z+.04),(width*.42,.053,.13),m,LAMP if side>0 else TAIL)
            if fine:
                mesh.box((s*width*.89,y+side*.037,z+.035),(width*.089,.015,.11),m,AMBER)
    mesh.box((0,front+.037,z+.035),(width*.87,.036,.13),m,INK)
    if fine:
        for i in range(3):
            mesh.box((0,front+.061,z+.004+i*.035),(width*.78,.013,.008),m,STEEL)


def taxi_cap(mesh, z, fine):
    m = body_material()
    _shell(mesh,[(-.23,z,z+.05,z+.12,.26,.25,.19),(-.02,z,z+.05,z+.12,.27,.25,.19)],
           m,lambda _: lin('#f5df94'))
    # Straight strokes for TAXI, legible from both sides with no font mesh or texture.
    strokes = (
        (((0,1),(1,1)),((.5,1),(.5,0))),
        (((0,0),(.5,1)),((.5,1),(1,0)),((.23,.42),(.77,.42))),
        (((0,0),(1,1)),((0,1),(1,0))),
        (((.5,0),(.5,1)),),
    )
    if fine:
        for sign in (-1,1):
            y = -.018 if sign == -1 else -.232
            for i, letter in enumerate(strokes):
                for a,b in letter:
                    points = [Vector((sign*(-.16+i*.092+u*.068),y,z+.021+v*.071)) for u,v in (a,b)]
                    delta = (points[1]-points[0]).normalized()
                    n = Vector((delta.z,0,-delta.x))*.005
                    mesh.quad(points[0]+n,points[1]+n,points[1]-n,points[0]-n,m,INK)


def saloon(name, color, hatch, taxi, fine):
    mesh = MB(name)
    paint = lin(color)
    stations = [(-2.12,.73,.60,.77),(-1.95,.80,.71,.88 if hatch else .89),
                (-1.35,.84,.76,.96),(-.65,.85,.77,.94),(.8,.85,.75,.91),
                (1.42,.84,.68,.83),(1.98,.80,.60,.72),(2.14,.73,.57,.69)]
    axles = (-1.36,1.30)
    sill_body(mesh,stations,axles,.307,paint)
    cabin(mesh,ring(.728,-1.92 if hatch else -1.42,.90,.907),
          ring(.586,-1.60 if hatch else -.98,.17,1.43), 2, paint, fine)
    m = body_material()
    for s in (-1,1):
        for y in axles:
            tyre(mesh,s*.76,y,.307,.194,fine)
        mesh.box((s*.88,.68,.96),(.18,.16,.105),m,INK)
        if fine:
            for y in (-1.03,-.21,.64):
                mesh.box((s*.847,y,.60),(.012,.012,.29),m,shade(paint,.53))
            for y in (-.99,-.16):
                mesh.box((s*.859,y,.70),(.021,.116,.026),m,STEEL)
            mesh.box((s*.848,-.05,.47),(.026,1.60,.052),m,INK)
            if taxi:
                mesh.box((s*.857,-.63,.65),(.014,.57,.105),m,lin('#76592c'))
                for y in (-.83,-.66,-.49):
                    mesh.box((s*.867,y,.649),(.006,.078,.050),m,lin('#f1d580'))
    bumpers(mesh,.765,2.139,-2.119,.61,fine)
    if taxi:
        taxi_cap(mesh,1.429,fine)
    return mesh


def van(name, color, stripe, fine):
    mesh = MB(name)
    paint = lin(color)
    m = body_material()
    axles = (-1.53,1.49)
    sill_body(mesh,[(-2.34,.83,.94,1.02),(-2.18,.91,1.03,1.11),(1.48,.91,1.04,1.13),
                    (2.12,.88,.95,1.08),(2.35,.83,.82,.96)],axles,.34,paint)
    cabin(mesh,ring(.878,-2.27,2.20,1.06),ring(.804,-2.12,1.48,2.075),4,paint,fine)
    for s in (-1,1):
        for y in axles:
            tyre(mesh,s*.807,y,.34,.213,fine)
        mesh.box((s*.934,1.87,1.40),(.18,.16,.22),m,INK)
        mesh.box((s*.911,-.11,.94),(.012,4.0,.13),m,lin(stripe))
        if fine:
            mesh.box((s*.906,-.39,.79),(.012,1.23,.02),m,INK)
            mesh.box((s*.904,-.48,.99),(.03,.16,.041),m,STEEL)
    # Low rack and rolled cargo, kept inside the original roof-load envelope.
    mesh.box((0,-.52,2.11),(1.46,2.14,.07),m,INK)
    for y,z in ((-1.11,2.23),(-.32,2.21)):
        mesh.box((0,y,z),(1.21,.66,.23),m,lin('#63675a'),rot_z=.04*y)
    bumpers(mesh,.84,2.35,-2.34,.77,fine)
    return mesh


def lorry(name, color, fine):
    mesh = MB(name)
    paint = lin(color)
    m = body_material()
    sill_body(mesh,[(1.05,1.00,.97,1.39),(1.65,1.00,1.20,1.41),
                    (2.50,.99,1.18,1.39),(2.85,.94,1.12,1.34)],(2.07,),.43,paint)
    cabin(mesh,ring(.962,1.11,2.73,1.37),ring(.88,1.18,2.39,2.33),1,paint,fine)
    mesh.box((0,-.71,.66),(1.64,4.32,.22),m,INK)
    mesh.box((0,-.91,1.98),(2.18,3.98,1.79),m,lin('#c9c4af'))
    for s in (-1,1):
        for y in (2.07,-1.58):
            tyre(mesh,s*.88,y,.43,.265,fine)
        tyre(mesh,s*.62,-1.58,.43,.22,False,hub=False)
        mesh.box((s*1.07,2.55,1.82),(.17,.115,.26),m,INK)
        mesh.box((s*1.04,1.62,.65),(.15,.36,.065),m,STEEL)
        mesh.box((s*.942,-.12,.62),(.20,1.14,.35),m,lin('#635c51'))
        for y in (-2.52,-1.71,-.89,-.06,.77):
            mesh.box((s*1.097,y,1.98),(.024,.06,1.75),m,lin('#979584'))
    mesh.box((0,-2.909,1.98),(.04,.023,1.74),m,INK)
    mesh.box((0,-2.944,.81),(2.06,.085,.14),m,INK)
    for s in (-1,1):
        mesh.box((s*.91,-2.997,.82),(.23,.028,.088),m,TAIL)
    bumpers(mesh,.9,2.846,1.04,.97,fine)
    return mesh


def cab_occupants(name, kind):
    """Visible through the near LOD glass, with bent elbows and a reachable wheel."""
    mesh = MB(name)
    m = body_material()
    x, y, z = {'saloon':(-.37,.07,1.12), 'van':(-.42,1.29,1.70), 'lorry':(-.46,1.88,1.88)}[kind]
    skin = lin('#8a5439')
    shirt = lin({'saloon':'#749193','van':'#b59a72','lorry':'#859777'}[kind])
    mesh.box((x,y-.16,z-.18),(.43,.11,.44),m,lin('#514b42'),tilt_x=.13)
    mesh.sphere((x,y,z-.13),.18,m,shirt,seg=8,rings=4,scale=(1.03,.72,1.30))
    mesh.sphere((x,y+.035,z+.093),.104,m,skin,seg=10,rings=6,scale=(.83,.88,1.1))
    mesh.sphere((x,y+.015,z+.148),.093,m,lin('#231e1a'),seg=8,rings=4,scale=(.91,.90,.65))
    for side in (-1,1):
        shoulder = (x+side*.145,y+.015,z-.07)
        elbow = (x+side*.195,y+.13,z-.21)
        hand = (x+side*.123,y+.28,z-.13)
        mesh.tube([shoulder,elbow],.058,m,shirt,seg=6)
        mesh.tube([elbow,hand],.039,m,skin,seg=6)
        mesh.sphere(hand,.045,m,skin,seg=6,rings=3)
    for i in range(10):
        a,b = i*math.tau/10,(i+1)*math.tau/10
        mesh.tube([(x+.14*math.cos(t),y+.286+.063*math.sin(t),z-.15+.105*math.sin(t))
                   for t in (a,b)],.013,m,INK,seg=4)
    return mesh


def utility_bike(name, color, rider, passenger, seed, fine):
    mesh = MB(name)
    m = body_material()
    paint = lin(color)
    for axle in (-.65,.66):
        tyre(mesh,0,axle,.30,.087 if axle>0 else .108,fine,hub=False)
        mesh.cyl((0,axle,.30),.065,.128,m,STEEL,seg=10,axis='x')
        for i in range(8 if fine else 5):
            a = i*math.pi/(8 if fine else 5)
            dy,dz = math.cos(a)*.188,math.sin(a)*.188
            mesh.tube([(-.023,axle-dy,.30-dz),(.025,axle+dy,.30+dz)],.005,m,STEEL,seg=3)
        # Curved pressed-steel mudguard follows the tyre above its shoulder.
        for i in range(8):
            a,b = .34+i*.29,.34+(i+1)*.29
            pts = [(s*w,axle+math.cos(t)*r,.30+math.sin(t)*r)
                   for t,s,w,r in ((a,-1,.082,.313),(b,-1,.082,.313),
                                   (b,0,0,.341),(a,0,0,.341))]
            mesh.quad(*pts,m,paint)
            mesh.quad(pts[3],pts[2],(-pts[1][0],*pts[1][1:]),(-pts[0][0],*pts[0][1:]),m,paint)
    for s in (-1,1):
        mesh.tube([(s*.083,.66,.30),(s*.077,.46,.99)],.023,m,STEEL,seg=6)
        mesh.tube([(s*.085,-.65,.30),(s*.105,-.095,.405)],.027,m,INK,seg=5)
        mesh.tube([(s*.101,-.58,.34),(s*.12,-.43,.79)],.026,m,STEEL,seg=6)
        mesh.tube([(s*.066,.445,1.02),(s*.22,.41,1.07),(s*.36,.268,1.105)],.018,m,STEEL,seg=5)
        mesh.cyl((s*.365,.268,1.105),.024,.10,m,INK,seg=6,axis='x')
        mesh.tube([(s*.221,.39,1.07),(s*.345,.40,1.196)],.008,m,STEEL,seg=4)
        mesh.sphere((s*.352,.407,1.20),.047,m,INK,seg=8,rings=4,scale=(1,.43,.71))
        mesh.box((s*.133,-.28,.67),(.061,.34,.19),m,paint)
        for y in (.00,-.41):
            mesh.tube([(s*.10,y,.405),(s*.25,y,.405)],.018,m,INK,seg=4)
        mesh.tube([(s*.13,-.55,.83),(s*.13,-.88,.86),(0,-.925,.86)],.012,m,STEEL,seg=4)
    mesh.tube([(0,.46,.98),(0,.21,.38),(0,-.15,.38),(0,-.53,.76)],.032,m,INK,seg=6)
    mesh.box((0,.03,.465),(.24,.29,.21),m,STEEL)
    for i in range(4 if fine else 2):
        mesh.box((0,.125,.51+i*.036),(.245,.136,.021),m,INK)
    _shell(mesh,[(-.04,.76,.84,.92,.07,.095,.073),(.10,.74,.875,1.00,.115,.157,.111),
                 (.31,.77,.89,1.005,.117,.154,.105),(.442,.82,.87,.94,.055,.083,.05)],
           m,lambda p: shade(paint,1.06 if p.z>.89 else .79))
    _shell(mesh,[(-.72,.80,.86,.89,.103,.112,.087),(-.31,.80,.88,.90,.12,.128,.10),
                (-.014,.80,.875,.91,.086,.099,.076)],m,lambda _: INK)
    mesh.box((0,-.765,.843),(.26,.205,.04),m,INK)
    mesh.cyl((0,.531,.96),.105,.118,m,INK,seg=12,axis='y')
    mesh.cyl((0,.596,.96),.086,.024,m,LAMP,seg=12,axis='y')
    mesh.box((0,-.90,.73),(.16,.055,.09),m,TAIL)
    mesh.tube([(.079,.15,.43),(.16,.19,.28),(.18,-.18,.28),(.171,-.83,.37)],.037,m,STEEL,seg=8)
    if rider:
        rng = random.Random(seed)
        start = len(mesh.mats)
        _rider(mesh,rng,-.055,driver=True)
        if passenger:
            _rider(mesh,rng,-.495,driver=False)
        # Pack people into the same opaque material while preserving baked garment and skin colors.
        for face in mesh.bm.faces:
            if face.material_index < start:
                continue
            if mesh.mats[face.material_index].name == 'MAT_dark':
                for loop in face.loops:
                    loop[mesh.col] = INK
            face.material_index = mesh.mi(m)
    return mesh

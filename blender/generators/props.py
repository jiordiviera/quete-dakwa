"""Street furniture, commerce props, vegetation and blockout people. Templates have origin at ground level."""
import math, random
from mathutils import Vector
from core import MB, log, lin, shade, mix, n3
from materials import M
import people


def utility_pole(name):
    mb = MB(name)
    mb.cyl((0, 0, 4.5), 0.17, 9.0, M('concrete'), lin('#8E877B'), seg=8, r2=0.11)
    for z, w in ((8.75, 1.6), (8.2, 1.2)):
        mb.box((0, 0, z), (w, 0.08, 0.09), M('metal'), lin('#4A4038'))
        for x in (-w/2+0.08, -w/4, w/4, w/2-0.08):
            mb.cyl((x, 0, z+0.11), 0.035, 0.12, M('plastic'), lin('#2E5A46'), seg=6)
    mb.box((0.2, 0, 6.6), (0.28, 0.24, 0.4), M('metal'), lin('#8A8D8F'))
    mb.box((0, -0.17, 2.2), (0.3, 0.02, 0.4), M('paint'), lin('#D9D4C0'))     # faded poster
    return mb


def lamp_post(name):
    mb = MB(name)
    mb.cyl((0, 0, 3.8), 0.09, 7.6, M('metal'), lin('#6F7577'), seg=8, r2=0.06)
    mb.tube([(0, 0, 7.5), (0, 0.35, 7.95), (0, 1.2, 8.05)], 0.045, M('metal'), lin('#6F7577'), seg=6)
    mb.box((0, 1.4, 8.02), (0.24, 0.55, 0.13), M('metal'), lin('#54595B'))
    mb.box((0, 1.4, 7.94), (0.17, 0.4, 0.03), M('lamp_front'))
    mb.cyl((0, 0, 0.25), 0.15, 0.5, M('concrete'), lin('#847E73'), seg=8)
    return mb


def parasol(name, c1, c2):
    mb = MB(name); n = 8; top = Vector((0, 0, 2.45))
    mb.cyl((0, 0, 1.2), 0.028, 2.4, M('metal'), lin('#8C8F91'), seg=6)
    for i in range(n):
        a, b = 2*math.pi*i/n, 2*math.pi*(i+1)/n
        p, q = Vector((math.cos(a)*1.15, math.sin(a)*1.15, 2.05)), Vector((math.cos(b)*1.15, math.sin(b)*1.15, 2.05))
        c = lin(c1 if i % 2 else c2)
        mb.poly([p, q, top], M('cloth'), c)
        mb.quad(p + Vector((0, 0, -0.16)), q + Vector((0, 0, -0.16)), q, p, M('cloth'), c)
    mb.cyl((0, 0, 0.05), 0.24, 0.1, M('concrete'), lin('#77726A'), seg=10)
    return mb


def chair(name, color):
    mb = MB(name); c = lin(color)
    mb.box((0, 0, 0.45), (0.45, 0.44, 0.05), M('plastic'), c)
    for sx in (-0.19, 0.19):
        for sy in (-0.18, 0.18):
            mb.tube([(sx*1.12, sy*1.12, 0), (sx, sy, 0.45)], 0.022, M('plastic'), c, seg=4)
        mb.tube([(sx, -0.19, 0.45), (sx, -0.27, 0.86)], 0.022, M('plastic'), c, seg=4)
        mb.tube([(sx*1.15, -0.2, 0.66), (sx*1.15, 0.2, 0.66), (sx, 0.19, 0.45)], 0.022, M('plastic'), c, seg=4)
    for z in (0.66, 0.8):
        mb.box((0, -0.25 if z < 0.7 else -0.265, z), (0.42, 0.03, 0.1), M('plastic'), c)
    return mb


def table(name, color):
    mb = MB(name); c = lin(color)
    mb.cyl((0, 0, 0.72), 0.45, 0.04, M('plastic'), c, seg=12)
    for sx in (-0.25, 0.25):
        for sy in (-0.25, 0.25):
            mb.tube([(sx*1.2, sy*1.2, 0), (sx, sy, 0.71)], 0.022, M('plastic'), c, seg=4)
    for x, y in ((0.14, 0.1), (-0.12, -0.06)):
        mb.cyl((x, y, 0.86), 0.035, 0.24, M('plastic'), lin('#4A2A10'), seg=6)
    return mb


def stall(name, kind, seed):
    """Vendor table with produce or goods."""
    mb = MB(name); r = random.Random(seed)
    mb.box((0, 0, 0.72), (1.7, 0.9, 0.06), M('bark'), lin('#8B6A45'))
    for sx in (-0.78, 0.78):
        for sy in (-0.38, 0.38): mb.box((sx, sy, 0.35), (0.07, 0.07, 0.7), M('bark'), lin('#6E5236'))
    def pile(cx, cy, color, rad, n):
        mb.box((cx, cy, 0.79), (0.48, 0.38, 0.08), M('bark'), lin('#A8844F'))
        for i in range(n):
            x, y = r.uniform(-0.17, 0.17), r.uniform(-0.13, 0.13)
            z = 0.84 + rad + max(0, 0.12 - (abs(x)+abs(y))*0.4)*r.random()*1.6
            mb.sphere((cx+x, cy+y, z), rad, M('plastic'), shade(lin(color), r.uniform(0.8, 1.15)), seg=6, rings=4)
    if kind == 'fruit':
        for i, (col, rad) in enumerate((('#E67E22', 0.05), ('#C0392B', 0.04), ('#7FA03A', 0.055))):
            pile(-0.55+i*0.55, 0.12, col, rad, 22)
        for i in range(12):   # plums (safou)
            mb.sphere((r.uniform(-0.7, 0.7), r.uniform(-0.33, -0.16), 0.79), 0.035, M('plastic'), lin('#3B2A52'), seg=6, rings=4, scale=(1.6, 1, 1))
    elif kind == 'plantain':
        for i in range(26):
            x, y, a = r.uniform(-0.65, 0.65), r.uniform(-0.25, 0.3), r.uniform(-0.6, 0.6)
            c = lin(r.choice(['#8FA032', '#B9B23A', '#6F8A2C', '#D9B33A']))
            p = Vector((x, y, 0.8 + r.random()*0.1)); d = Vector((math.cos(a), math.sin(a), 0))*0.14
            mb.tube([p-d, p+Vector((0, 0, 0.035)), p+d], 0.028, M('plastic'), c, seg=5)
    elif kind == 'brazier':      # braised plantain / roasted maize
        mb.box((0, 0, 0.84), (1.2, 0.6, 0.18), M('metal'), lin('#2E2A27'))
        mb.box((0, 0, 0.93), (1.1, 0.5, 0.02), M('dark'))
        for i in range(8):
            x = -0.45+i*0.13
            mb.tube([(x, -0.18, 0.97), (x+0.02, 0.18, 0.97)], 0.032, M('plastic'), lin('#B9822E' if i % 2 else '#E3C04A'), seg=6)
    else:                        # small goods: phone accessories, soap, cigarettes
        for i in range(48):
            x, y = -0.75+(i % 12)*0.13, -0.3+(i//12)*0.19
            mb.box((x, y, 0.81), (0.09, 0.13, r.uniform(0.04, 0.14)), M('plastic'),
                   lin(r.choice(['#C0392B', '#E8B92E', '#2E7D4F', '#2F5C8F', '#E6E1D3', '#111111'])))
    return mb


def kiosk(name, color, roofcol):
    mb = MB(name); c = lin(color)
    mb.box((0, -0.3, 1.15), (2.2, 1.2, 2.3), M('wall'), c)
    mb.box((0, 0.33, 1.55), (1.7, 0.06, 0.9), M('dark'))
    mb.box((0, 0.45, 1.05), (1.9, 0.35, 0.07), M('bark'), lin('#7A5A3A'))
    for i in range(12):
        mb.box((-0.7+i*0.127, 0.37, 1.8), (0.09, 0.08, 0.2 + 0.08*(i % 3)), M('plastic'), lin(['#C0392B', '#E8B92E', '#2E7D4F', '#E6E1D3'][i % 4]))
    mb.box((0, -0.05, 2.45), (2.6, 2.0, 0.07), M('roof_tole'), lin(roofcol), tilt_x=-0.12)
    for sx in (-1.15, 1.15): mb.box((sx, 0.75, 1.15), (0.08, 0.08, 2.3), M('bark'), lin('#6E5236'))
    return mb


def bin_(name, color):
    mb = MB(name)
    mb.cyl((0, 0, 0.5), 0.27, 1.0, M('plastic'), lin(color), seg=10, r2=0.34)
    mb.cyl((0, 0, 1.04), 0.36, 0.08, M('plastic'), shade(lin(color), 0.7), seg=10)
    return mb


def rubbish(name, seed):
    mb = MB(name); r = random.Random(seed)
    for i in range(9):
        mb.sphere((r.uniform(-0.6, 0.6), r.uniform(-0.4, 0.4), r.uniform(0.1, 0.25)), r.uniform(0.15, 0.3), M('plastic'),
                  lin(r.choice(['#141416', '#141416', '#2F5C8F', '#8C8C86', '#9A7B52'])), seg=7, rings=4, scale=(1, 1, 0.75))
    return mb


def generator(name, color):
    mb = MB(name)
    mb.box((0, 0, 0.38), (0.75, 0.48, 0.42), M('paint'), lin(color))
    mb.box((0.12, 0.25, 0.36), (0.3, 0.02, 0.24), M('dark'))
    for x in (-0.4, 0.4):
        for y in (-0.27, 0.27): mb.tube([(x, y, 0.05), (x, y, 0.66)], 0.018, M('metal'), lin('#222222'), seg=4)
        mb.tube([(x, -0.27, 0.66), (x, 0.27, 0.66)], 0.018, M('metal'), lin('#222222'), seg=4)
    mb.cyl((-0.15, 0, 0.66), 0.16, 0.12, M('paint'), lin(color), seg=8)
    return mb


def jerrycans(name, seed):
    mb = MB(name); r = random.Random(seed)
    for i in range(6):
        x, y, z = -0.6+(i % 3)*0.3 + (0.15 if i > 2 else 0), 0.0, 0.22 + (0.44 if i > 2 else 0)
        c = shade(lin('#E3B21E'), r.uniform(0.8, 1.1))
        mb.box((x, y, z), (0.26, 0.19, 0.38), M('plastic'), c)
        mb.box((x, y, z+0.22), (0.18, 0.05, 0.05), M('plastic'), c)
        mb.cyl((x+0.09, y, z+0.22), 0.03, 0.07, M('plastic'), lin('#B03A2E'), seg=6)
    return mb


def crates(name, seed):
    mb = MB(name); r = random.Random(seed)
    for i in range(7):
        x, y, z = (i % 3)*0.44 - 0.44, (i//6)*0.3, 0.14 + (i//3)*0.29
        c = lin(r.choice(['#B03A2E', '#E8B92E', '#2F5C8F', '#2E7D4F']))
        for dz in (-0.1, 0.0, 0.1): mb.box((x, y, z+dz), (0.4, 0.3, 0.06), M('plastic'), c)
        for dx in (-0.18, 0.18):
            for dy in (-0.13, 0.13): mb.box((x+dx, y+dy, z), (0.04, 0.04, 0.28), M('plastic'), c)
    return mb


def barrier(name):
    mb = MB(name)
    for i in range(6):
        mb.box((-0.75+i*0.3, 0, 0.82), (0.3, 0.06, 0.2), M('plastic'), lin('#C0261B' if i % 2 else '#EDEADF'))
    for x in (-0.8, 0.8):
        mb.box((x, 0, 0.46), (0.07, 0.07, 0.92), M('metal'), lin('#55585A'))
        mb.box((x, 0, 0.03), (0.1, 0.55, 0.06), M('metal'), lin('#3A3A3C'))
    return mb


def cone(name):
    mb = MB(name)
    mb.box((0, 0, 0.03), (0.38, 0.38, 0.06), M('rubber'))
    for z, r0, r1, c in ((0.06, 0.15, 0.11, '#D9531E'), (0.26, 0.11, 0.075, '#EDEADF'), (0.46, 0.075, 0.025, '#D9531E')):
        mb.cyl((0, 0, z+0.1), r0, 0.2, M('plastic'), lin(c), seg=10, r2=r1, caps=False)
    return mb


def heap(name, color, seed):
    mb = MB(name); r = random.Random(seed); n = 14
    base = [Vector((math.cos(2*math.pi*i/n)*r.uniform(1.0, 1.5), math.sin(2*math.pi*i/n)*r.uniform(0.8, 1.2), 0)) for i in range(n)]
    mid = [Vector((p.x*0.55, p.y*0.55, r.uniform(0.3, 0.5))) for p in base]
    for i in range(n):
        j = (i+1) % n
        mb.quad(base[i], base[j], mid[j], mid[i], M('ground'), shade(lin(color), r.uniform(0.85, 1.1)))
        mb.poly([mid[i], mid[j], Vector((0, 0, 0.75))], M('ground'), shade(lin(color), r.uniform(0.85, 1.1)))
    return mb


# ------------------------------------------------------------------ vegetation
def _leaf_colour(r, base='#3F6B2E'):
    return shade(lin(base), r.uniform(0.7, 1.45))


def palm(name, height, seed):
    mb = MB(name); r = random.Random(seed)
    lean = Vector((r.uniform(-0.6, 0.6), r.uniform(-0.6, 0.6), 0))
    pts = [Vector((0, 0, 0)) + lean*(t*t) + Vector((0, 0, height*t)) for t in [i/7 for i in range(8)]]
    for i in range(7):
        a, b = pts[i], pts[i+1]; rr = 0.22 - 0.011*i
        mb.tube([a, a.lerp(b, 0.82)], rr, M('bark'), lin('#7B6A52'), seg=8)
        mb.tube([a.lerp(b, 0.80), b], rr*1.13, M('bark'), lin('#5F4F3C'), seg=8)
    top = pts[-1]
    mb.sphere(top + Vector((0, 0, 0.15)), 0.32, M('foliage'), lin('#4F6B2C'), scale=(1, 1, 1.4))
    for k in range(13):
        a = 2*math.pi*k/13 + r.uniform(-0.2, 0.2); L = r.uniform(2.4, 3.4); lift = r.uniform(0.2, 1.3)
        d = Vector((math.cos(a), math.sin(a), 0)); side = Vector((-d.y, d.x, 0))
        col = _leaf_colour(r)
        spine = [top + d*L*t + Vector((0, 0, lift*math.sin(t*math.pi*0.75)*1.3 - 1.5*t*t + 0.3)) for t in [i/8 for i in range(9)]]
        mb.tube(spine, 0.025, M('foliage'), lin('#6B7A35'), seg=3)
        for i in range(1, 8):           # separate leaflets give the ragged palm silhouette
            p = spine[i]; w = 0.75*math.sin(math.pi*(i+0.4)/9)
            fwd = (spine[i+1] - spine[i-1]).normalized()
            for s in (-1, 1):
                tip = p + side*s*w + fwd*0.45 + Vector((0, 0, -0.3*w))
                mb.poly([p, p + fwd*0.3, tip], M('foliage'), shade(col, r.uniform(0.85, 1.15)))
    return mb


def tree(name, height, spread, seed, leaf='#3C6B2C'):
    """Tropical broadleaf (mango/terminalia-like): branching trunk and leaf-card canopy."""
    mb = MB(name); r = random.Random(seed)
    th = height*0.45
    mb.cyl((0, 0, th/2), 0.2, th, M('bark'), lin('#5E4B38'), seg=8, r2=0.14)
    centres = []
    for k in range(6):
        a = 2*math.pi*k/6 + r.uniform(-0.4, 0.4); d = r.uniform(0.3, 0.85)*spread/2
        c = Vector((math.cos(a)*d, math.sin(a)*d, th + r.uniform(0.2, height*0.42)))
        mb.tube([(0, 0, th-0.2), c.lerp(Vector((0, 0, th)), 0.45) + Vector((0, 0, 0.3)), c], 0.07, M('bark'), lin('#5E4B38'), seg=5)
        centres.append(c)
    centres.append(Vector((0, 0, height*0.86)))
    for c in centres:
        rad = spread*r.uniform(0.24, 0.34)
        tone = r.uniform(0.75, 1.25)
        for i in range(150):
            u, v = r.uniform(0, 2*math.pi), r.uniform(-1, 1); rr = rad*(r.random()**0.35)
            s = math.sqrt(1-v*v)
            p = c + Vector((math.cos(u)*s*rr, math.sin(u)*s*rr, v*rr*0.65))
            a = r.uniform(0, 2*math.pi); t = Vector((math.cos(a), math.sin(a), r.uniform(-0.6, 0.6))).normalized()
            q = t.cross(Vector((0, 0, 1))).normalized()
            L = r.uniform(0.22, 0.4)
            light = 0.75 + 0.45*max(0.0, (p.z - c.z)/max(rad, 0.1))
            mb.quad(p - t*L, p + q*L*0.5, p + t*L, p - q*L*0.5, M('foliage'), shade(lin(leaf), tone*light*r.uniform(0.85, 1.15)))
    return mb


def shrub(name, seed):
    mb = MB(name); r = random.Random(seed)
    for i in range(130):
        p = Vector((r.gauss(0, 0.3), r.gauss(0, 0.3), abs(r.gauss(0.3, 0.22))))
        a = r.uniform(0, 6.28); t = Vector((math.cos(a), math.sin(a), r.uniform(-0.3, 0.9))).normalized()
        q = t.cross(Vector((0, 0, 1))).normalized()
        mb.quad(p - t*0.14, p + q*0.07, p + t*0.14, p - q*0.07, M('foliage'), _leaf_colour(r, '#4A7030'))
    return mb


def grass_tuft(name, seed):
    mb = MB(name); r = random.Random(seed)
    for i in range(28):
        x, y = r.gauss(0, 0.16), r.gauss(0, 0.16); h = r.uniform(0.18, 0.5)
        mb.poly([(x-0.02, y, 0), (x+0.02, y, 0), (x+r.uniform(-0.15, 0.15), y+r.uniform(-0.15, 0.15), h)], M('foliage'), _leaf_colour(r, '#6D7F32'))
    return mb


# ------------------------------------------------------------------ characters (anatomy in people.py)
def person(name, seed, pose='stand'):
    mb = MB(name)
    r, L, J = people.build(mb, seed, pose)
    if pose == 'carry':            # head tray of fruit, carried with one hand
        head = J['head'] + Vector((0, 0, 0.17))
        mb.cyl(head + Vector((0, 0, 0.04)), 0.27, 0.08, M('metal'), lin('#B9BDBF'), seg=16, r2=0.36)
        for i in range(22):
            a, d = r.uniform(0, 2*math.pi), 0.25*math.sqrt(r.random())
            mb.sphere(head + Vector((math.cos(a)*d, math.sin(a)*d, 0.10 + r.random()*0.05 + (0.25-d)*0.2)), 0.058, M('plastic'),
                      lin(r.choice(['#E67E22', '#8FA032', '#D9B33A', '#C0392B'])), seg=7, rings=5)
    return mb


def build_templates(lib):
    out = {}
    def make(mb, cat, smooth=False):
        ob = mb.finish(lib, props={'asset_category': cat, 'license': 'project_owned'}, smooth=smooth or cat.startswith('person'), remove_doubles=cat.startswith('person'))
        out.setdefault(cat, []).append(ob.data)
    make(utility_pole('PROP_pole'), 'pole'); make(lamp_post('PROP_lamp'), 'lamp')
    for i, (a, b) in enumerate((('#C0261B', '#EDEADF'), ('#E8B92E', '#315A43'), ('#2F5C8F', '#EDEADF'), ('#E8721E', '#E8721E'), ('#E8B92E', '#E8B92E'))):
        make(parasol(f'PROP_parasol_{i}', a, b), 'parasol')
    for i, c in enumerate(('#E9E7DF', '#B03A2E', '#2F5C8F', '#2E7D4F')):
        make(chair(f'PROP_chair_{i}', c), 'chair')
    make(table('PROP_table_0', '#E9E7DF'), 'table'); make(table('PROP_table_1', '#B03A2E'), 'table')
    for i, k in enumerate(('fruit', 'fruit', 'plantain', 'brazier', 'goods', 'goods')):
        make(stall(f'PROP_stall_{k}_{i}', k, i+1), 'stall')
    for i, (c, rc) in enumerate((('#E8B92E', '#86432F'), ('#315A43', '#8C9296'), ('#C96E43', '#7B8084'), ('#2F5C8F', '#9A6247'))):
        make(kiosk(f'PROP_kiosk_{i}', c, rc), 'kiosk')
    make(bin_('PROP_bin_0', '#2E6B3A'), 'bin'); make(bin_('PROP_bin_1', '#2F5C8F'), 'bin')
    for i in range(2): make(rubbish(f'PROP_rubbish_{i}', i+7), 'rubbish')
    make(generator('PROP_generator_0', '#B8321F'), 'generator'); make(generator('PROP_generator_1', '#D9A51E'), 'generator')
    make(jerrycans('PROP_jerrycans', 3), 'jerrycans'); make(crates('PROP_crates', 4), 'crates')
    make(barrier('PROP_barrier'), 'barrier'); make(cone('PROP_cone'), 'cone')
    make(heap('PROP_heap_sand', '#B89060', 1), 'heap'); make(heap('PROP_heap_gravel', '#77736C', 2), 'heap')
    for i, h in enumerate((6.5, 8.5, 10.5)): make(palm(f'VEG_palm_{i}', h, i+1), 'palm')
    make(tree('VEG_tree_0', 7.5, 6.5, 11), 'tree'); make(tree('VEG_tree_1', 6.0, 5.0, 12, '#4B7A2E'), 'tree'); make(tree('VEG_tree_2', 9.0, 8.0, 13, '#315A43'), 'tree')
    for i in range(3): make(shrub(f'VEG_shrub_{i}', i+21), 'shrub')
    for i in range(2): make(grass_tuft(f'VEG_grass_{i}', i+31), 'grass')
    for i in range(24): make(person(f'CHR_stand_{i:02d}', 100+i, 'stand'), 'person_stand')
    for i in range(16): make(person(f'CHR_walk_{i:02d}', 200+i, 'walk'), 'person_walk')
    for i in range(9): make(person(f'CHR_sit_{i:02d}', 300+i, 'sit'), 'person_sit')
    for i in range(6): make(person(f'CHR_carry_{i:02d}', 400+i, 'carry'), 'person_carry')
    log(f"prop/vegetation/people templates {sum(len(v) for v in out.values())}")
    return out

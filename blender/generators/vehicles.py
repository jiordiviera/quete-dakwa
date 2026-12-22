"""Vehicle templates (real-world scale, forward = +Y, origin on the ground at centre). No brands or logos."""
import math, random
from mathutils import Vector
from core import MB, log, lin, shade, mix, n3
from materials import M
import people


def _wheel(mb, x, y, r, w, hub=True):
    """Lathe-profile tyre around the X axis."""
    prof = [(r*0.62, -w/2), (r*0.90, -w/2), (r, -w*0.32), (r, w*0.32), (r*0.90, w/2), (r*0.62, w/2)]
    seg = 16
    rings = [[Vector((x+t, y+math.cos(2*math.pi*i/seg)*rr, r+math.sin(2*math.pi*i/seg)*rr)) for i in range(seg)] for rr, t in prof]
    mb.loft(rings, M('rubber'), cap=False)
    if hub:
        mb.cyl((x, y, r), r*0.62, w*0.82, M('chrome'), seg=12, axis='x')
        side = 1 if x > 0 else -1
        mb.cyl((x + side*w*0.43, y, r), r*0.2, 0.04, M('dark'), seg=8, axis='x')


def _shell(mb, stations, m, color_fn, top_mat=None):
    """Loft car body: station = (y, z_bot, z_mid, z_top, hw_bot, hw_mid, hw_top). color_fn(z)->rgba."""
    rings = [[Vector((-hb, y, zb)), Vector((hb, y, zb)), Vector((hm, y, zm)), Vector((ht, y, zt)), Vector((-ht, y, zt)), Vector((-hm, y, zm))]
             for y, zb, zm, zt, hb, hm, ht in stations]
    for i in range(len(rings)-1):
        for k in range(6):
            a, b, c, d = rings[i][k], rings[i][(k+1) % 6], rings[i+1][(k+1) % 6], rings[i+1][k]
            mm = top_mat(i, k) if top_mat else None
            mb.quad(a, b, c, d, mm or m, colors=[color_fn(v) for v in (a, b, c, d)])
    for ring, rev in ((rings[0], False), (rings[-1], True)):
        pts = ring[::-1] if rev else ring
        mb.poly(pts, m, colors=[color_fn(v) for v in pts])


def _painter(base, dirt, seed, rust=0.0):
    b = lin(base); dust = lin('#8F6B48'); rc = lin('#6E3A1E')
    def f(v):
        c = b
        low = max(0.0, min(1.0, (0.75 - v.z)/0.5))
        c = mix(c, dust, dirt*low + dirt*0.35*max(0.0, n3(v.x+seed, v.y, v.z, 1.7)))
        if rust: c = mix(c, rc, rust*max(0.0, n3(v.x-seed, v.y*1.3, v.z*2, 2.3) - 0.15)*2)
        return c
    return f


def _lights_and_trim(mb, hw, yf, yr, z):
    for sx in (-1, 1):
        mb.box((sx*(hw-0.22), yf-0.005, z), (0.32, 0.05, 0.14), M('lamp_front'))
        mb.box((sx*(hw-0.2), yr+0.005, z+0.05), (0.28, 0.05, 0.18), M('lamp_rear'))
    mb.box((0, yf-0.0, z), (0.62, 0.04, 0.14), M('dark'))
    for y in (yf, yr):
        mb.box((0, y, z-0.28), (hw*1.96, 0.16, 0.16), M('plastic'), lin('#2C2D2F'))
    mb.box((0, yr-0.09, z-0.16), (0.46, 0.02, 0.11), M('paint'), lin('#E9E9E2'))     # blank plate
    mb.box((0, yf+0.09, z-0.28), (0.46, 0.02, 0.11), M('paint'), lin('#E9E9E2'))


def sedan(name, color, state='used', taxi=False, hatch=False, seed=1):
    """4.35 x 1.69 x 1.42 m compact saloon (typical Douala taxi silhouette)."""
    mb = MB(name)
    dirt, rust = {'clean': (0.08, 0.0), 'used': (0.45, 0.25), 'old': (0.75, 0.9)}[state]
    paint = M('car_gloss' if state == 'clean' else 'car_worn')
    col = _painter(color, dirt, seed, rust)
    body = [(-2.16, .42, .66, .80, .70, .76, .68), (-2.06, .30, .70, .97, .76, .83, .74), (-1.35, .27, .72, 1.00, .80, .845, .77),
            (-0.6, .26, .72, .96, .80, .85, .78), (0.75, .26, .70, .95, .80, .85, .77), (1.25, .27, .66, .88, .80, .84, .72),
            (1.95, .30, .60, .78, .76, .82, .66), (2.17, .42, .55, .70, .68, .74, .58)]
    _shell(mb, body, paint, col)
    rear = -1.9 if hatch else -1.42
    cab = [(rear, .94, .97, .99, .74, .76, .72), (rear+(0.18 if hatch else 0.42), .94, 1.18, 1.38, .75, .70, .57),
           (-0.45, .93, 1.20, 1.43, .76, .71, .59), (0.25, .93, 1.19, 1.41, .76, .71, .58), (0.90, .92, .95, .97, .74, .76, .72)]
    def cab_mat(i, k):
        if k in (1, 5, 2, 4): return M('glass')                       # side windows
        if k == 3: return M('glass') if i in (0, 3) else None         # rear window / roof / windscreen
        return None
    _shell(mb, cab, paint, col, top_mat=cab_mat)
    for y0, y1, z0, z1 in ((0.27, 0.90, 1.43, 0.97), (-0.48, -0.42, 1.44, 0.97), (rear+(0.2 if hatch else 0.42), rear, 1.40, 0.99)):
        for sx in (-1, 1):      # A / B / C pillars
            mb.tube([(sx*0.595, y0, z0-0.02), (sx*0.757, y1, z1)], 0.035, paint, col(Vector((0, 0, 1.2))), seg=4)
    for sx in (-1, 1):
        mb.tube([(sx*0.595, rear+(0.2 if hatch else 0.42), 1.39), (sx*0.605, -0.45, 1.43), (sx*0.595, 0.27, 1.41)], 0.03, paint, col(Vector((0, 0, 1.3))))
        mb.box((sx*0.89, 0.78, 1.02), (0.17, 0.1, 0.11), M('plastic'), lin('#222325'))      # mirrors
        for y in (-1.02, -0.02, 0.88):     # door seams
            mb.box((sx*0.851, y, 0.66), (0.008, 0.012, 0.52), M('dark'))
        for y in (-0.8, 0.12):
            mb.box((sx*0.858, y, 0.8), (0.02, 0.15, 0.035), M('chrome'))
        mb.box((sx*0.853, -0.05, 0.52), (0.015, 2.0, 0.06), M('plastic'), lin('#1C1D1F'))     # side moulding
        for y in (-1.38, 1.38):
            mb.cyl((sx*0.80, y, 0.33), 0.40, 0.12, M('dark'), seg=16, axis='x')      # wheel arch
            _wheel(mb, sx*0.775, y, 0.31, 0.21)
    _lights_and_trim(mb, 0.78, 2.17, -2.16, 0.66)
    if taxi:
        mb.box((0, -0.1, 1.50), (0.52, 0.2, 0.13), M('paint'), lin('#F2EFE3'))
        mb.box((0, 0.005, 1.50), (0.36, 0.012, 0.07), M('dark'))
        if seed % 2:       # roof rack with load
            for y in (-0.65, -0.3):
                mb.box((0, y, 1.47), (1.2, 0.05, 0.05), M('metal'), lin('#444444'))
    return mb


def minibus(name, color, stripe, seed=3):
    mb = MB(name); col = _painter(color, 0.5, seed, 0.25); paint = M('car_worn')
    body = [(-2.35, .45, 1.0, 1.95, .82, .86, .78), (-2.25, .33, 1.15, 2.12, .88, .90, .80), (1.35, .33, 1.15, 2.12, .88, .90, .80),
            (1.95, .34, 1.15, 1.72, .87, .89, .76), (2.33, .36, .80, 1.15, .84, .87, .78), (2.42, .46, .7, .98, .76, .80, .70)]
    _shell(mb, body, paint, col, top_mat=lambda i, k: M('glass') if (k == 3 and i == 3) else None)
    for sx in (-1, 1):
        for y in (-1.75, -0.85, 0.05, 0.95):
            mb.box((sx*0.875, y, 1.5), (0.035, 0.78, 0.55), M('glass'))
        mb.box((sx*0.895, -0.3, 1.02), (0.012, 4.0, 0.16), M('paint'), lin(stripe))
        mb.box((sx*0.96, 1.85, 1.35), (0.12, 0.08, 0.24), M('plastic'), lin('#222325'))
        for y in (-1.5, 1.6):
            mb.cyl((sx*0.84, y, 0.36), 0.42, 0.12, M('dark'), seg=14, axis='x'); _wheel(mb, sx*0.80, y, 0.34, 0.22)
    _lights_and_trim(mb, 0.84, 2.42, -2.35, 0.75)
    for i in range(3):      # roof luggage under tarpaulin
        mb.box((0, -1.5+i*0.85, 2.27), (1.35, 0.7, 0.28), M('cloth'), lin(['#2F5C8F', '#6D5A3F', '#3C4A3E'][i]), rot_z=0.04*(i-1))
    return mb


def truck(name, cab_color, seed=5):
    mb = MB(name); col = _painter(cab_color, 0.55, seed, 0.35)
    _shell(mb, [(1.2, .7, 1.4, 2.35, .98, 1.0, .92), (2.55, .65, 1.4, 2.3, .98, 1.0, .9), (2.85, .7, 1.2, 1.65, .95, .98, .88)],
           M('car_worn'), col, top_mat=lambda i, k: M('glass') if (k == 3 and i == 1) else None)
    for sx in (-1, 1):
        mb.box((sx*0.985, 2.05, 1.85), (0.03, 0.75, 0.55), M('glass'))
        mb.box((sx*1.1, 2.75, 1.8), (0.1, 0.07, 0.3), M('plastic'), lin('#222325'))
        for y, dual in ((2.05, False), (-1.6, True)):
            _wheel(mb, sx*0.90, y, 0.45, 0.28)
            if dual: _wheel(mb, sx*0.66, y, 0.45, 0.2, hub=False)
        mb.box((sx*0.45, -0.35, 0.72), (0.12, 4.3, 0.18), M('metal'), lin('#2B2B2D'))
    mb.box((0, -0.95, 1.95), (2.2, 3.9, 1.9), M('paint'), lin('#D9D5C8'))
    for y in (-2.5, -1.7, -0.9, -0.1, 0.7):
        for sx in (-1, 1): mb.box((sx*1.105, y, 1.95), (0.02, 0.07, 1.85), M('metal'), lin('#9C9A92'))
    mb.box((0, -2.91, 1.95), (0.04, 0.02, 1.8), M('dark'))
    _lights_and_trim(mb, 0.95, 2.86, -2.9, 1.0)
    return mb


def motorcycle(name, color, rider=True, passenger=False, seed=0, taxi=True):
    """125 cc utility motorcycle (benskin): 1.95 m long, long flat seat, rear rack."""
    mb = MB(name); r = random.Random(seed)
    paint = lin(color); frame = lin('#222325')
    for y in (-0.65, 0.66):
        _wheel(mb, 0.0, y, 0.30, 0.10, hub=False)
        mb.cyl((0, y, 0.30), 0.07, 0.13, M('chrome'), seg=10, axis='x')
        for i in range(6):
            a = math.pi*i/6; dy, dz = math.cos(a)*0.2, math.sin(a)*0.2
            mb.tube([(0, y-dy, 0.30-dz), (0, y+dy, 0.30+dz)], 0.006, M('chrome'), (1, 1, 1, 1), seg=3)
    for sx in (-1, 1):
        mb.tube([(sx*0.09, 0.66, 0.30), (sx*0.09, 0.44, 0.98)], 0.028, M('chrome'), (1, 1, 1, 1), seg=6)        # fork
        mb.tube([(sx*0.11, -0.65, 0.30), (sx*0.09, -0.1, 0.40)], 0.025, M('metal'), frame, seg=5)              # swingarm
        mb.tube([(sx*0.10, -0.62, 0.34), (sx*0.10, -0.50, 0.76)], 0.022, M('chrome'), (1, 1, 1, 1), seg=5)      # shocks
        mb.tube([(sx*0.08, 0.44, 0.98), (sx*0.24, 0.38, 1.06), (sx*0.37, 0.35, 1.06)], 0.017, M('metal'), frame, seg=5)
        mb.cyl((sx*0.38, 0.35, 1.06), 0.026, 0.1, M('rubber'), seg=6, axis='x')
        mb.sphere((sx*0.3, 0.42, 1.2), 0.05, M('chrome'), seg=6, rings=4, scale=(1.2, 0.4, 0.8))
        mb.tube([(sx*0.26, 0.40, 1.07), (sx*0.3, 0.42, 1.2)], 0.008, M('metal'), frame, seg=3)
        mb.box((sx*0.13, -0.28, 0.62), (0.05, 0.44, 0.17), M('car_gloss'), paint)                                # side covers
        mb.tube([(sx*0.1, -0.02, 0.34), (sx*0.24, -0.02, 0.34)], 0.018, M('metal'), frame, seg=4)               # pegs
    mb.tube([(0, 0.46, 0.95), (0, 0.12, 0.70), (0, -0.55, 0.70)], 0.04, M('metal'), frame, seg=6)
    mb.tube([(0, 0.46, 0.92), (0, 0.22, 0.36), (0, -0.1, 0.36)], 0.035, M('metal'), frame, seg=6)
    mb.box((0, 0.06, 0.45), (0.22, 0.34, 0.25), M('metal'), lin('#7C7E80'))                                      # engine
    mb.cyl((0, 0.16, 0.55), 0.1, 0.24, M('metal'), lin('#5E6062'), seg=10, axis='x')
    _shell(mb, [(-0.02, .72, .84, .90, .09, .11, .08), (0.14, .70, .88, 1.00, .12, .17, .11), (0.34, .72, .88, .99, .10, .15, .09), (0.44, .80, .86, .92, .05, .07, .05)],
           M('car_gloss'), lambda v: paint)                                                                         # tank
    mb.box((0, -0.34, 0.83), (0.24, 0.68, 0.11), M('rubber'))                                                    # long seat
    mb.box((0, -0.76, 0.84), (0.26, 0.2, 0.05), M('metal'), frame)
    for sx in (-1, 1): mb.tube([(sx*0.13, -0.55, 0.80), (sx*0.13, -0.90, 0.87), (0, -0.93, 0.87)], 0.014, M('chrome'), (1, 1, 1, 1), seg=4)
    mb.box((0, -0.74, 0.66), (0.19, 0.36, 0.05), M('car_gloss'), paint, tilt_x=-0.15)                            # rear fender
    mb.box((0, 0.66, 0.65), (0.15, 0.40, 0.04), M('car_gloss'), paint)
    mb.box((0, -0.93, 0.70), (0.12, 0.05, 0.09), M('lamp_rear'))
    mb.sphere((0, 0.55, 0.95), 0.11, M('car_gloss'), paint, seg=10, rings=6)
    mb.sphere((0, 0.615, 0.95), 0.078, M('lamp_front'), seg=10, rings=6, scale=(1, 0.6, 1))
    mb.tube([(0.1, 0.12, 0.35), (0.17, -0.2, 0.30), (0.18, -0.85, 0.40)], 0.035, M('chrome'), (1, 1, 1, 1), seg=6)   # exhaust
    if rider:
        _rider(mb, r, -0.06, driver=True)
        if passenger: _rider(mb, r, -0.52, driver=False)
    return mb


def _rider(mb, r, y, driver):
    """Same anatomy as pedestrians, posed astride the seat."""
    L = people.look(r, female=False if driver else r.random() < 0.5)
    if not driver and L['female']: L['outfit'] = 'jeans'
    if L['outfit'] in ('boubou', 'office'): L['outfit'] = 'tee'      # nothing that catches in the wheels
    k = L['h']/1.75; fem = L['female']; shx = (0.165 if fem else 0.19)*k
    lean = 0.12 if driver else 0.05
    P = Vector((0, y - 0.08, 0.99)); N = P + Vector((0, lean, 0.53*k))
    J = {'pelvis': P, 'neck': N, 'head': N + Vector((0, 0.035, 0.14*k))}
    for s, n in ((-1, 'L'), (1, 'R')):
        J['hip'+n] = P + Vector((s*0.09, 0.02, 0))
        J['knee'+n] = Vector((s*0.205, y + 0.32, 0.80 if driver else 0.82))
        J['ankle'+n] = Vector((s*0.205, y + (0.06 if driver else 0.10), 0.43 if driver else 0.45))
        J['sh'+n] = N + Vector((s*shx, -0.01, -0.06))
        J['wr'+n] = Vector((s*0.365, 0.262, 1.105)) if driver else Vector((s*0.17, y + 0.28, 1.13))
        J['el'+n] = J['sh'+n].lerp(J['wr'+n], 0.48) + Vector((s*0.08, -0.04, -0.09))
    if driver and r.random() < 0.3: L['helmet'] = lin(r.choice(['#B03A2E', '#16171A', '#E8B92E', '#D8D5CE']))[:3]
    people.human(mb, r, L, J)


def build_templates(lib):
    """Create one mesh per variant in the asset library; returns {category: [mesh,...]}."""
    def make(mb, cat, props):
        ob = mb.finish(lib, props={'asset_category': cat, 'license': 'project_owned', **props}, remove_doubles=cat == 'mototaxi')
        for p in ob.data.polygons:
            if ob.data.materials[p.material_index].name in ('MAT_car_gloss', 'MAT_rubber', 'MAT_cloth'): p.use_smooth = True
        out.setdefault(cat, []).append(ob.data)
    out = {}
    for i, st in enumerate(('clean', 'used', 'old')):
        for j, (hatch, yellow) in enumerate(((False, '#E8B92E'), (True, '#E3AE22'))):
            make(sedan(f"VEH_taxi_{st}_{'hatch' if hatch else 'sedan'}", yellow, st, taxi=True, hatch=hatch, seed=i*2+j+1), 'taxi', {'state': st})
    for i, (c, h) in enumerate((('#E7E7E3', False), ('#9DA2A6', True), ('#1F3A63', False), ('#8C1F1A', True), ('#1A1B1D', False), ('#315A43', True))):
        make(sedan(f"VEH_car_{i:02d}", c, 'used' if i % 3 else 'clean', hatch=h, seed=20+i), 'car', {})
    make(minibus('VEH_minibus_white', '#E4E2DA', '#2F5C8F', 3), 'minibus', {})
    make(minibus('VEH_minibus_blue', '#3C6E9F', '#E8E4D8', 4), 'minibus', {})
    make(truck('VEH_truck_red', '#A23B28', 5), 'truck', {}); make(truck('VEH_truck_blue', '#2F5C8F', 6), 'truck', {})
    for i, c in enumerate(('#B3261E', '#111214', '#1F4E9A', '#B3261E', '#111214', '#7A1F1F')):
        make(motorcycle(f"VEH_mototaxi_{i:02d}", c, True, i % 3 == 0, seed=40+i), 'mototaxi', {})
    for i, c in enumerate(('#2F6B45', '#77797C')):
        make(motorcycle(f"VEH_moto_{i:02d}", c, False, seed=60+i), 'moto_parked', {})
    log(f"vehicle templates {sum(len(v) for v in out.values())}")
    return out

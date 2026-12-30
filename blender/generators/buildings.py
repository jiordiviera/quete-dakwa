"""Parametric buildings on real OSM footprints.
Typologies (ESTIMATED from footprint/height/POIs): kiosk, house (tole roof), mixed-use block, apartment,
office/modern (bank, glass bands), unfinished concrete frame."""
import math, random
from mathutils import Vector
from core import MB, coll, log, lin, shade, mix, n3, in_poly, obb, poly_mesh_faces
from materials import M

# wall paint (weights): sand/cream dominate, terracotta and green as accents
PAINTS = [('#E3D3B1', 16), ('#D5A06B', 13), ('#EFE8D8', 14), ('#C96E43', 6), ('#D9B65C', 8), ('#A9BC9B', 7),
          ('#8FA9B8', 6), ('#D29A8C', 6), ('#BDB6A8', 11), ('#A58A6E', 6), ('#7C9C8A', 3), ('#B5523A', 3)]
TOLES = ['#8C9296', '#7B8084', '#9A6247', '#7E4A33', '#A7ABA8', '#5F7D6C', '#86432F']
AWNINGS = [('#E8B92E', '#F2EBD6'), ('#C96E43', '#EDE2CB'), ('#315A43', '#E6E0C8'), ('#2F5C8F', '#E7E7E2'),
           ('#A93226', '#EFE6D2'), ('#3A3D40', '#8A8E90'), ('#E8B92E', '#C96E43')]
SHUTTERS = ['#8B9094', '#5F6B72', '#7A5A45', '#3F6650', '#2F4F74', '#9C9C93', '#8E3B30']
SIGNBG = ['#F2EDE0', '#A93226', '#1F4E79', '#315A43', '#E8B92E', '#22252A', '#C96E43']
GENERIC_SIGNS = ['BOUTIQUE', 'ALIMENTATION', 'MOBILE MONEY', 'SALON DE COIFFURE', 'QUINCAILLERIE', 'PRÊT-À-PORTER',
                 'COSMÉTIQUES', 'PHOTOCOPIE', 'BUVETTE', 'ÉLECTROMÉNAGER', 'PIÈCES AUTO', 'TRANSFERT D\'ARGENT']


def pick_paint(r):
    return lin(r.choices([p for p, _ in PAINTS], [w for _, w in PAINTS])[0])


class Edge:
    """Local frame of a facade: s along the edge, z up, o outward."""
    def __init__(self, a, b):
        self.a = Vector((a[0], a[1], 0)); d = Vector((b[0]-a[0], b[1]-a[1], 0))
        self.L = d.length; self.d = d.normalized() if self.L else Vector((1, 0, 0))
        self.n = Vector((self.d.y, -self.d.x, 0)); self.ang = math.atan2(self.d.y, self.d.x)
    def P(self, s, z, o=0.0): return self.a + self.d*s + self.n*o + Vector((0, 0, z))
    def panel(self, mb, s0, s1, z0, z1, o, m, color=(1, 1, 1, 1), colors=None):
        mb.quad(self.P(s0, z0, o), self.P(s1, z0, o), self.P(s1, z1, o), self.P(s0, z1, o), m, color, colors)
    def slab(self, mb, s0, s1, z0, z1, o0, o1, m, color=(1, 1, 1, 1)):
        """Box protruding from the facade (front, top, bottom, two sides)."""
        P = self.P
        mb.quad(P(s0, z0, o1), P(s1, z0, o1), P(s1, z1, o1), P(s0, z1, o1), m, color)
        mb.quad(P(s0, z1, o1), P(s1, z1, o1), P(s1, z1, o0), P(s0, z1, o0), m, color)
        mb.quad(P(s0, z0, o0), P(s1, z0, o0), P(s1, z0, o1), P(s0, z0, o1), m, color)
        mb.quad(P(s0, z0, o0), P(s0, z0, o1), P(s0, z1, o1), P(s0, z1, o0), m, color)
        mb.quad(P(s1, z0, o1), P(s1, z0, o0), P(s1, z1, o0), P(s1, z1, o1), m, color)


def classify(b, pois_in, r):
    a = b['area']; lv = b['levels']
    if b['btype'] == 'construction': return 'unfinished'
    if any(p['class'] == 'bank' for p in pois_in) or (lv >= 6 and a > 300 and r.random() < 0.5): return 'modern'
    if b['btype'] in ('hangar', 'warehouse'): return 'house'
    if a < 45: return 'kiosk'
    if lv <= 2 and a < 260: return 'house' if r.random() < 0.75 else 'block'
    if r.random() < 0.035 and lv >= 3: return 'unfinished'
    return 'apartment' if r.random() < 0.3 else 'block'


def _window(mb, e, s, z, w, h, r, style, frame_col, bars):
    o = 0.09
    e.slab(mb, s-w/2-0.09, s+w/2+0.09, z-0.09, z+h+0.09, 0.0, o, M('paint'), frame_col)
    e.panel(mb, s-w/2, s+w/2, z, z+h, o+0.006, M('glass'))
    if r.random() < 0.6:
        e.panel(mb, s-0.025, s+0.025, z, z+h, o+0.012, M('paint'), frame_col)
    if bars:                                   # anti-intrusion grille, very common at low floors
        k = int(w/0.22)
        for i in range(1, k):
            x = s - w/2 + w*i/k
            e.panel(mb, x-0.012, x+0.012, z, z+h, o+0.03, M('paint'), lin('#2A2826'))
        for zz in (z+h*0.33, z+h*0.66):
            e.panel(mb, s-w/2, s+w/2, zz, zz+0.025, o+0.034, M('paint'), lin('#2A2826'))
    if style != 'modern' and r.random() < 0.45:
        e.slab(mb, s-w/2-0.15, s+w/2+0.15, z-0.17, z-0.09, 0.0, 0.2, M('concrete'), lin('#B7B0A2'))
        if r.random() < 0.8:                   # dirty run-off streak under the sill
            sx = s + r.uniform(-w/3, w/3); hh = r.uniform(0.4, 1.1)
            c = frame_col
            e.panel(mb, sx-0.09, sx+0.09, z-0.17-hh, z-0.17, 0.012, M('wall'), shade(lin('#8A7A64'), r.uniform(0.8, 1.2)))


def _ac(mb, e, s, z, r):
    e.slab(mb, s-0.42, s+0.42, z, z+0.55, 0.0, 0.3, M('paint'), lin('#D8D8D2'))
    e.panel(mb, s-0.3, s+0.1, z+0.08, z+0.47, 0.305, M('paint'), lin('#6F7375'))


def _awning(mb, e, s0, s1, z, r):
    c1, c2 = r.choice(AWNINGS); c1, c2 = lin(c1), lin(c2)
    depth = r.uniform(0.9, 1.7); drop = r.uniform(0.25, 0.55); n = max(2, int((s1-s0)/0.45)); fade = r.uniform(0.75, 1.05)
    for i in range(n):
        a, b = s0 + (s1-s0)*i/n, s0 + (s1-s0)*(i+1)/n
        c = shade(c1 if i % 2 else c2, fade)
        mb.quad(e.P(a, z, 0.02), e.P(a, z-drop, depth), e.P(b, z-drop, depth), e.P(b, z, 0.02), M('cloth'), c)
        mb.quad(e.P(a, z-drop, depth), e.P(a, z-drop-0.18, depth), e.P(b, z-drop-0.18, depth), e.P(b, z-drop, depth), M('cloth'), c)


def _shutter(mb, e, s0, s1, z0, z1, col):
    n = max(3, int((z1-z0)/0.13))
    for i in range(n):
        a, b = z0 + (z1-z0)*i/n, z0 + (z1-z0)*(i+1)/n
        mb.quad(e.P(s0, a, 0.075), e.P(s1, a, 0.075), e.P(s1, b, 0.04), e.P(s0, b, 0.04), M('metal'), shade(col, 1.0 + 0.04*(i % 2)))
    e.slab(mb, s0-0.05, s1+0.05, z1, z1+0.22, 0.0, 0.16, M('metal'), shade(col, 0.7))


def _goods(mb, e, s0, s1, r):
    """Open shop: dark interior with shelves of colourful goods."""
    e.panel(mb, s0, s1, 0.15, 2.65, 0.02, M('dark'))
    cols = ['#C0392B', '#E8B92E', '#2E7D4F', '#2F5C8F', '#E6E1D3', '#C96E43', '#8E44AD', '#3AA6B9']
    for z in (0.55, 1.15, 1.75):
        e.slab(mb, s0+0.1, s1-0.1, z, z+0.05, 0.02, 0.3, M('paint'), lin('#7A5A3A'))
        x = s0 + 0.2
        while x < s1 - 0.45:
            w = r.uniform(0.18, 0.38)
            if r.random() < 0.8:
                e.slab(mb, x, x+w, z+0.05, z+0.05+r.uniform(0.18, 0.45), 0.05, 0.25, M('plastic'), lin(r.choice(cols)))
            x += w + 0.06


def _shopfront(mb, e, r, gh, signs, poi_slots, paint, detailed=False, shops=None):
    """Ground floor split into commercial units."""
    margin = 0.35; s = margin
    while s < e.L - margin - 1.8:
        w = min(r.uniform(2.8, 5.2), e.L - margin - s)
        if e.L - margin - (s+w) < 1.8: w = e.L - margin - s
        s0, s1 = s + 0.22, s + w - 0.22
        kind = r.choices(['vitrine', 'shutter', 'open', 'door'], [30, 27, 28, 15])[0]
        if kind == 'vitrine':
            e.slab(mb, s0, s1, 0.15, 2.7, 0.0, 0.06, M('paint'), lin('#3A3D40'))
            e.panel(mb, s0+0.1, s1-0.1, 0.55, 2.55, 0.068, M('glass'))
            for x in (s0 + (s1-s0)*0.36, s0 + (s1-s0)*0.68):
                e.panel(mb, x-0.03, x+0.03, 0.3, 2.55, 0.075, M('paint'), lin('#C9CBCB'))
        elif kind == 'shutter':
            _shutter(mb, e, s0, s1, 0.15, 2.65, lin(r.choice(SHUTTERS)))
        elif kind == 'open':
            _goods(mb, e, s0, s1, r)
        else:
            mid = (s0+s1)/2
            e.slab(mb, mid-0.65, mid+0.65, 0.15, 2.45, 0.0, 0.07, M('metal'), lin(r.choice(SHUTTERS)))
            e.panel(mb, mid-0.02, mid+0.02, 0.15, 2.45, 0.075, M('dark'))
        if r.random() < 0.5 and kind != 'door':
            _awning(mb, e, s + 0.08, s + w - 0.08, min(gh-0.25, 3.05), r)
        sign_z = min(gh - 0.05, 3.15)
        poi = poi_slots.pop(0) if poi_slots else None
        text = None
        if poi or r.random() < 0.6:
            bg = lin(r.choice(SIGNBG)); hh = r.uniform(0.5, 0.8)
            e.slab(mb, s+0.15, s+w-0.15, sign_z, sign_z+hh, 0.0, 0.12, M('paint'), bg)
            text = poi['name'] if poi else r.choice(GENERIC_SIGNS)
            if detailed:
                import hero_facades
                hero_facades.sign(mb,e,s+.15,s+w-.15,sign_z,hh,bg,hero_facades.shop_title(kind,text,bool(poi),e,s))

            signs.append({'text': text, 'pos': e.P(s + w/2, sign_z + hh/2, 0.135), 'ang': e.ang, 'w': w - 0.55, 'h': hh*0.62,
                          'dark': bg[0] > 0.45, 'named': bool(poi), 'provenance': 'ARTISTIC(invented name)' if poi else 'ARTISTIC'})
        # pillar between units
        e.slab(mb, s-0.14, s+0.14, 0.0, min(gh, 3.2), 0.0, 0.1, M('concrete'), shade(paint, 0.75))
        if detailed:
            import hero_facades
            hero_facades.shop(mb,e,s0,s1,kind,gh,hero_facades.colour(e,s))
        if shops is not None:
            shops.append((e, s0, s1, kind, text, bool(poi)))
        s += w


def _house_front(mb, e, r, frame_col):
    s = e.L*r.uniform(0.25, 0.75)
    e.slab(mb, s-0.6, s+0.6, 0.0, 2.35, 0.0, 0.08, M('metal'), lin(r.choice(SHUTTERS)))
    e.slab(mb, s-0.9, s+0.9, 0.0, 0.14, 0.0, 0.7, M('concrete'), lin('#9C968A'))
    for x in (s-2.1, s+2.1):
        if 0.8 < x < e.L-0.8: _window(mb, e, x, 1.05, 1.1, 1.15, r, 'house', frame_col, True)


def _balcony(mb, e, s0, s1, z, r, paint, frame_col):
    e.slab(mb, s0, s1, z-0.16, z, 0.0, 1.05, M('concrete'), lin('#C3BCAE'))
    style = r.random()
    if style < 0.45:                       # solid parapet
        e.slab(mb, s0, s1, z, z+0.95, 0.97, 1.05, M('wall'), shade(paint, 0.93))
    else:                                  # metal railing
        e.slab(mb, s0, s1, z+0.95, z+1.02, 0.98, 1.05, M('metal'), lin('#3B3A38'))
        x = s0 + 0.08
        while x < s1:
            e.panel(mb, x-0.014, x+0.014, z, z+0.96, 1.02, M('metal'), lin('#3B3A38')); x += 0.17
    if r.random() < 0.35:                  # laundry on the rail
        x = s0 + 0.3
        while x < s1 - 0.6:
            w = r.uniform(0.35, 0.65)
            e.panel(mb, x, x+w, z+0.35, z+1.0, 1.065, M('cloth'), lin(r.choice(['#B03A2E', '#2F5C8F', '#E8E4D8', '#E8B92E', '#2E7D4F', '#7D3C98'])))
            x += w + 0.2


def _facade(mb, e, b, style, r, paint, frame_col, gh, fh, levels, open_edge, street, detailed=False):
    bay = r.uniform(2.9, 3.9) if style != 'modern' else 3.2
    nb = int((e.L - 0.8) / bay)
    if nb < 1: return
    off = (e.L - nb*bay)/2
    ww, wh = r.choice([(1.2, 1.35), (1.5, 1.3), (1.0, 1.6), (1.7, 1.2)])
    balc_floor = style in ('apartment', 'block') and street and r.random() < (0.75 if style == 'apartment' else 0.35)
    balc_cols = set(range(nb)) if r.random() < 0.4 else set(i for i in range(nb) if i % 2 == r.randrange(2))
    bars_low = r.random() < 0.45
    for f in range(1 if street else 0, levels):
        z0 = 0.0 if f == 0 else gh + (f-1)*fh
        if style == 'modern':
            e.panel(mb, 0.3, e.L-0.3, z0+0.85, z0+fh-0.35, 0.05, M('glass_modern'))
            x = 0.3
            while x <= e.L - 0.29:
                e.slab(mb, x-0.04, x+0.04, z0+0.75, z0+fh-0.25, 0.05, 0.12, M('metal'), lin('#C4C8CA')); x += 1.6
            e.slab(mb, 0.0, e.L, z0+fh-0.3, z0+fh+0.05, 0.0, 0.35, M('concrete'), shade(paint, 1.05))
            if detailed:
                import hero_facades
                hero_facades.modern(mb,e,z0,fh)
            continue
        for i in range(nb):
            s = off + bay*(i+0.5)
            if balc_floor and f > 0 and i in balc_cols:
                _window(mb, e, s, z0+0.08, 1.1, 2.2, r, style, frame_col, False)
                _balcony(mb, e, s-bay/2+0.12, s+bay/2-0.12, z0+0.05, r, paint, frame_col)
                continue
            if r.random() < 0.07: continue
            _window(mb, e, s, z0+0.95, min(ww, bay-0.7), wh, r, style, frame_col, bars_low and f <= 1)
            if detailed:
                import hero_facades
                hero_facades.window(mb,e,s,z0+0.95,min(ww,bay-0.7),wh,frame_col)
            if r.random() < 0.13: _ac(mb, e, s + r.uniform(-0.3, 0.3), z0+0.15, r)
        if balc_floor is False and style == 'block' and r.random() < 0.3 and f > 0:      # sun-shade ledge
            e.slab(mb, 0.2, e.L-0.2, z0+0.95+wh+0.2, z0+0.95+wh+0.3, 0.0, 0.5, M('concrete'), shade(paint, 0.85))


def _walls(mb, ring, b, H, gh, fh, levels, paint, r, edges_info, hole=False, raw=False):
    """Wall strips with plinth dirt, floor slab lines and parapet; colours drift per face."""
    base = -0.05
    zs = [(base, 0.85, 0.66), (0.85, gh-0.22, 1.0), (gh-0.22, gh, 0.8)]
    for f in range(1, levels):
        z = gh + (f-1)*fh
        zs += [(z, z+fh-0.22, 1.0), (z+fh-0.22, z+fh, 0.82)]
    for i in range(len(ring)):
        e = Edge(ring[i], ring[(i+1) % len(ring)])
        if e.L < 0.05: continue
        n = max(1, int(math.ceil(e.L/5.5)))
        for k in range(n):
            s0, s1 = e.L*k/n, e.L*(k+1)/n
            stain = lambda s, z: 1.0 - 0.16*max(0.0, n3(ring[i][0]+e.d.x*s, ring[i][1]+e.d.y*s, z*0.35, 0.45))
            for z0, z1, fct in zs:
                cols = [shade(paint, fct*stain(s0, z0)), shade(paint, fct*stain(s1, z0)), shade(paint, fct*stain(s1, z1)), shade(paint, fct*stain(s0, z1))]
                if z0 < 0:
                    dirt = lin('#8A6A4C')
                    cols = [mix(cols[0], dirt, 0.6), mix(cols[1], dirt, 0.6), cols[2], cols[3]]
                e.panel(mb, s0, s1, z0, z1, 0.0, M('wall'), colors=cols)


def _parapet(mb, ring, H, paint, r, h=0.75):
    for i in range(len(ring)):
        e = Edge(ring[i], ring[(i+1) % len(ring)])
        if e.L < 0.05: continue
        c = shade(paint, r.uniform(0.82, 0.95))
        e.panel(mb, 0, e.L, H, H+h, 0.0, M('wall'), colors=[c, c, shade(c, 0.82), shade(c, 0.82)])
        mb.quad(e.P(e.L, H, -0.18), e.P(0, H, -0.18), e.P(0, H+h, -0.18), e.P(e.L, H+h, -0.18), M('wall'), shade(c, 0.85))
        mb.quad(e.P(0, H+h, 0.04), e.P(e.L, H+h, 0.04), e.P(e.L, H+h, -0.22), e.P(0, H+h, -0.22), M('concrete'), lin('#B4ADA0'))


def _flat_roof(mb, b, H, r):
    if r.random() < 0.45:          # low-slope corrugated sheets hidden behind the parapet
        base = lin(r.choice(TOLES)); rust = lin('#7A4630'); ang = r.uniform(0, math.pi); c, s = math.cos(ang), math.sin(ang)
        def col(x, y):
            band = 1.0 + 0.16*(int((x*c + y*s)/0.9) % 2)
            return shade(mix(base, rust, max(0.0, min(0.75, n3(x, y, 5, 0.16)*1.2))), band)
        poly_mesh_faces(mb, b['ext'], b['holes'], H, M('roof_tole'), col, subdiv=1.8)
        return
    base = lin(r.choice(['#8C877F', '#9C948A', '#77736D', '#A39684', '#6E6660']))
    poly_mesh_faces(mb, b['ext'], b['holes'], H, M('roof_flat'),
                    lambda x, y: mix(shade(base, 1.0 + 0.3*n3(x, y, 2, 0.35)), lin('#4C4741'), max(0.0, n3(x, y, 8, 0.18))))


def _inside_pt(b, r, margin=1.6):
    xs = [p[0] for p in b['ext']]; ys = [p[1] for p in b['ext']]
    for _ in range(20):
        p = (r.uniform(min(xs), max(xs)), r.uniform(min(ys), max(ys)))
        if all(in_poly((p[0]+dx, p[1]+dy), b['ext']) for dx in (-margin, margin) for dy in (-margin, margin)):
            return p
    return None


def _roof_props(mb, b, H, r, levels):
    if levels >= 2 and r.random() < 0.55:
        for _ in range(r.choice([1, 1, 2])):
            p = _inside_pt(b, r)
            if p:
                c = lin(r.choice(['#1E1F22', '#2B5C9A', '#1E1F22', '#B9BCB8']))
                for dx in (-0.55, 0.55):
                    for dy in (-0.55, 0.55):
                        mb.box((p[0]+dx, p[1]+dy, H+0.45), (0.1, 0.1, 0.9), M('metal'), lin('#54504A'))
                mb.cyl((p[0], p[1], H+1.65), 0.75, 1.5, M('plastic'), c, seg=12)
                mb.cyl((p[0], p[1], H+2.48), 0.75, 0.18, M('plastic'), c, seg=12, r2=0.25)
    if levels >= 4:
        p = _inside_pt(b, r, 2.2)
        if p: mb.box((p[0], p[1], H+1.25), (3.2, 2.6, 2.5), M('wall'), lin('#C9C0AE'), r.uniform(0, 3.14))
    for _ in range(r.randrange(0, 4)):
        p = _inside_pt(b, r, 0.8)
        if not p: continue
        if r.random() < 0.5:        # satellite dish
            mb.cyl((p[0], p[1], H+0.45), 0.04, 0.9, M('metal'), lin('#777777'), seg=5)
            mb.cyl((p[0], p[1]+0.08, H+0.95), 0.45, 0.06, M('paint'), lin('#D5D6D2'), seg=12, axis='y', r2=0.3)
        else:                       # antenna mast
            mb.cyl((p[0], p[1], H+1.4), 0.025, 2.8, M('metal'), lin('#555555'), seg=4)
            for z in (2.2, 2.5, 2.75):
                mb.box((p[0], p[1], H+z), (0.7, 0.03, 0.03), M('metal'), lin('#555555'))


def _tole_roof(mb, b, H, r, paint):
    """Gable roof in corrugated sheets, aligned on the footprint's oriented bounding box."""
    cx, cy, ang, L, W, fill = obb(b['ext'])
    if fill < 0.78 or W > 16 or b['holes']: return False
    c, s = math.cos(ang), math.sin(ang)
    P = lambda u, v, z: (cx + u*c - v*s, cy + u*s + v*c, z)
    over = 0.45; hl, hw = L/2 + over*0.6, W/2 + over; rise = max(0.7, W*0.18)
    col = lin(r.choice(TOLES)); rust = lin('#7A4630'); n = max(3, int(2*hl/0.85))
    for side in (1, -1):
        for i in range(n):
            u0, u1 = -hl + 2*hl*i/n, -hl + 2*hl*(i+1)/n
            k = shade(col, r.uniform(0.82, 1.15))
            if r.random() < 0.18: k = mix(k, rust, r.uniform(0.35, 0.8))
            low = mix(k, rust, r.uniform(0.0, 0.45))
            zl = H - 0.05; zh = H + rise
            a_, b_, c_, d_ = P(u0, side*hw, zl), P(u1, side*hw, zl), P(u1, 0, zh), P(u0, 0, zh)
            um = (u0+u1)/2; zm = 0.045
            mb.quad(a_, P(um, side*hw, zl+zm), P(um, 0, zh+zm), d_, M('roof_tole'), colors=[low, low, k, k])
            mb.quad(P(um, side*hw, zl+zm), b_, c_, P(um, 0, zh+zm), M('roof_tole'), colors=[shade(low, 0.88), shade(low, 0.88), shade(k, 0.88), shade(k, 0.88)])
    for u in (-L/2, L/2):   # gable triangles
        mb.poly([P(u, -W/2, H), P(u, W/2, H), P(u, 0, H + rise*(W/2)/hw)], M('wall'), shade(paint, 0.9))
    mb.quad(P(-hl, -0.12, H+rise+0.06), P(hl, -0.12, H+rise+0.06), P(hl, 0.12, H+rise+0.06), P(-hl, 0.12, H+rise+0.06), M('metal'), shade(col, 0.7))
    return True


def _unfinished_top(mb, b, H, r):
    for i, p in enumerate(b['ext']):
        if i % 2 and len(b['ext']) > 6: continue
        x, y = p
        mb.box((x, y, H+0.7), (0.26, 0.26, 1.4), M('concrete'), lin('#8B867C'))
        for dx, dy in ((-0.07, -0.07), (0.07, 0.07), (-0.07, 0.07)):
            mb.cyl((x+dx, y+dy, H+1.75), 0.012, 0.75, M('metal'), lin('#6B3A24'), seg=4)


def build_buildings(data, cfg, hero_ids=frozenset(), *, collect_facade=None):
    root = coll('BUILDINGS', coll('CITY_STATIC')) if collect_facade is None else None
    signs, info, counts = [], [], {}
    pois_named = [p for p in data['pois'] if p['name']]
    for b in data['buildings']:
        r = random.Random(f"{cfg['seed']}-b-{b['osm_id']}-{len(info)}")
        ext = b['ext']
        b['area'] = abs(sum(ext[i][0]*ext[(i+1) % len(ext)][1] - ext[(i+1) % len(ext)][0]*ext[i][1] for i in range(len(ext))))/2
        pois_in = [p for p in data['pois'] if in_poly((p['x'], p['y']), ext)]
        style = classify(b, pois_in, r); counts[style] = counts.get(style, 0) + 1
        levels = b['levels']
        if style == 'kiosk': levels = 1
        if style == 'house': levels = min(levels, 2)
        commercial = style in ('block', 'apartment', 'modern', 'kiosk') and any(x['road_dist'] < 16 and not x['party'] for x in b['edges'])
        gh = 3.7 if commercial else 3.1; fh = 3.05
        if style == 'kiosk': gh = 3.0
        H = gh + (levels-1)*fh
        paint = pick_paint(r)
        if style == 'unfinished': paint = lin(r.choice(['#97928A', '#A29B8F', '#8A847C']))
        if style == 'modern': paint = lin(r.choice(['#E6E3DA', '#C9CDCB', '#D8CDB4']))
        frame = lin(r.choice(['#F1EDE2', '#3B3D40', '#6B4A35', '#315A43', '#E9E4D4', '#2F4F74']))
        mb = MB(f"BLD_{b['osm_id']}")
        shops = [] if collect_facade is not None else None
        _walls(mb, ext, b, H, gh, fh, levels, paint, r, b['edges'])
        for hole in b['holes']: _walls(mb, hole, b, H, gh, fh, levels, paint, r, [], hole=True)
        # POIs attached to this building (inside or within 9 m) claim signs on its street facades
        near = [p for p in pois_named if in_poly((p['x'], p['y']), ext) or
                min((p['x']-v[0])**2 + (p['y']-v[1])**2 for v in ext) < 81]
        for p in near: pois_named.remove(p)
        slots = list(near)
        order = sorted(range(len(ext)), key=lambda i: b['edges'][i]['road_dist'])
        for i in order:
            info_e = b['edges'][i]
            if info_e['party']: continue
            e = Edge(ext[i], ext[(i+1) % len(ext)])
            if e.L < 2.2: continue
            street = commercial and info_e['road_dist'] < 17 and e.L > 2.8
            detailed = b['osm_id'] in hero_ids and info_e['road_dist'] < 17
            if street:
                _shopfront(mb, e, r, gh, signs, slots, paint, detailed, shops)
            elif style == 'house' and info_e['road_dist'] < 25 and e.L > 4:
                _house_front(mb, e, r, frame)
            if style == 'house':
                if not (info_e['road_dist'] < 25 and e.L > 4):
                    _facade(mb, e, b, style, r, paint, frame, gh, fh, levels, True, False)
                elif levels > 1:
                    _facade(mb, e, b, style, r, paint, frame, gh, fh, levels, True, True)
            elif style != 'kiosk':
                _facade(mb, e, b, style, r, paint, frame, gh, fh, levels, True, street, detailed)
        roofed = style in ('house', 'kiosk') and _tole_roof(mb, b, H, r, paint)
        if not roofed:
            _flat_roof(mb, b, H, r)
            _parapet(mb, ext, H, paint, r, 0.45 if style == 'kiosk' else r.uniform(0.6, 1.1))
            if style == 'unfinished': _unfinished_top(mb, b, H, r)
            elif style != 'kiosk': _roof_props(mb, b, H, r, levels)
        if collect_facade is not None:
            collect_facade(b, mb, paint, shops)
            mb.bm.free()
        else:
            mb.finish(root, props={'osm_id': b['osm_id'], 'osm_type': b['osm_type'], 'typology': style, 'levels': levels,
                                   'height_m': round(H, 2), 'height_provenance': b['height_src'], 'footprint_provenance': 'VERIFIED(OSM)',
                                   'facade_provenance': 'ARTISTIC'})
        info.append({'osm_id': b['osm_id'], 'style': style, 'H': H, 'commercial': commercial})
    log(f"buildings {len(info)} {counts}; signs {len(signs)}; unplaced named POIs {len(pois_named)}")
    return signs, info, pois_named

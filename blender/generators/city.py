"""Ground, roads, sidewalks, markings, gutters, potholes, puddles, walls, context ring."""
import math, random
from mathutils import Vector
from core import MB, coll, log, lin, mix, shade, n3, smooth, pt_seg, dist_polyline, resample, in_poly, poly_mesh_faces
from materials import M


class RoadIndex:
    """Spatial hash over road segments for fast nearest-road queries."""
    def __init__(self, roads, cell=20.0):
        self.cell = cell; self.g = {}
        for r in roads:
            c = r['coords']
            for i in range(len(c)-1):
                a, b = c[i], c[i+1]
                x0, x1 = sorted((a[0], b[0])); y0, y1 = sorted((a[1], b[1])); pad = r['width']/2 + 4
                for gx in range(int((x0-pad)//cell), int((x1+pad)//cell)+1):
                    for gy in range(int((y0-pad)//cell), int((y1+pad)//cell)+1):
                        self.g.setdefault((gx, gy), []).append((a, b, r))
    def nearest(self, x, y):
        """(distance - half_width, road) of closest road; large if none."""
        best = (99.0, None)
        for a, b, r in self.g.get((int(x//self.cell), int(y//self.cell)), ()):
            d = pt_seg((x, y), a, b)[0] - r['width']/2
            if d < best[0]: best = (d, r)
        return best


def _ground(data, root, H):
    mb = MB('Ground')
    S, step = 900.0, 9.0
    n = int(2*S/step)
    bv = [[mb.bm.verts.new((-S+i*step, -S+j*step, -0.04)) for j in range(n+1)] for i in range(n+1)]
    mi = mb.mi(M('ground'))
    earth, sand, grass, grey = lin('#8E6A4B'), lin('#B08A62'), lin('#56663A'), lin('#84807A')
    for i in range(n):
        for j in range(n):
            f = mb.bm.faces.new([bv[i][j], bv[i+1][j], bv[i+1][j+1], bv[i][j+1]]); f.material_index = mi
            for l in f.loops:
                x, y = l.vert.co.x, l.vert.co.y
                c = mix(earth, sand, smooth(-0.3, 0.4, n3(x, y, 0, 0.035)))
                c = mix(c, grey, smooth(0.0, 0.5, n3(x, y, 3, 0.02))*0.8)
                if max(abs(x), abs(y)) < H+400:
                    c = mix(c, grass, smooth(0.28, 0.55, n3(x, y, 7, 0.05))*0.8)
                l[mb.col] = c
    mb.finish(root, props={'provenance': 'ARTISTIC'})


def _roads(data, root, ri):
    base, worn, dust, wet = lin('#3B3B3B'), lin('#605A52'), lin('#A07A55'), lin('#201F1D')
    def col(x, y):
        d, r = ri.nearest(x, y)
        c = mix(base, worn, smooth(-0.15, 0.55, n3(x, y, 0, 0.11)))
        c = mix(c, wet, smooth(0.25, 0.6, n3(x, y, 9, 0.07))*0.6)
        edge = smooth(-2.6, -0.3, d)                       # laterite dust near the kerbs
        c = mix(c, dust, min(0.95, edge*(0.65 + 0.7*max(0.0, n3(x, y, 4, 0.25))) + 0.3*max(0.0, n3(x, y, 6, 0.16) - 0.1)))
        if r is not None and r.get('surface') in ('unpaved', 'ground'):
            c = mix(lin('#8B5E41'), lin('#A8794F'), smooth(-0.3, 0.4, n3(x, y, 2, 0.2)))
        return c
    mb = MB('RoadSurface')
    for p in data['road_surface']:
        poly_mesh_faces(mb, p['ext'], p['holes'], 0.0, M('asphalt'), col, subdiv=2.6)
    mb.finish(root, props={'provenance': 'VERIFIED(centrelines) ESTIMATED(width)', 'source': 'OSM ODbL'})


def _sidewalks(data, root):
    a, b, c_ = lin('#948C7F'), lin('#787167'), lin('#9C734E')
    def col(x, y):
        c = mix(a, b, smooth(-0.3, 0.4, n3(x, y, 1, 0.22)))
        return mix(c, c_, smooth(-0.1, 0.45, n3(x, y, 5, 0.09)))     # earth/sand staining
    mb = MB('Sidewalks'); h = 0.16
    for p in data['sidewalk']:
        poly_mesh_faces(mb, p['ext'], p['holes'], h, M('sidewalk'), col, subdiv=4.0)
        for ring in [p['ext']] + p['holes']:
            for i in range(len(ring)):
                u, v = ring[i], ring[(i+1) % len(ring)]
                k = lin('#B7B2A6') if (i % 2) else lin('#8F8A80')
                mb.quad((u[0], u[1], -0.04), (v[0], v[1], -0.04), (v[0], v[1], h), (u[0], u[1], h), M('concrete'), k)
    mb.finish(root, props={'provenance': 'ESTIMATED(pavement footprint derived from roads)'})


def _near_inter(p, inters, r):
    return any((p[0]-i['x'])**2 + (p[1]-i['y'])**2 < r*r for i in inters)


def _strip(mb, p, d, length, width, z, m, color):
    d = Vector((d[0], d[1])).normalized(); n = Vector((-d.y, d.x))
    a = Vector((p[0], p[1])) - d*length/2; b = a + d*length
    mb.quad((*(a - n*width/2), z), (*(b - n*width/2), z), (*(b + n*width/2), z), (*(a + n*width/2), z), m, color)


def _markings(data, root, rng):
    mb = MB('RoadMarkings'); white = lin('#B3AFA2'); inters = data['intersections']
    for r in data['roads']:
        if r['highway'] not in ('primary', 'secondary', 'tertiary') or r['width'] < 6: continue
        for p, d in resample(r['coords'], 7.0):
            if _near_inter(p, inters, 11) or rng.random() < 0.12: continue
            _strip(mb, p, d, 3.0, 0.14, 0.008, M('paint'), shade(white, rng.uniform(0.6, 1.0)))
    # zebra crossings on approaches of intersections that involve a main road
    done = []
    for it in inters:
        P = (it['x'], it['y'])
        main = [r for r in data['roads'] if r['osm_id'] in it['ways'] and r['highway'] in ('primary', 'tertiary')]
        if not main or _near_inter(P, done, 22): continue
        done.append(it)
        for r in data['roads']:
            if r['osm_id'] not in it['ways'] or r['highway'] == 'service': continue
            for sign in (1, -1):
                pts = resample(r['coords'], 0.5)
                idx = min(range(len(pts)), key=lambda k: (pts[k][0][0]-P[0])**2 + (pts[k][0][1]-P[1])**2, default=None)
                if idx is None: continue
                k = idx + sign*int(9/0.5)
                if not 0 <= k < len(pts): continue
                p, d = pts[k]
                if math.hypot(p[0]-P[0], p[1]-P[1]) > 12: continue
                n = (-d[1], d[0]); x = -r['width']/2 + 0.6
                while x < r['width']/2 - 0.4:
                    _strip(mb, (p[0]+n[0]*x, p[1]+n[1]*x), d, 2.6, 0.45, 0.009, M('paint'), shade(white, rng.uniform(0.55, 0.95)))
                    x += 0.95
    mb.finish(root, props={'provenance': 'ARTISTIC(faded road paint)'})


def _gutters(data, root, rng):
    """Open and slab-covered caniveaux along main streets + drains mapped in OSM."""
    mb = MB('Gutters'); inters = data['intersections']
    for r in data['roads']:
        if r['highway'] == 'service': continue
        off = r['width']/2 - 0.02
        for side in (1, -1):
            for p, d in resample(r['coords'], 1.2):
                n = (-d[1]*side, d[0]*side); q = (p[0]+n[0]*off, p[1]+n[1]*off)
                if _near_inter(q, inters, r['width']/2 + 4): continue
                covered = n3(q[0], q[1], 11, 0.09) > -0.05
                _strip(mb, q, d, 1.2, 0.5, 0.012, M('dark'), (1, 1, 1, 1))
                if covered:
                    _strip(mb, q, d, 1.1, 0.46, 0.035, M('concrete'), shade(lin('#8D877B'), rng.uniform(0.75, 1.1)))
                else:
                    _strip(mb, q, d, 1.2, 0.26, 0.016, M('water'), (1, 1, 1, 1))
                    for e in (-0.29, 0.29):
                        _strip(mb, (q[0]+n[0]*e, q[1]+n[1]*e), d, 1.2, 0.09, 0.06, M('concrete'), lin('#9B958A'))
    for l in data['lines']:
        if l['kind'] != 'drain': continue
        for p, d in resample(l['coords'], 1.5):
            n = (-d[1], d[0])
            _strip(mb, p, d, 1.55, 1.0, -0.028, M('water'), (1, 1, 1, 1))
            for e in (-0.6, 0.6):
                _strip(mb, (p[0]+n[0]*e, p[1]+n[1]*e), d, 1.55, 0.2, 0.05, M('concrete'), shade(lin('#8A8478'), rng.uniform(0.7, 1.05)))
    mb.finish(root, props={'provenance': 'VERIFIED(OSM drains) ARTISTIC(street gutters)'})


def _blob(mb, cx, cy, rx, ry, ang, z, m, color, rng, n=14):
    pts = []
    for i in range(n):
        a = 2*math.pi*i/n; k = rng.uniform(0.65, 1.2)
        x, y = math.cos(a)*rx*k, math.sin(a)*ry*k
        pts.append((cx + x*math.cos(ang) - y*math.sin(ang), cy + x*math.sin(ang) + y*math.cos(ang), z))
    mb.poly(pts, m, color)


def _wear(data, root, rng):
    """Patches, potholes and puddles. Returns puddle positions (future flood events)."""
    mb = MB('RoadWear'); puddles = []
    samples = [(p, d, r) for r in data['roads'] for p, d in resample(r['coords'], 6.0)]
    rng.shuffle(samples)
    for i, (p, d, r) in enumerate(samples[:330]):
        ang = math.atan2(d[1], d[0]); off = rng.uniform(-0.5, 0.5)*(r['width']-1.6)
        q = (p[0]-d[1]*off, p[1]+d[0]*off)
        if i < 120:
            _blob(mb, *q, rng.uniform(0.6, 2.0), rng.uniform(0.4, 1.0), ang, 0.004, M('asphalt'), shade(lin('#242526'), rng.uniform(0.8, 1.5)), rng)
        elif i < 280:
            rad = rng.uniform(0.18, 0.55)
            _blob(mb, *q, rad*1.5, rad*1.25, ang, 0.005, M('asphalt'), lin('#8C7254'), rng)
            _blob(mb, *q, rad, rad*0.8, ang, 0.006, M('asphalt'), lin('#4A3A2B'), rng)
        else:
            side = 1 if off >= 0 else -1
            e = (r['width']/2 - 1.0)*side
            q = (p[0]-d[1]*e, p[1]+d[0]*e)
            sx, sy = rng.uniform(1.0, 3.2), rng.uniform(0.35, 0.9)
            _blob(mb, *q, sx*1.25, sy*1.35, ang, 0.006, M('asphalt'), lin('#5B4632'), rng, 18)
            _blob(mb, *q, sx, sy, ang, 0.011, M('water'), (1, 1, 1, 1), rng, 18)
            puddles.append(q)
    mb.finish(root, props={'provenance': 'ARTISTIC'})
    return puddles


def _walls(data, root, ri, rng):
    mb = MB('BoundaryWalls')
    cols = [lin(h) for h in ('#CDBB99', '#B9B3A6', '#D5A06B', '#A9B29C', '#C7A48A')]
    for l in data['lines']:
        if l['kind'] != 'wall': continue
        base = cols[l['osm_id'] % len(cols)]
        for p, d in resample(l['coords'], 2.4):
            c = (p[0]+d[0]*1.2, p[1]+d[1]*1.2)
            if ri.nearest(*c)[0] < 0.2: continue
            ang = math.atan2(d[1], d[0]); k = shade(base, rng.uniform(0.82, 1.05))
            mb.box((c[0], c[1], 0.3), (2.4, 0.22, 0.6), M('concrete'), shade(k, 0.6), ang)
            mb.box((c[0], c[1], 1.35), (2.4, 0.2, 1.5), M('wall'), k, ang)
            mb.box((c[0], c[1], 2.15), (2.45, 0.28, 0.12), M('concrete'), lin('#8E887C'), ang)
    mb.finish(root, props={'provenance': 'VERIFIED(OSM barrier=wall) ESTIMATED(height)'})


def _context(data, root, rng):
    """Low-detail surroundings so the horizon reads as a continuous city."""
    roofs = [lin(h) for h in ('#8F8A84', '#9C5B42', '#6E7478', '#B0A99C', '#7A4A38', '#5E6B66')]
    walls = [lin(h) for h in ('#D8C9A8', '#C9BBA6', '#D5A06B', '#B9C0B4', '#E2DCCF', '#C08C72')]
    mb = MB('ContextBlocks')
    for b in data['context_buildings']:
        r = random.Random(b['osm_id']); ex = b['ext']
        h = r.choice([3.6, 4.0, 4.5, 6.8, 7.2, 10.0]) if r.random() < 0.96 else r.uniform(14, 24)
        w = shade(r.choice(walls), r.uniform(0.85, 1.05))
        for i in range(len(ex)):
            u, v = ex[i], ex[(i+1) % len(ex)]
            mb.quad((u[0], u[1], 0), (v[0], v[1], 0), (v[0], v[1], h), (u[0], u[1], h), M('wall'), w)
        poly_mesh_faces(mb, ex, [], h, M('roof_flat'), lambda x, y, k=r.choice(roofs): k)
    mb.finish(root, props={'provenance': 'VERIFIED(footprint) ESTIMATED(height)', 'lod': 'context'})
    mr = MB('ContextRoads')
    for rd in data['context_roads']:
        for p, d in resample(rd['coords'], 6.0):
            _strip(mr, (p[0]+d[0]*3, p[1]+d[1]*3), d, 6.6, rd['width'], -0.01 + rng.random()*0.004, M('asphalt'), lin('#47464A'))
    mr.finish(root, props={'provenance': 'VERIFIED(centrelines)', 'lod': 'context'})


def build_city(data, cfg, ri):
    rng = random.Random(cfg['seed'])
    root = coll('CITY_STATIC'); ctx = coll('CONTEXT')
    _ground(data, ctx, data['meta']['half_size_m'])
    _roads(data, root, ri); log('roads')
    _sidewalks(data, root); log('sidewalks')
    _markings(data, root, rng); _gutters(data, root, rng); log('markings, gutters')
    puddles = _wear(data, root, rng)
    _walls(data, root, ri, rng); log('wear, walls')
    _context(data, ctx, rng); log('context ring')
    return puddles

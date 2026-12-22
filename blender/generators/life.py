"""Places signs, traffic, street commerce, people, vegetation and gameplay anchors; picks cameras."""
import bpy, json, math, random
from mathutils import Vector
from core import ROOT, coll, log, lin, link_obj, resample, in_poly, pt_seg
from materials import M
import props, vehicles


class World:
    def __init__(self, data, ri, seed):
        self.data, self.ri = data, ri; self.r = random.Random(seed + 7)
        self.H = data['meta']['half_size_m']; self.occ = {}
        self.bgrid = {}
        for b in data['buildings']:
            xs = [p[0] for p in b['ext']]; ys = [p[1] for p in b['ext']]
            for gx in range(int(min(xs)//20), int(max(xs)//20)+1):
                for gy in range(int(min(ys)//20), int(max(ys)//20)+1):
                    self.bgrid.setdefault((gx, gy), []).append(b['ext'])

    def in_building(self, x, y, pad=0.0):
        pts = [(x, y)] + ([(x+pad, y), (x-pad, y), (x, y+pad), (x, y-pad)] if pad else [])
        return any(in_poly(p, ring) for p in pts for ring in self.bgrid.get((int(p[0]//20), int(p[1]//20)), ()))

    def free(self, x, y, rad, reserve=True):
        k = (int(x//6), int(y//6))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for ox, oy, orad in self.occ.get((k[0]+dx, k[1]+dy), ()):
                    if (x-ox)**2 + (y-oy)**2 < (rad+orad)**2: return False
        if reserve: self.occ.setdefault(k, []).append((x, y, rad))
        return True

    def other_road(self, q, own, p):
        """Distance from q to the edge of a *parallel* carriageway on the far side (central reservation test)."""
        best = 99.0
        for road in self.data['roads']:
            if road['osm_id'] == own: continue
            c = road['coords']
            for i in range(len(c)-1):
                d, t = pt_seg(q, c[i], c[i+1]); d -= road['width']/2
                if d < best and math.dist(q, p) > 0:
                    x, y = c[i][0] + (c[i+1][0]-c[i][0])*t, c[i][1] + (c[i+1][1]-c[i][1])*t
                    if (x-q[0])*(p[0]-q[0]) + (y-q[1])*(p[1]-q[1]) < 0: best = d
        return best

    def inside(self, x, y, m=2): return abs(x) < self.H-m and abs(y) < self.H-m


def heading(d): return math.atan2(d[1], d[0]) - math.pi/2
def right(d): return (d[1], -d[0])
def off(p, d, lateral, along=0.0):
    n = right(d); return (p[0] + n[0]*lateral + d[0]*along, p[1] + n[1]*lateral + d[1]*along)


class Placer:
    def __init__(self, templates, colls):
        self.t, self.c, self.n = templates, colls, {}
    def put(self, cat, coll_key, xy, rot, r, z=0.0, scale=1.0, idx=None, props_=None):
        meshes = self.t[cat]; me = meshes[idx % len(meshes)] if idx is not None else r.choice(meshes)
        self.n[cat] = self.n.get(cat, 0) + 1
        return link_obj(f"{me.name}.{self.n[cat]:04d}", me, self.c[coll_key], (xy[0], xy[1], z), rot, scale,
                        {'asset': me.name, 'provenance': 'ARTISTIC', **(props_ or {})})


# ------------------------------------------------------------------ cameras
def _longest(data, pred):
    best = None
    for r in data['roads']:
        if not pred(r): continue
        L = sum(math.dist(r['coords'][i], r['coords'][i+1]) for i in range(len(r['coords'])-1))
        if best is None or L > best[0]: best = (L, r)
    return best[1] if best else data['roads'][0]


def _point_near(road, xy):
    pts = resample(road['coords'], 2.0)
    return min(range(len(pts)), key=lambda i: math.dist(pts[i][0], xy)), pts


def plan_cameras(data):
    main = _longest(data, lambda r: r['highway'] == 'primary' and 'Libert' in (r['name'] or ''))
    i, pts = _point_near(main, (0, -40)); p, d = pts[i]
    lat = main['width']/2 - 1.2
    street_pos = off(p, d, lat); street_tgt = off(p, d, 0.0, 38)
    cams = {'STREET': ((*street_pos, 2.1), (*street_tgt, 3.4), 26.0)}
    cand = [it for it in data['intersections'] if any('Libert' in n for n in it['names']) and len(it['names']) > 1]
    it = min(cand or data['intersections'], key=lambda t: t['x']**2 + t['y']**2)
    i, pts = _point_near(main, (it['x'], it['y']))
    j = max(0, i - 15); p, d = pts[j]
    cams['INTERSECTION'] = ((*off(p, d, main['width']/2 + 0.6), 9.5), (it['x'], it['y'], 1.0), 26.0)
    axis = _longest(data, lambda r: 'King Akwa' in (r['name'] or '') or 'Joffre' in (r['name'] or ''))
    i, pts = _point_near(axis, (0, 0)); j = max(0, i-12); p, d = pts[j]
    cams['AXIS'] = ((*off(p, d, -1.0), 2.4), (*off(p, d, 0.0, 30), 2.6), 24.0)
    k, pts = _point_near(main, (0, 0)); d = pts[k][1]
    cams['OVERVIEW'] = ((-d[0]*190 + d[1]*55, -d[1]*190 - d[0]*55, 105), (d[0]*5, d[1]*5, 0), 32.0)
    cams['AERIAL'] = ((-230, -330, 330), (0, -5, 0), 40.0)
    return cams


# ------------------------------------------------------------------ signs
def signs_to_mesh(signs, colls, r):
    named = [s for s in signs if s['provenance'].startswith('VERIFIED')]
    generic = [s for s in signs if not s['provenance'].startswith('VERIFIED')]
    r.shuffle(generic)
    cache = {}; dg = None
    for k, s in enumerate(named + generic[:320]):
        mname = 'sign_text_dark' if s['dark'] else 'sign_text'
        key = (s['text'], mname)
        if key not in cache:
            cu = bpy.data.curves.new('txt', 'FONT'); cu.body = s['text'][:30].upper(); cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
            cu.size = 1.0; cu.resolution_u = 2
            ob = bpy.data.objects.new('txt_tmp', cu); colls['signs'].objects.link(ob)
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); me.name = f"SIGN_{len(cache):03d}"; me.materials.clear(); me.materials.append(M(mname))
            bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
            w = max((v.co.x for v in me.vertices), default=0.5) - min((v.co.x for v in me.vertices), default=0)
            cache[key] = (me, max(w, 0.1))
        me, w = cache[key]
        sc = min(s['h'], s['w']/w)
        o = link_obj(f"SIGN_{k:04d}", me, colls['signs'], s['pos'], s['ang'], sc, {'text': s['text'], 'provenance': s['provenance']})
        o.rotation_euler = (math.pi/2, 0, s['ang'])
    log(f"signs: {len(named)} verified names, {min(320, len(generic))} generic texts")


# ------------------------------------------------------------------ traffic
def traffic(w, P, cams):
    r = w.r; data = w.data
    for c in cams.values():          # keep lenses clear
        if c[0][2] < 15: w.free(c[0][0], c[0][1], 3.5)
    inters = data['intersections']
    kinds = [('taxi', 46, 2.5), ('mototaxi', 27, 1.0), ('car', 18, 2.5), ('minibus', 6, 2.8), ('truck', 3, 3.3)]
    pick = lambda: r.choices(kinds, [k[1] for k in kinds])[0]
    for road in data['roads']:
        hw = road['highway']; wd = road['width']
        if hw == 'service': continue
        lanes = max(1, int(wd // 3.1))
        ow = road['oneway']
        dens = {'primary': (7.0, 17.0), 'tertiary': (9.0, 24.0), 'unclassified': (14.0, 40.0), 'residential': (18.0, 55.0)}.get(hw, (20, 60))
        pts = resample(road['coords'], 1.0)
        for ln in range(lanes if ow in ('yes', '-1') else 2):
            if ow in ('yes', '-1'):
                lat = -wd/2 + wd*(ln+0.5)/lanes; flip = -1 if ow == '-1' else 1
            else:
                lat = wd/4; flip = 1 if ln == 0 else -1
            s = r.uniform(0, 8)
            while s < len(pts):
                p, d = pts[int(s)]; d = (d[0]*flip, d[1]*flip)
                q = off(p, d, lat + r.gauss(0, 0.28))
                jam = any((q[0]-i['x'])**2 + (q[1]-i['y'])**2 < 26**2 for i in inters) and hw in ('primary', 'tertiary')
                cat, _, rad = pick()
                if w.inside(*q) and w.free(q[0], q[1], rad):
                    P.put(cat, 'vehicles', q, heading(d) + r.gauss(0, 0.13 if jam else 0.045), r, props_={'role': 'traffic', 'road_osm_id': road['osm_id']})
                    if jam and r.random() < 0.45:       # benskin squeezing between the lanes
                        m = off(q, d, r.choice([-1.5, 1.5]), r.uniform(-2, 2))
                        if w.ri.nearest(*m)[0] < -0.5 and w.free(m[0], m[1], 0.8):
                            P.put('mototaxi', 'vehicles', m, heading(d) + r.gauss(0, 0.12), r, props_={'role': 'traffic'})
                s += r.uniform(*dens)*(0.55 if jam else 1.0)
    # kerb-side parking on side streets (taxis loading / private cars)
    parking = []
    for road in data['roads']:
        if road['highway'] not in ('residential', 'unclassified', 'service'): continue
        for p, d in resample(road['coords'], 6.0):
            side = r.choice([-1, 1]); q = off(p, d, side*(road['width']/2 + 0.45))
            if not w.inside(*q) or w.in_building(*q, pad=1.0): continue
            parking.append({'x': round(q[0], 2), 'y': round(q[1], 2), 'heading': round(heading(d), 3)})
            # ni l'avant ni l'arrière sur une chaussée : sinon, au carrefour, la voiture barre la rue voisine
            clear = all(w.ri.nearest(*off(q, d, 0, along))[0] > 0.1 for along in (-2.2, 0, 2.2))
            if r.random() < 0.24 and clear and w.free(q[0], q[1], 2.3):
                P.put(r.choice(['car', 'car', 'taxi', 'moto_parked']), 'vehicles', q, heading((d[0]*side, d[1]*side)), r, props_={'role': 'parked'})
    return parking


# ------------------------------------------------------------------ street life
def street_furniture(w, P, colls):
    from core import MB
    r = w.r; wires = MB('OverheadCables'); npole = 0
    for road in w.data['roads']:
        if road['highway'] == 'service': continue
        lat = -(road['width']/2 + max(0.7, road['sidewalk']) - 0.25)
        prev = None
        for p, d in resample(road['coords'], 30.0):
            q = off(p, d, lat)
            if not w.inside(*q, m=0) or w.ri.nearest(*q)[0] < 0.25 or w.in_building(*q, pad=0.3) or not w.free(q[0], q[1], 0.5):
                prev = None; continue
            P.put('pole', 'props', q, heading(d), r); npole += 1
            if prev and math.dist(prev, q) < 40:
                for h, side in ((8.86, -0.72), (8.86, 0.72), (8.31, -0.52), (8.31, 0.52), (6.7, 0.15)):
                    a = Vector((*off(prev, d, side), h)); b = Vector((*off(q, d, side), h))
                    sag = r.uniform(0.25, 0.7)
                    wires.tube([a.lerp(b, i/6) + Vector((0, 0, -4*sag*(i/6)*(1-i/6))) for i in range(7)], 0.014, M('wire'), (0, 0, 0, 1), seg=3)
            prev = q
        if road['highway'] in ('primary', 'tertiary'):
            for p, d in resample(road['coords'], 38.0):
                q = off(p, d, road['width']/2 + 0.55)
                if w.inside(*q) and w.ri.nearest(*q)[0] > 0.2 and not w.in_building(*q, pad=0.3) and w.free(q[0], q[1], 0.5):
                    P.put('lamp', 'props', q, heading(d) + math.pi/2, r)
    wires.finish(colls['props'], props={'provenance': 'ARTISTIC'})
    log(f"poles {npole}")


def commerce(w, P):
    """Vendors, kiosks, bar terraces, moto-taxi stands along the pavements."""
    r = w.r; anchors = {'vendor': [], 'moto_stand': [], 'taxi_stand': []}
    # moto-taxi stands at intersection corners
    stands = 0
    for it in w.data['intersections']:
        if stands >= 9: break
        for road in w.data['roads']:
            if road['osm_id'] not in it['ways'] or road['highway'] == 'service': continue
            pts = resample(road['coords'], 1.0)
            i = min(range(len(pts)), key=lambda k: math.dist(pts[k][0], (it['x'], it['y'])))
            j = i + 11
            if j + 8 >= len(pts): continue
            n = 0
            for k in range(5):
                p, d = pts[j + k]; q = off(p, d, road['width']/2 - 0.35 + 0.9, 0.0)
                if w.in_building(*q, pad=0.5) or not w.inside(*q) or not w.free(q[0], q[1], 0.5): continue
                P.put('mototaxi' if k % 2 else 'moto_parked', 'vehicles', q, heading(right(d)) + r.gauss(0, 0.1), r, z=0.0, props_={'role': 'moto_stand'}); n += 1
            if n >= 2:
                stands += 1; anchors['moto_stand'].append({'x': round(pts[j+2][0][0], 2), 'y': round(pts[j+2][0][1], 2)}); break
    for road in w.data['roads']:
        if road['highway'] == 'service': continue
        busy = road['highway'] in ('primary', 'tertiary', 'unclassified')
        for p, d in resample(road['coords'], 5.5):
            for side in (-1, 1):
                if r.random() > (0.42 if busy else 0.24): continue
                lat = side*(road['width']/2 + r.uniform(1.3, 2.4))
                q = off(p, d, lat)
                median = w.other_road(q, road['osm_id'], p) < 5.0
                if median or not w.inside(*q, m=4) or w.ri.nearest(*q)[0] < 0.9 or w.in_building(*q, pad=1.0) or not w.free(q[0], q[1], 1.25): continue
                face = heading((d[0]*side, d[1]*side))          # front (+Y after rotation) looks at the road
                to_road = (-right(d)[0]*side, -right(d)[1]*side)
                rot = math.atan2(to_road[1], to_road[0]) - math.pi/2
                back = (q[0] - to_road[0]*0.85, q[1] - to_road[1]*0.85)
                z = 0.16
                kind = r.choices(['vendor', 'kiosk', 'terrace', 'clutter', 'people', 'tree'], [34, 8, 11, 22, 19, 6])[0]
                if kind == 'vendor':
                    P.put('stall', 'props', q, rot, r, z=z)
                    if r.random() < 0.75: P.put('parasol', 'props', back, r.uniform(0, 6), r, z=z)
                    if not w.in_building(*back): P.put('person_sit', 'people', back, rot, r, z=z, props_={'role': 'vendor'})
                    front = (q[0] + to_road[0]*0.3 + d[0]*1.0, q[1] + to_road[1]*0.3 + d[1]*1.0)
                    if r.random() < 0.5: P.put('person_stand', 'people', front, rot + math.pi + 0.5, r, z=z, props_={'role': 'customer'})
                    anchors['vendor'].append({'x': round(q[0], 2), 'y': round(q[1], 2)})
                elif kind == 'kiosk' and not w.in_building(*back, pad=0.6):
                    P.put('kiosk', 'props', q, rot, r, z=z)
                    P.put('person_stand', 'people', (q[0]+to_road[0]*1.3, q[1]+to_road[1]*1.3), rot + math.pi, r, z=z)
                elif kind == 'terrace':
                    P.put('table', 'props', q, 0, r, z=z)
                    for k in range(r.choice([2, 3, 4])):
                        a = k*math.tau/4 + 0.4
                        c = (q[0] + math.cos(a)*0.8, q[1] + math.sin(a)*0.8)
                        if w.in_building(*c): continue
                        P.put('chair', 'props', c, a + math.pi/2, r, z=z)
                        if r.random() < 0.6: P.put('person_sit', 'people', c, a + math.pi/2, r, z=z-0.02)
                    if r.random() < 0.6: P.put('parasol', 'props', q, 0.3, r, z=z)
                elif kind == 'clutter':
                    P.put(r.choice(['jerrycans', 'crates', 'generator', 'bin', 'rubbish', 'crates', 'bin']), 'props', q, rot + r.gauss(0, 0.2), r, z=z)
                elif kind == 'people':
                    for k in range(r.choice([2, 2, 3])):
                        a = r.uniform(0, 6.28); c = (q[0] + math.cos(a)*0.55, q[1] + math.sin(a)*0.55)
                        if not w.in_building(*c): P.put('person_stand', 'people', c, a + math.pi/2, r, z=z)
                elif kind == 'tree':
                    P.put(r.choice(['palm', 'tree']), 'vegetation', q, r.uniform(0, 6), r, scale=r.uniform(0.65, 0.95))
    # walkers
    for road in w.data['roads']:
        if road['highway'] == 'service': continue
        for p, d in resample(road['coords'], 4.0):
            for side in (-1, 1):
                if r.random() > 0.2: continue
                q = off(p, d, side*(road['width']/2 + r.uniform(0.5, max(0.8, road['sidewalk']))))
                if not w.inside(*q) or w.ri.nearest(*q)[0] < 0.3 or w.in_building(*q, pad=0.4) or not w.free(q[0], q[1], 0.35): continue
                cat = r.choices(['person_walk', 'person_carry', 'person_stand'], [70, 12, 18])[0]
                flip = r.choice([-1, 1])
                P.put(cat, 'people', q, heading((d[0]*flip, d[1]*flip)), r, z=0.16, scale=r.uniform(0.94, 1.04))
    # taxi loading zones next to verified points of interest along main streets
    for poi in w.data['pois']:
        if poi['class'] not in ('bank', 'supermarket', 'pharmacy', 'marketplace', 'fuel'): continue
        d_, road = w.ri.nearest(poi['x'], poi['y'])
        if road is None or d_ > 30: continue
        anchors['taxi_stand'].append({'x': poi['x'], 'y': poi['y'], 'near': poi['name'], 'road_osm_id': road['osm_id'], 'provenance': 'ARTISTIC (position near VERIFIED POI)'})
    return anchors


def vegetation(w, P):
    r = w.r; n = 0
    for t in w.data['misc']:
        if t['kind'] != 'tree': continue
        q = (t['x'], t['y'])
        if w.ri.nearest(*q)[0] < 0.6 or w.in_building(*q) or not w.free(q[0], q[1], 1.0): continue
        cat = 'palm' if r.random() < 0.3 else 'tree'
        P.put(cat, 'vegetation', q, r.uniform(0, 6.28), r, scale=r.uniform(0.75, 1.1), props_={'provenance': 'VERIFIED position (OSM natural=tree), ARTISTIC species', 'osm_id': t['osm_id']}); n += 1
    H = w.H; k = 0
    while k < 2600:
        x, y = r.uniform(-H, H), r.uniform(-H, H); k += 1
        if w.ri.nearest(x, y)[0] < 2.5 or w.in_building(x, y, pad=1.0) or not w.free(x, y, 0.6): continue
        cat = r.choices(['grass', 'shrub', 'tree', 'palm'], [62, 25, 8, 5])[0]
        P.put(cat, 'vegetation', (x, y), r.uniform(0, 6.28), r, scale=r.uniform(0.7, 1.15))
    log(f"OSM trees planted {n}")


def events(w, P, parking):
    """Set dressing + anchors for future gameplay events (road works, breakdown, dispute, flooding)."""
    r = w.r; anchors = []
    side = [x for x in w.data['roads'] if x['highway'] in ('unclassified', 'residential') and len(resample(x['coords'], 1.0)) > 60]
    side.sort(key=lambda x: min(math.hypot(*c) for c in x['coords']))
    if side:
        road = side[0]; pts = resample(road['coords'], 1.0); base = len(pts)//2
        for i in range(0, 12, 3):
            p, d = pts[base+i]; q = off(p, d, road['width']/2 - 1.6)
            P.put('barrier', 'props', q, heading(d) + math.pi/2, r, props_={'event': 'roadworks'})
        for i in (-2, -4, 14):
            p, d = pts[base+i]; P.put('cone', 'props', off(p, d, road['width']/2 - 1.6), 0, r)
        p, d = pts[base+4]; P.put('heap', 'props', off(p, d, road['width']/2 - 0.7), 0.4, r, idx=0)
        p, d = pts[base+8]; P.put('heap', 'props', off(p, d, road['width']/2 - 0.7), 1.4, r, idx=1)
        P.put('person_stand', 'people', off(p, d, road['width']/2 - 0.2), 0, r)
        anchors.append({'type': 'roadworks', 'x': round(pts[base+5][0][0], 2), 'y': round(pts[base+5][0][1], 2)})
    if len(side) > 1:
        road = side[1]; pts = resample(road['coords'], 1.0); p, d = pts[len(pts)//3]
        q = off(p, d, road['width']/2 - 1.0)
        P.put('taxi', 'vehicles', q, heading(d) + 0.12, r, idx=4, props_={'event': 'breakdown'})
        for a in (2.8, 3.6):
            P.put('person_stand', 'people', off(q, d, 0.6, a), heading(d) + math.pi, r)
        anchors.append({'type': 'breakdown', 'x': round(q[0], 2), 'y': round(q[1], 2)})
    for it in w.data['intersections'][:4]:
        anchors.append({'type': 'traffic_jam', 'x': it['x'], 'y': it['y'], 'radius': 26})
    for it in w.data['intersections'][4:6]:
        anchors.append({'type': 'driver_dispute', 'x': it['x'], 'y': it['y']})
    return anchors


def navdata(w, parking, anchors, events_, puddles, colls):
    """Road graph + gameplay anchors, exported as JSON and as empties."""
    nodes, edges, idx = [], [], {}
    def node(p, kind):
        k = (round(p[0], 1), round(p[1], 1))
        if k not in idx:
            idx[k] = len(nodes); nodes.append({'id': idx[k], 'x': k[0], 'y': k[1], 'kind': kind})
        return idx[k]
    jun = [(i['x'], i['y']) for i in w.data['intersections']]
    for road in w.data['roads']:
        c = road['coords']; seg = [c[0]]
        for i in range(1, len(c)):
            seg.append(c[i])
            is_j = any(math.dist(c[i], j) < 0.3 for j in jun)
            if is_j or i == len(c)-1:
                if len(seg) > 1:
                    edges.append({'from': node(seg[0], 'junction'), 'to': node(seg[-1], 'junction' if is_j else 'end'), 'road_osm_id': road['osm_id'],
                                  'name': road['name'], 'class': road['highway'], 'oneway': road['oneway'], 'width': road['width'], 'polyline': seg})
                seg = [c[i]]
    H = w.H
    for n in nodes:
        if max(abs(n['x']), abs(n['y'])) > H-1.5: n['kind'] = 'spawn'
    peds = [{'x': round(o.location.x, 2), 'y': round(o.location.y, 2), 'asset': o['asset']} for o in colls['people'].objects]
    out = {'units': 'metres', 'origin': 'see data/processed/akwa_local.json meta', 'traffic_side': 'right',
           'nodes': nodes, 'edges': edges, 'parking': parking, **anchors, 'events': events_,
           'flood_points': [{'x': round(p[0], 2), 'y': round(p[1], 2)} for p in puddles], 'character_slots': peds}
    (ROOT / 'game/assets/akwa_navdata.json').write_text(json.dumps(out, separators=(',', ':')))
    def empty(name, x, y, props_):
        e = bpy.data.objects.new(name, None); colls['interactive'].objects.link(e); e.location = (x, y, 0.2); e.empty_display_size = 1.0
        for k, v in props_.items():
            if v is not None: e[k] = v
    for n in nodes: empty(f"NAV_{n['id']:03d}_{n['kind']}", n['x'], n['y'], {'nav': n['kind']})
    for k in ('taxi_stand', 'moto_stand'):
        for i, a in enumerate(anchors[k]): empty(f"ANCHOR_{k}_{i:02d}", a['x'], a['y'], {'anchor': k})
    for i, a in enumerate(events_): empty(f"EVENT_{a['type']}_{i:02d}", a['x'], a['y'], {'event': a['type']})
    log(f"navdata: {len(nodes)} nodes, {len(edges)} edges, {len(parking)} parking, {len(events_)} events")


def populate(data, cfg, ri, signs, binfo, loose_pois, puddles):
    r = random.Random(cfg['seed'])
    lib = coll('ASSET_LIBRARY')
    colls = {k: coll(v) for k, v in (('vehicles', 'VEHICLES'), ('props', 'PROPS'), ('vegetation', 'VEGETATION'), ('people', 'CHARACTERS_PROXY'),
                                     ('interactive', 'INTERACTIVE'), ('signs', 'SIGNS'))}
    templates = {**vehicles.build_templates(lib), **props.build_templates(lib)}
    # templates sit far below ground and hidden; instances share their mesh data
    for o in lib.objects:
        o.location = (0, 0, -100); o.hide_render = True; o.hide_viewport = True
    w = World(data, ri, cfg['seed']); P = Placer(templates, colls)
    cams = plan_cameras(data)
    signs_to_mesh(signs, colls, r)
    parking = traffic(w, P, cams)
    events_ = events(w, P, parking)
    street_furniture(w, P, colls)
    anchors = commerce(w, P)
    vegetation(w, P)
    navdata(w, parking, anchors, events_, puddles, colls)
    log('instances ' + ', '.join(f"{k} {v}" for k, v in sorted(P.n.items())))
    return cams

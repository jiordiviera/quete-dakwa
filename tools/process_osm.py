"""OSM Overpass extract -> GeoJSON (WGS84) + local-metre JSON for Blender.
Run: tools/.venv/bin/python tools/process_osm.py
Provenance: VERIFIED (OSM geometry/tags), ESTIMATED (heights/widths by rules), ARTISTIC (not here)."""
import json, random, collections, math
from pyproj import Transformer
from shapely.geometry import Polygon, LineString, Point, box, mapping, shape
from shapely.ops import unary_union, linemerge, polygonize, transform as sh_transform
from shapely.validation import make_valid

cfg = json.load(open('config/akwa.json'))
fwd = Transformer.from_crs(4326, cfg['crs_metric'], always_xy=True)
inv = Transformer.from_crs(cfg['crs_metric'], 4326, always_xy=True)
ox, oy = fwd.transform(cfg['center_wgs84']['lon'], cfg['center_wgs84']['lat'])
H = cfg['half_size_m']
AOI = box(-H, -H, H, H)
raw = json.load(open(cfg['source_extract']))
base_ts = raw['osm3s']['timestamp_osm_base']
els = raw['elements']

def loc(pts): return [(fwd.transform(p['lon'], p['lat'])[0]-ox, fwd.transform(p['lon'], p['lat'])[1]-oy) for p in pts]
def to_wgs(g): return sh_transform(lambda x, y, z=None: inv.transform(x+ox, y+oy), g)
def rnd(g, n=2):
    from shapely import set_precision
    return g

def way_poly(e):
    g = e.get('geometry')
    if not g or len(g) < 4: return None
    p = Polygon(loc(g))
    if not p.is_valid: p = make_valid(p)
    return p

def rel_poly(e):
    outers, inners = [], []
    for m in e.get('members', []):
        if m.get('type') != 'way' or not m.get('geometry'): continue
        (inners if m.get('role') == 'inner' else outers).append(LineString(loc(m['geometry'])))
    if not outers: return None
    po = list(polygonize(linemerge(outers)))
    if not po: return None
    p = unary_union(po)
    if inners:
        pi = list(polygonize(linemerge(inners)))
        if pi: p = p.difference(unary_union(pi))
    if not p.is_valid: p = make_valid(p)
    return p

def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    if g.geom_type in ('MultiPolygon', 'GeometryCollection'):
        return [q for s in g.geoms for q in polys(s)]
    return []

def tag_subset(tg, keys): return {k: tg[k] for k in keys if k in tg}

# ---------- roads ----------
road_els = [e for e in els if e['type']=='way' and 'highway' in e.get('tags', {}) and e.get('geometry')]
SKIP_HW = {'footway','path','steps','pedestrian','cycleway','proposed','construction','track','corridor'}
node_use = collections.defaultdict(list)
roads_local, roads_gj = [], []
for e in road_els:
    tg = e['tags']; hw = tg['highway']
    if hw in SKIP_HW or tg.get('area') == 'yes': continue
    ls = LineString(loc(e['geometry']))
    c = ls.intersection(AOI)
    if c.is_empty: continue
    parts = [c] if c.geom_type == 'LineString' else [s for s in getattr(c, 'geoms', []) if s.geom_type == 'LineString']
    lanes = tg.get('lanes')
    if hw not in cfg['road_widths_m']: width, wsrc = 5.0, 'ESTIMATED'
    elif lanes and lanes.isdigit(): width, wsrc = max(3.0, int(lanes)*3.3), 'ESTIMATED'
    else: width, wsrc = cfg['road_widths_m'][hw], 'ESTIMATED'
    for n in e['nodes']: node_use[n].append(e['id'])
    for i, p in enumerate(parts):
        if p.length < 1: continue
        roads_local.append({'osm_id': e['id'], 'name': tg.get('name'), 'highway': hw, 'oneway': tg.get('oneway'),
            'surface': tg.get('surface'), 'width': width, 'sidewalk': cfg['sidewalk_width_m'].get(hw, 1.2), 'coords': [list(map(lambda v: round(v, 3), c_)) for c_ in p.coords]})
        roads_gj.append({'type': 'Feature', 'geometry': mapping(sh_transform(lambda x, y, z=None: (round(inv.transform(x+ox, y+oy)[0], 7), round(inv.transform(x+ox, y+oy)[1], 7)), p)),
            'properties': {'osm_type': 'way', 'osm_id': e['id'], 'highway': hw, 'name': tg.get('name'), 'surface': tg.get('surface'), 'lanes': lanes, 'oneway': tg.get('oneway'),
                           'width_m': width, 'provenance_geometry': 'VERIFIED', 'provenance_width': wsrc if not lanes else 'ESTIMATED(lanes)'}})

# intersections: nodes shared by >=3 way-ends or by differently named ways
node_xy = {}
for e in road_els:
    for n, p in zip(e['nodes'], e['geometry']): node_xy[n] = p
names = {e['id']: e['tags'].get('name') for e in road_els}
inters = []
for n, ws in node_use.items():
    ws = list(set(ws))
    if len(ws) >= 3 or (len(ws) == 2 and names[ws[0]] != names[ws[1]]):
        x, y = loc([node_xy[n]])[0]
        if abs(x) <= H and abs(y) <= H: inters.append({'node_id': n, 'x': round(x, 2), 'y': round(y, 2), 'ways': ws, 'names': sorted({names[w] or '?' for w in ws})})

# ---------- buildings ----------
rng = random.Random(cfg['seed'])
b_local, b_gj = [], []
for e in els:
    tg = e.get('tags', {})
    if 'building' not in tg: continue
    if e['type'] == 'way': p = way_poly(e)
    elif e['type'] == 'relation': p = rel_poly(e)
    else: continue
    if p is None or p.is_empty: continue
    p = p.intersection(AOI)
    for q in polys(p):
        if q.area < 12: continue
        q = q.simplify(0.15)
        if q.is_empty or not q.is_valid or q.geom_type != 'Polygon': continue
        from shapely.geometry.polygon import orient
        q = orient(q, 1.0)
        r = random.Random(f"{cfg['seed']}-{e['id']}")
        hv = tg.get('height'); lv = tg.get('building:levels')
        try:
            if hv: h, hs = float(hv.split()[0]), 'VERIFIED'
            elif lv: h, hs = float(lv)*3.2 + 1.0, 'ESTIMATED(levels)'
            else:
                a = q.area
                lev = r.choice([1,1,2]) if a < 60 else r.choice([1,2,2,3]) if a < 150 else r.choice([2,3,3,4,5]) if a < 400 else r.choice([3,4,5,6,8])
                h, hs = lev*3.2 + 1.0, 'ESTIMATED(footprint_rule)'
        except ValueError: h, hs = 7.0, 'ESTIMATED(default)'
        lev_n = max(1, round((h-1.0)/3.2))
        b_local.append({'osm_id': e['id'], 'osm_type': e['type'], 'height': round(h, 2), 'height_src': hs, 'levels': lev_n,
            'btype': tg.get('building'), 'name': tg.get('name'), 'shop': tg.get('shop'), 'amenity': tg.get('amenity'), 'roof': tg.get('roof:shape'),
            'ext': [[round(a, 3), round(b, 3)] for a, b in q.exterior.coords][:-1],
            'holes': [[[round(a, 3), round(b, 3)] for a, b in i.coords][:-1] for i in q.interiors]})
        b_gj.append({'type': 'Feature', 'geometry': mapping(to_wgs(q)), 'properties': {'osm_type': e['type'], 'osm_id': e['id'], 'building': tg.get('building'), 'name': tg.get('name'),
            'building:levels': lv, 'height_m': round(h, 2), 'provenance_geometry': 'VERIFIED', 'provenance_height': hs}})

# edge flags: party wall (touching another building) and distance to nearest road centre line
_rl = [LineString(r['coords']) for r in roads_local]
_bp = [Polygon(b['ext']) for b in b_local]
for i, b in enumerate(b_local):
    ex = b['ext']; edges = []
    for j in range(len(ex)):
        a, c = ex[j], ex[(j+1) % len(ex)]
        mid = Point((a[0]+c[0])/2, (a[1]+c[1])/2)
        party = any(k != i and _bp[k].distance(mid) < 0.4 for k in range(len(_bp)) if abs(_bp[k].centroid.x-mid.x) < 80 and abs(_bp[k].centroid.y-mid.y) < 80)
        d = min((l.distance(mid) for l in _rl), default=99)
        edges.append({'party': bool(party), 'road_dist': round(d, 2)})
    b['edges'] = edges

# ---------- POIs / misc ----------
pois, misc = [], []
bpoly = [Polygon(b['ext']) for b in b_local]
def inside(x, y): return abs(x) <= H and abs(y) <= H
for e in els:
    tg = e.get('tags', {})
    if e['type'] == 'node':
        x, y = loc([e])[0]
    elif e.get('geometry'):
        pts = loc(e['geometry']); x = sum(p[0] for p in pts)/len(pts); y = sum(p[1] for p in pts)/len(pts)
    else: continue
    if not inside(x, y): continue
    kind = None
    if 'shop' in tg or 'amenity' in tg: kind = 'poi'
    elif tg.get('highway') in ('traffic_signals', 'bus_stop', 'crossing') and e['type'] == 'node': kind = 'street'
    elif tg.get('natural') == 'tree': kind = 'tree'
    elif 'barrier' in tg and e['type']=='way': kind = 'barrier'
    elif 'waterway' in tg: kind = 'waterway'
    if not kind: continue
    rec = {'kind': kind, 'osm_type': e['type'], 'osm_id': e['id'], 'x': round(x, 2), 'y': round(y, 2), 'name': tg.get('name'),
           'class': tg.get('shop') or tg.get('amenity') or tg.get('highway') or tg.get('natural') or tg.get('barrier') or tg.get('waterway'), 'provenance': 'VERIFIED'}
    (pois if kind == 'poi' else misc).append(rec)
lon_lat = lambda r: inv.transform(r['x']+ox, r['y']+oy)
def pt_gj(r): return {'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(c, 7) for c in lon_lat(r)]}, 'properties': r}

lines = []
for e in els:
    tg = e.get('tags', {})
    if e['type'] != 'way' or not e.get('geometry'): continue
    k = 'drain' if tg.get('waterway') in ('drain', 'ditch', 'stream', 'canal') else ('wall' if tg.get('barrier') in ('wall', 'retaining_wall', 'fence', 'hedge') else None)
    if not k: continue
    c = LineString(loc(e['geometry'])).intersection(AOI)
    for part in ([c] if c.geom_type == 'LineString' else [g for g in getattr(c, 'geoms', []) if g.geom_type == 'LineString']):
        if part.length > 1.5: lines.append({'kind': k, 'osm_id': e['id'], 'class': tg.get('barrier') or tg.get('waterway'), 'coords': [[round(a, 2), round(b, 2)] for a, b in part.coords], 'provenance': 'VERIFIED'})
print('lines', collections.Counter(l['kind'] for l in lines))

# context ring: low-detail footprints + roads outside the AOI (horizon filler only)
RING = box(-650, -650, 650, 650).difference(AOI)
ctx_b, ctx_r = [], []
for e in els:
    tg = e.get('tags', {})
    if 'building' in tg and e['type'] == 'way':
        p = way_poly(e)
        if p is None or p.geom_type != 'Polygon' or p.area < 30 or not RING.contains(p): continue
        q = p.simplify(0.8)
        if q.geom_type != 'Polygon' or q.is_empty: continue
        ctx_b.append({'osm_id': e['id'], 'ext': [[round(a, 1), round(b, 1)] for a, b in q.exterior.coords][:-1]})
    elif tg.get('highway') in cfg['road_widths_m'] and e.get('geometry'):
        c = LineString(loc(e['geometry'])).intersection(RING)
        for part in ([c] if c.geom_type == 'LineString' else [g for g in getattr(c, 'geoms', []) if g.geom_type == 'LineString']):
            if part.length > 2: ctx_r.append({'width': cfg['road_widths_m'][tg['highway']], 'coords': [[round(a, 2), round(b, 2)] for a, b in part.coords]})
print('context', len(ctx_b), len(ctx_r))

# ---------- derived surfaces (local) ----------
road_polys = unary_union([LineString(r['coords']).buffer(r['width']/2, cap_style=2, join_style=1) for r in roads_local]).intersection(AOI)
sw_outer = unary_union([LineString(r['coords']).buffer(r['width']/2 + r['sidewalk'], cap_style=2, join_style=1) for r in roads_local if r['sidewalk'] > 0])
bunion = unary_union(bpoly).buffer(0.01)
sidewalk = sw_outer.difference(road_polys).difference(bunion).intersection(AOI)
def ser(g): return [{'ext': [[round(a, 3), round(b, 3)] for a, b in q.exterior.coords][:-1], 'holes': [[[round(a, 3), round(b, 3)] for a, b in i.coords][:-1] for i in q.interiors]} for q in polys(g) if q.area > 0.5]
out = {'meta': {'origin_utm': [ox, oy], 'crs': cfg['crs_metric'], 'center_wgs84': cfg['center_wgs84'], 'half_size_m': H, 'osm_base_timestamp': base_ts,
                'attribution': 'Contains data (c) OpenStreetMap contributors, ODbL 1.0'},
       'roads': roads_local, 'intersections': inters, 'buildings': b_local, 'pois': pois, 'misc': misc,
       'lines': lines, 'context_buildings': ctx_b, 'context_roads': ctx_r, 'road_surface': ser(road_polys), 'sidewalk': ser(sidewalk)}
def wr(name, feats):
    json.dump({'type': 'FeatureCollection', 'name': name, 'metadata': {'attribution': '(c) OpenStreetMap contributors, ODbL', 'osm_base_timestamp': base_ts}, 'features': feats}, open(f'data/geojson/{name}.geojson', 'w'))
wr('akwa-roads', roads_gj); wr('akwa-buildings', b_gj); wr('akwa-pois', [pt_gj(r) for r in pois]); wr('akwa-misc', [pt_gj(r) for r in misc])

# Dans le jeu, aucun vrai nom de commerce ni de bâtiment : noms inventés (ARTISTIC). Les geojson gardent OSM.
invented = json.load(open('config/noms_inventes.json'))
for r in pois + b_local + misc:
    if r.get('name'):
        if r['name'] not in invented: print('sans nom inventé, masqué :', r['name'])
        r['name'], r['name_provenance'] = invented.get(r['name']), 'ARTISTIC'
json.dump(out, open('data/processed/akwa_local.json', 'w'), separators=(',', ':'))
bb = [round(v, 5) for v in (*inv.transform(ox-H, oy-H), *inv.transform(ox+H, oy+H))]
print('roads', len(roads_local), 'inters', len(inters), 'buildings', len(b_local), 'pois', len(pois), 'misc', collections.Counter(m['kind'] for m in misc), 'bbox lon/lat', bb)
print('height src', collections.Counter(b['height_src'] for b in b_local))
print('road classes', collections.Counter(r['highway'] for r in roads_local))

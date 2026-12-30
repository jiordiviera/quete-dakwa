"""Export spatially batched facade layers from the existing window and shop layout.

Usage: blender -b --python-exit-code 1 --python blender/scripts/build_district_facades.py -- /tmp/akwa-facades.jpg
"""
import math
from pathlib import Path
import sys
import bpy

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'blender/generators'))
sys.dont_write_bytecode = True
import buildings
import core
import export
from hero_facades import HERO_IDS

# Route centers from the existing mission staging area (Blender XY coordinates).
MISSION_AREAS = ((80, 118.5), (66, 104), (20, 70))
CHUNK = {'base': 48, 'close': 24}


def distance_sq(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx*dx + dy*dy or 1)))
    return (p[0] - a[0] - t*dx)**2 + (p[1] - a[1] - t*dy)**2


def build(data, atlas_path):
    image = bpy.data.images.load(str(atlas_path))
    image.name = 'Akwa district facade atlas'
    image.pack()
    material = core.mat('district_atlas', color=(1, 1, 1), rough=.84, image=image, vcol=True)
    material.use_backface_culling = True
    corridors = [(a, b) for road in data['roads'] if road['highway'] in ('primary', 'secondary', 'tertiary')
                 for a, b in zip(road['coords'], road['coords'][1:])]
    chunks = {}

    def panel(tier, osm_id, points, tile, color=(1, 1, 1, 1)):
        size = CHUNK[tier]
        x, y = (math.floor(sum(p[i] for p in points) / 4 / size) for i in (0, 1))
        key = (tier, x, y)
        if key not in chunks:
            chunks[key] = core.MB(f'FACADE_{tier}_{x}_{y}'), set()
        mesh, ids = chunks[key]
        ids.add(osm_id)
        # Work in chunk coordinates to preserve precise decal offsets in Draco.
        local = [(p[0] - x*size, p[1] - y*size, p[2]) for p in points]
        uv = mesh.bm.loops.layers.uv.verify()
        mesh.col = mesh.bm.loops.layers.float_color['Col']
        face = mesh.poly(local, material, color)
        u0, u1 = (tile % 8 + .035)/8, (tile % 8 + .965)/8
        v0, v1 = (7 - tile//8 + .035)/8, (7 - tile//8 + .965)/8
        for loop, co in zip(face.loops, [(u0,v0), (u1,v0), (u1,v1), (u0,v1)]):
            loop[uv].uv = co

    def collect(building, source, paint, shops):
        osm_id = building['osm_id']
        if osm_id in HERO_IDS:
            return

        def front(tier, edge, a, b, low, high, depth, tile, color=(1, 1, 1, 1)):
            panel(tier, osm_id, [edge.P(a, low, depth), edge.P(b, low, depth),
                                 edge.P(b, high, depth), edge.P(a, high, depth)], tile, color)

        ring = building['ext']
        edges = [(buildings.Edge(a, ring[(i+1) % len(ring)]), meta) for i, (a, meta) in
                 enumerate(zip(ring, building['edges']))]
        exposed = [(edge, meta) for edge, meta in edges if not meta['party'] and edge.L >= .4]
        if not exposed:
            # Tiny infill footprints can be marked party on every edge.
            exposed = [min(edges, key=lambda pair: pair[1]['road_dist'])]
        tint = core.mix((1, 1, 1, 1), paint, .28)
        for edge, _ in exposed:
            inset = min(.08, edge.L/4)
            front('base', edge, inset, edge.L-inset, .01, .13, .008, osm_id % 4, tint)
        for face in source.bm.faces:
            name = source.mats[face.material_index].name
            if name not in ('MAT_glass', 'MAT_glass_modern'):
                continue
            a, b, c, d = (v.co for v in face.verts)
            direction = (b-a).cross(d-a).normalized()
            span = (b-a).length
            if span < .3:
                continue
            # Keep grilles and mullions in front of the layer. Break wide panes
            # into sections so their reflected bands don't stretch across a block.
            count = math.ceil(span/2.5) if name == 'MAT_glass_modern' else 1
            inset = direction * .004
            for i in range(count):
                lo, hi = i/count, (i+1)/count
                points = [a.lerp(b, lo), a.lerp(b, hi), d.lerp(c, hi), d.lerp(c, lo)]
                tile = (8 if name == 'MAT_glass_modern' else 4) + (osm_id+i) % 4
                panel('base', osm_id, [p + inset for p in points], tile)
        for index, (edge, a, b, kind, title, named) in enumerate(shops):
            position = edge.P((a+b)/2, 0)
            mission = any((position.x-x)**2 + (position.y-y)**2 < 38**2 for x, y in MISSION_AREAS)
            arterial = any(distance_sq(position, start, end) < 23**2 for start, end in corridors)
            # Preserve the existing shop identity: a secondary fascia must never contradict the main board.
            categories = {'ALIMENTATION':17, 'SALON DE COIFFURE':20, 'PRÊT-À-PORTER':21, 'COSMÉTIQUES':22, 'BOUTIQUE':23, 'QUINCAILLERIE':24, 'ÉLECTROMÉNAGER':25, 'PIÈCES AUTO':26, 'PHOTOCOPIE':28, 'MOBILE MONEY':29, "TRANSFERT D'ARGENT":30, 'BUVETTE':31}
            if named:
                tile = 33  # neutral welcome banner under a named POI
            elif title:
                tile = categories.get(title, 33)
            else:
                choices = {'open':(16,17,18,19,31), 'vitrine':(21,22,23,29), 'shutter':(23,24,25,26), 'door':(27,28,30)}[kind]
                tile = choices[(osm_id+index*7)%len(choices)]
            # Broad fascia below the original sign board. Original named POI lettering stays.
            front('base', edge, a+.14, b-.14, 2.26, 2.60, .084, tile)
            if not (mission or arterial):
                continue
            front('close', edge, a+.11, a+.53, .49, .75, .094, 32 + index % 2)
            for x in (a+.04, b-.10):
                front('close', edge, x, x+.065, .18, 2.64, .102, 12 + osm_id % 4)
            # Projecting sill with a visible upper and outer face.
            front('close', edge, a, b, .16, .225, .185, 12 + osm_id % 4)
            points = [edge.P(a, .225, .185), edge.P(b, .225, .185),
                      edge.P(b, .225, .025), edge.P(a, .225, .025)]
            panel('close', osm_id, points, 12 + osm_id % 4)
            if kind == 'vitrine':
                front('close', edge, a+.10, b-.10, 1.14, 1.17, .086, 12 + osm_id % 4)

    buildings.build_buildings(data, core.load_cfg(), collect_facade=collect)
    for (tier, x, y), (mesh, ids) in sorted(chunks.items()):
        size = CHUNK[tier]
        mesh.finish(bpy.context.scene.collection, loc=(x*size, y*size, 0),
                    props={'facadeTier': tier, 'osmIds': sorted(ids)})


bpy.ops.wm.read_factory_settings(use_empty=True)
data = core.load_data()
build(data, Path(sys.argv[sys.argv.index('--') + 1]))
export.export_all(data, ROOT / 'web/public/art/district-facades.glb')

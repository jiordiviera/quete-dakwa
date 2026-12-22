#!/usr/bin/env python3
"""Catalogue the project's own template assets from the exported GLB.

Reads only the GLB JSON chunk (no Blender needed) and writes
blender/assets/catalog.json. Characters are left out while they are being reworked.
"""
import json
import re
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GLB = ROOT / 'blender/exports/AKWA_PREVIEW.glb'
OUT = ROOT / 'blender/assets/catalog.json'
PREFIXES = {'VEH_': 'vehicle', 'PROP_': 'prop', 'VEG_': 'vegetation'}
NAME = re.compile(r'^(VEH|PROP|VEG)_')


def gltf_json(path):
    with path.open('rb') as f:
        magic, _, _ = struct.unpack('<4sII', f.read(12))
        length, kind = struct.unpack('<I4s', f.read(8))
        if magic != b'glTF' or kind != b'JSON':
            raise ValueError(f'{path} is not a binary glTF')
        return json.loads(f.read(length))


def main():
    g = gltf_json(GLB)
    acc = g['accessors']
    assets = {}
    for mesh in g.get('meshes', []):
        name = mesh.get('name', '').split('.')[0]
        if not NAME.match(name) or name in assets:
            continue
        lo, hi, tris = [1e9] * 3, [-1e9] * 3, 0
        for prim in mesh['primitives']:
            pos = acc[prim['attributes']['POSITION']]
            lo = [min(a, b) for a, b in zip(lo, pos['min'])]
            hi = [max(a, b) for a, b in zip(hi, pos['max'])]
            tris += acc[prim.get('indices', prim['attributes']['POSITION'])]['count'] // 3
        w, h, d = (round(b - a, 2) for a, b in zip(lo, hi))  # glTF is Y-up
        assets[name] = {
            'id': name,
            'type': PREFIXES[name.split('_')[0] + '_'],
            'dimensions_m': {'width': w, 'height': h, 'depth': d},
            'triangles': tris,
            'license': 'project_owned',
            'source': 'procedural (blender/generators)',
            'file': 'blender/exports/AKWA_PREVIEW.glb',
        }
    out = {'generated_from': GLB.name, 'note': 'Characters excluded (rework in progress).',
           'count': len(assets), 'assets': [assets[k] for k in sorted(assets)]}
    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False) + '\n')
    print(f'{len(assets)} assets -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()

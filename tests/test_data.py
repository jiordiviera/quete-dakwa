"""Checks on generated data. Run: python3 -m unittest discover -s tests"""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load(rel):
    return json.loads((ROOT / rel).read_text())


class GeoJson(unittest.TestCase):
    def check(self, name):
        fc = load(f'data/geojson/akwa-{name}.geojson')
        self.assertEqual(fc['type'], 'FeatureCollection')
        self.assertIn('OpenStreetMap', fc['metadata']['attribution'])
        self.assertTrue(fc['features'])
        return fc['features']

    def test_roads_say_width_is_not_official(self):
        for f in self.check('roads'):
            p = f['properties']
            self.assertEqual(p['provenance_geometry'], 'VERIFIED')
            self.assertGreater(p['width_m'], 0)
            self.assertIn('provenance_width', p)

    def test_buildings_heights_carry_provenance(self):
        for f in self.check('buildings'):
            p = f['properties']
            self.assertGreater(p['height_m'], 0)
            self.assertTrue(p['provenance_height'])
            ring = f['geometry']['coordinates'][0]
            self.assertEqual(ring[0], ring[-1])

    def test_coordinates_stay_around_akwa(self):
        for f in self.check('roads'):
            for lon, lat in f['geometry']['coordinates']:
                self.assertTrue(9.68 < lon < 9.72 and 4.03 < lat < 4.07, (lon, lat))


class Audio(unittest.TestCase):
    def setUp(self):
        self.cat = load('audio/scripts/catalogue.json')
        self.items = self.cat['dialogue'] + self.cat['sfx']

    def test_ids_unique(self):
        ids = [i['id'] for i in self.items]
        self.assertEqual(len(ids), len(set(ids)))

    def test_every_resource_has_provenance(self):
        for i in self.items:
            for key in ('generation_id', 'model', 'source', 'license', 'validation'):
                self.assertTrue(i.get(key), (i['id'], key))

    def test_dialogues_use_listed_voices(self):
        for d in self.cat['dialogue']:
            self.assertIn(d['voice'], self.cat['voices'])


class Assets(unittest.TestCase):
    def test_catalog(self):
        cat = load('blender/assets/catalog.json')
        self.assertEqual(cat['count'], len(cat['assets']))
        for a in cat['assets']:
            self.assertEqual(a['license'], 'project_owned')
            self.assertGreater(a['triangles'], 0)


class Characters(unittest.TestCase):
    def test_rigged_glbs_have_skeleton_and_clips(self):
        folder = ROOT / 'game/assets/characters'
        index = load('game/assets/characters/index.json')
        self.assertTrue(index['files'])
        for name in index['files']:
            data = (folder / name).read_bytes()
            self.assertEqual(data[:4], b'glTF', name)
            gltf = json.loads(data[20:20 + int.from_bytes(data[12:16], 'little')])
            self.assertEqual(len(gltf['skins']), 1, name)
            self.assertEqual(sorted(a['name'] for a in gltf['animations']), sorted(index['clips']), name)


class Interactions(unittest.TestCase):
    def test_spoken_lines_have_text_and_audio_file(self):
        catalogue = load('audio/scripts/catalogue.json')
        sounds = {s['id']: s for s in catalogue['dialogue'] + catalogue['sfx']}
        source = (ROOT / 'tools/viewer/interact.js').read_text()
        used = re.findall(r"'((?:dlg|sfx)_[a-z]+_\d+)'", source)
        self.assertGreaterEqual(len(used), 10)
        for sound_id in used:
            self.assertIn(sound_id, sounds)
            self.assertTrue((ROOT / sounds[sound_id]['file']).is_file(), sound_id)


if __name__ == '__main__':
    unittest.main()

# Quête d'Akwa : premier environnement 3D
Carré de 500 m à Akwa (Douala) autour du Boulevard de la Liberté, généré depuis OpenStreetMap.

## Régénérer
Prérequis : Blender 5.2, Python 3 avec `pip install pyproj shapely numpy` (venv `tools/.venv`).
```bash
tools/fetch_overpass.sh 4.040 9.685 4.064 9.708 data/raw/overpass_akwa_wide.json   # seulement si absent
tools/.venv/bin/python -W ignore tools/process_osm.py
blender -b --python-exit-code 1 --python blender/scripts/build_akwa.py
```
## Livrables
- `blender/scenes/AKWA_BLOCKOUT.blend`
- `blender/exports/AKWA_PREVIEW.glb` (Draco) et `AKWA_LOD.glb`, versionnés avec `data/processed/akwa_local.json`
- `renders/previews/` : OVERVIEW, STREET, INTERSECTION, AXIS, AERIAL
- `data/geojson/`, `game/assets/akwa_navdata.json`, `docs/`, `audio/scripts/catalogue.json`

Données cartographiques © les contributeurs d'OpenStreetMap (ODbL).

## Contribuer
Voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Application
Le jeu (Next.js) est dans `web/` : voir `web/README.md`.

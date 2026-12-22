# Quête d'Akwa (NOVA 3D)
Jeu d'aventure urbaine à Douala, réalisme stylisé. Priorité : authenticité, jamais de caricature.

## Commandes
- Données : `tools/.venv/bin/python -W ignore tools/process_osm.py`
- Build complet : `blender -b --python-exit-code 1 --python blender/scripts/build_akwa.py`
  Options après `--` : `--no-render --no-export --only STREET,AERIAL --res 960x540 --samples 16 --draft-dir renders/diagnostics`
- Personnages (gros plan) : `blender -b --python tools/asset_sheet.py`
- GLB : `cd tools/validate && node validate.js ../../blender/exports/AKWA_PREVIEW.glb`

## Règles
- Provenance toujours : VERIFIED (OSM) / ESTIMATED / ARTISTIC. Ne jamais inventer de nom de commerce ni de hauteur « officielle ». Exception : le jeu affiche des noms inventés (`config/noms_inventes.json`), pour n'utiliser aucune marque.
- Couleur dans l'attribut `Col` ; paramètres dans `config/akwa.json`.
- Inspecter les rendus avant de déclarer une étape terminée.
- Détails : `docs/` (lire seulement au besoin), reste à faire : `docs/production-roadmap.md`.

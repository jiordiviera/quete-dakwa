// Copie dans public/ les fichiers produits ailleurs dans le dépôt (Blender, OSM, audio).
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(web, '..');
const files = [
  ['blender/exports/AKWA_PREVIEW.glb', 'assets/quartier.glb', 'blender -b --python blender/scripts/build_akwa.py'],
  ['blender/exports/AKWA_LOD.glb', 'assets/quartier_lod.glb', 'blender -b --python blender/scripts/build_lod.py'],
  ['data/processed/akwa_local.json', 'assets/akwa_local.json', 'tools/.venv/bin/python tools/process_osm.py'],
  ['game/assets/characters', 'assets/characters', 'blender -b --python blender/scripts/build_characters.py'],
  ['audio', 'assets/audio'],
  ['web/node_modules/three/examples/jsm/libs/draco/gltf', 'draco'],
];

for (const [from, to, how] of files) {
  const source = join(root, from), target = join(web, 'public', to);
  if (!existsSync(source)) {
    // en déploiement, les fichiers déjà copiés suffisent
    if (existsSync(target)) continue;
    console.error(`Fichier manquant : ${from}${how ? `\nLe générer avec : ${how}` : ''}`);
    process.exit(1);
  }
  mkdirSync(dirname(target), { recursive: true });
  cpSync(source, target, { recursive: true });
}

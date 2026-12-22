// Silhouettes lointaines faites dans Blender (blender/scripts/build_lod.py), associées aux maillages du quartier.
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

type Json = { meshes: { name: string; extras?: { source?: string } }[] };

/** Appelle `visit` avec chaque maillage et la clé « maillage d'origine | matériau ». */
function eachKeyed(gltf: GLTF, visit: (mesh: THREE.Mesh, key: string) => void) {
  const json = gltf.parser.json as Json;
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    const index = gltf.parser.associations.get(o)?.meshes;
    if (!mesh.isMesh || index === undefined) return;
    visit(mesh, `${json.meshes[index].extras?.source ?? json.meshes[index].name}|${mesh.material.name}`);
  });
}

/** Recopie `from` dans le format de `like` (type des nombres, nombre de composantes). */
function sameFormat(from: THREE.BufferAttribute, like: THREE.BufferAttribute) {
  const Type = like.array.constructor as Float32ArrayConstructor;
  const out = new THREE.BufferAttribute(new Type(from.count * like.itemSize), like.itemSize, like.normalized);
  for (let i = 0; i < from.count; i++) {
    for (let c = 0; c < like.itemSize; c++) out.setComponent(i, c, from.getComponent(i, c));
  }
  return out;
}

/** Géométrie du quartier -> silhouette correspondante. */
export function pairSilhouettes(district: GLTF, silhouettes: GLTF) {
  const byKey = new Map<string, THREE.BufferGeometry>();
  eachKeyed(silhouettes, (mesh, key) => byKey.set(key, mesh.geometry));
  const pairs = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  eachKeyed(district, (mesh, key) => {
    const low = byKey.get(key);
    if (!low || pairs.has(mesh.geometry)) return;
    // un même lot exige exactement les mêmes attributs que le maillage complet
    const geometry = new THREE.BufferGeometry();
    for (const [name, full] of Object.entries(mesh.geometry.attributes) as [string, THREE.BufferAttribute][]) {
      const attribute = low.attributes[name] as THREE.BufferAttribute | undefined;
      if (!attribute) return;
      geometry.setAttribute(name, sameFormat(attribute, full));
    }
    geometry.setIndex(low.index);
    pairs.set(mesh.geometry, geometry);
  });
  return pairs;
}

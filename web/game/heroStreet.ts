// Optional detailed Blender street. Never change OSM footprints, collisions or mission actors' positions.
import * as THREE from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const HERO_BUILDINGS = [
  456075549,456075550,456075551,456075548,456075533,456075535,456075539,456075532,299546486,
].map(id => 'BLD_' + id);

export async function loadHeroStreet(loader: GLTFLoader, enabled: boolean) {
  const tryLoad = (file: string) => enabled ? loader.loadAsync('/art/' + file).catch(() => null) : Promise.resolve(null);
  const [street, player, water, plantain] = await Promise.all([
    tryLoad('hero-street.glb'), tryLoad('char-street-joueur.glb'),
    tryLoad('char-street-eau.glb'), tryLoad('char-street-plantain.glb'),
  ]);
  return { street, player, water, plantain };
}

/** Atomically replace just the nine named meshes. Leave the old street intact if any are missing. */
export function replaceHeroBuildings(root: THREE.Object3D, upgrade: GLTF | null): boolean {
  if (!upgrade) return false;
  const before = new Map(root.children.map(o => [o.name, o]));
  const after = new Map(upgrade.scene.children.map(o => [o.name, o]));
  if (!HERO_BUILDINGS.every(name => before.has(name) && after.has(name))) return false;
  // Canonical existing materials keep batching intact. The art atlas and glass are new.
  const materials = new Map<string, THREE.Material>();
  root.traverse(o => {
    const m = (o as THREE.Mesh).material;
    if (m && !Array.isArray(m)) materials.set(m.name, m);
  });
  for (const name of HERO_BUILDINGS) {
    const next = after.get(name)!;
    next.traverse(o => {
      const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (!mesh.isMesh) return;
      const canonical = materials.get(mesh.material.name) as THREE.MeshStandardMaterial | undefined;
      // Do not discard new texture/UV-dependent materials.
      if (canonical && !mesh.material.map && !canonical.map &&
          canonical.vertexColors === mesh.material.vertexColors) mesh.material = canonical;
    });
    root.remove(before.get(name)!);
    root.add(next);
  }
  root.updateMatrixWorld(true);
  return true;
}

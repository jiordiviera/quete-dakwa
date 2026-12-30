import * as THREE from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

type StreetMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

export function streetAppearanceEnabled(quality: string, look: string | null) {
  return quality !== 'light' && look !== 'original' && look !== 'materials';
}

export async function loadStreetAppearance(loader: GLTFLoader, enabled: boolean, signal: AbortSignal) {
  async function load(file: string) {
    if (!enabled || signal.aborted) return null;
    const asset = await loader.loadAsync('/art/' + file).catch(() => null);
    if (!asset) return null;
    const dispose = () => {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.MeshStandardMaterial>();
      const maps = new Set<THREE.Texture>();
      asset.scene.traverse(object => {
        if (!isMesh(object)) return;
        geometries.add(object.geometry);
        materials.add(object.material);
        if (object.material.map) maps.add(object.material.map);
      });
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      maps.forEach(map => map.dispose());
    };
    if (signal.aborted) {
      dispose();
      return null;
    }
    signal.addEventListener('abort', dispose, { once: true });
    return asset;
  }
  const [facades, vehicles] = await Promise.all([load('district-facades.glb'), load('street-vehicles.glb')]);
  return { facades, vehicles };
}

function isMesh(object: THREE.Object3D): object is StreetMesh {
  return (object as StreetMesh).isMesh === true;
}

export function addDistrictFacades(root: THREE.Object3D, asset: GLTF | null) {
  if (!asset) return 0;
  const chunks = asset.scene.children;
  if (!chunks.length || chunks.some(chunk => !isMesh(chunk) || !chunk.material.map ||
    !['base', 'close'].includes(chunk.userData.facadeTier))) return 0;
  root.add(asset.scene);
  return chunks.length;
}

function meshes(object: THREE.Object3D | undefined): StreetMesh[] {
  if (!object) return [];
  return (isMesh(object) ? [object] : object.children.filter(isMesh));
}

function occupantKind(asset: string) {
  if (asset.startsWith('VEH_truck_')) return 'lorry';
  if (asset.startsWith('VEH_minibus_')) return 'van';
  if (/^VEH_(car|taxi)_/.test(asset)) return 'saloon';
  return null;
}

/** Replace only renderable children. The simulation owns the original node and its transform. */
export function applyStreetVehicles(root: THREE.Object3D, asset: GLTF | null) {
  const silhouettes = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  if (!asset) return { count: 0, silhouettes };
  const lookup = new Map(asset.scene.children.map(node => [node.name, node]));
  const instances = root.children.filter(node => /^VEH_/.test(node.name) && typeof node.userData.asset === 'string');
  const templates = new Map<string, { near: StreetMesh[]; body: StreetMesh; far: StreetMesh; occupant?: StreetMesh }>();
  for (const name of new Set<string>(instances.map(node => node.userData.asset))) {
    const near = meshes(lookup.get(name));
    const [far] = meshes(lookup.get('LOD_' + name));
    const body = near.find(mesh => !mesh.material.transparent);
    const kind = occupantKind(name);
    const [occupant] = kind ? meshes(lookup.get('OCCUPANT_' + kind)) : [];
    if (!body || !far || far.material !== body.material || (kind && (!occupant || near.length !== 2))) {
      return { count: 0, silhouettes };
    }
    templates.set(name, { near, body, far, occupant });
  }
  // An unexpected base export can still use its original mesh and silhouettes.
  if (instances.some(isMesh)) return { count: 0, silhouettes };
  for (const { body, far } of templates.values()) {
    silhouettes.set(body.geometry, far.geometry);
  }
  for (const node of instances) {
    const { near, body, occupant } = templates.get(node.userData.asset)!;
    node.clear();
    for (const source of near) {
      const mesh = source.clone();
      if (source === body) mesh.userData.vehicleBody = true;
      else mesh.userData.vehicleNear = true;
      node.add(mesh);
    }
    if (occupant && node.userData.role === 'traffic') {
      const mesh = occupant.clone();
      mesh.userData.vehicleNear = true;
      node.add(mesh);
    }
  }
  return { count: instances.length, silhouettes };
}

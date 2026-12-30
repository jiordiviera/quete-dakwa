// Regroupe les maillages par matériau (BatchedMesh) et ajoute des niveaux de détail.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

const SMALL = 1.5, TINY = 0.5;        // le petit décor lointain n'est plus dessiné
const MIN_TRIS = 400;                 // en dessous, pas de version allégée

function simplified(geo: THREE.BufferGeometry, ratio: number, error: number) {
  const index = geo.index!.array;
  const pos = geo.attributes.position;
  const xyz = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) xyz.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
  const target = Math.floor(index.length * ratio / 3) * 3;
  const [out] = MeshoptSimplifier.simplify(new Uint32Array(index), xyz, 3, target, error);
  if (!out.length || out.length > index.length * 0.85) return null;
  // ne garder que les sommets utilisés
  const remap = new Map<number, number>();
  const newIndex = Array.from(out, (v) => { if (!remap.has(v)) remap.set(v, remap.size); return remap.get(v)!; });
  const result = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes) as [string, THREE.BufferAttribute][]) {
    const array = new (attr.array.constructor as Float32ArrayConstructor)(remap.size * attr.itemSize);
    for (const [from, to] of remap) {
      for (let c = 0; c < attr.itemSize; c++) array[to * attr.itemSize + c] = attr.array[from * attr.itemSize + c];
    }
    result.setAttribute(name, new THREE.BufferAttribute(array, attr.itemSize, attr.normalized));
  }
  result.setIndex(newIndex);
  return result;
}

const signature = (geo: THREE.BufferGeometry) => Object.keys(geo.attributes).sort().map((n) => {
  const a = geo.attributes[n] as THREE.BufferAttribute;
  return `${n}:${a.itemSize}:${a.array.constructor.name}:${a.normalized}`;
}).join('|');

type Item = {
  batch: THREE.BatchedMesh; instance: number; levels: number[]; tris: number[]; sphere: THREE.Sphere;
  localSphere: THREE.Sphere; vehicleNear: boolean; facadeTier?: 'base' | 'close';
  level: number; visible: boolean; near: boolean; detail: boolean; moved?: boolean;
};

export async function optimize(root: THREE.Object3D, silhouettes = new Map<THREE.BufferGeometry, THREE.BufferGeometry>(),
  profile = { lodNear: 14, lodMid: 45, hideSmall: 250, hideTiny: 90 },
  vehicleSilhouettes: ReadonlyMap<THREE.BufferGeometry, THREE.BufferGeometry> = new Map()) {
  await MeshoptSimplifier.ready;
  root.updateMatrixWorld(true);
  const groups = new Map<string, { material: THREE.Material; meshes: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] }>();
  root.traverse((child) => {
    const o = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    if (!o.isMesh) return;
    if (!o.geometry.index) o.geometry.setIndex([...Array(o.geometry.attributes.position.count).keys()]);
    const key = `${o.material.uuid}#${signature(o.geometry)}`;
    if (!groups.has(key)) groups.set(key, { material: o.material, meshes: [] });
    groups.get(key)!.meshes.push(o);
  });

  const cache = new Map<THREE.BufferGeometry, THREE.BufferGeometry[]>();  // géométrie -> [complet, allégé, très allégé]
  // Seuls personnages et véhicules sont allégés : sur les toits et les feuillages, cela se voit.
  const lodGeometries = new Set<THREE.BufferGeometry>();
  root.traverse((child) => {
    const o = child as THREE.Mesh;
    if (o.isMesh && /(CHR|VEH)_/.test(`${o.name} ${o.parent?.name} ${o.userData?.name} ${o.geometry.name}`)) lodGeometries.add(o.geometry);
  });

  const levelsOf = (geo: THREE.BufferGeometry): THREE.BufferGeometry[] => {
    if (!cache.has(geo)) {
      const authored = vehicleSilhouettes.get(geo);
      if (authored) {
        const levels = [geo, authored, authored];
        cache.set(geo, levels);
        return levels;
      }
      let mid = null, far = null;
      if (lodGeometries.has(geo)) {
        far = silhouettes.get(geo) ?? null;
        if (geo.index!.count / 3 >= MIN_TRIS) {
          mid = simplified(geo, 0.3, 0.02);
          far ??= simplified(geo, 0.08, 0.08);
        }
      }
      cache.set(geo, [geo, mid || geo, far || mid || geo]);
    }
    return cache.get(geo)!;
  };

  const out = new THREE.Group(), items: Item[] = [];
  const itemOf = new Map<THREE.Object3D, Item>();
  for (const { material, meshes } of groups.values()) {
    const geos = [...new Set(meshes.map((m) => m.geometry))];
    const unique = new Set(geos.flatMap(levelsOf));
    let vertices = 0, indices = 0;
    for (const g of unique) { vertices += g.attributes.position.count; indices += g.index!.count; }
    const batch = new THREE.BatchedMesh(meshes.length, vertices, indices, material);
    batch.sortObjects = material.transparent;
    batch.perObjectFrustumCulled = false;  // le tri par objet en JS coûte plus qu'il ne rapporte ici
    const ids = new Map([...unique].map((g) => [g, batch.addGeometry(g)]));
    for (const mesh of meshes) {
      const geometries = levelsOf(mesh.geometry);
      const levels = geometries.map((g) => ids.get(g)!);
      const tris = geometries.map((g) => g.index!.count / 3);
      const instance = batch.addInstance(levels[0]);
      batch.setMatrixAt(instance, mesh.matrixWorld);
      const vehicleNear = mesh.userData.vehicleNear === true;
      // Glass, the occupant and the opaque shell switch tiers at the same distance.
      const body = vehicleNear ? mesh.parent?.children.find(node => node.userData.vehicleBody) as THREE.Mesh | undefined : undefined;
      const anchor = body?.geometry ?? mesh.geometry;
      if (!anchor.boundingSphere) anchor.computeBoundingSphere();
      const localSphere = anchor.boundingSphere!;
      const sphere = localSphere.clone().applyMatrix4(mesh.matrixWorld);
      const item: Item = {
        batch, instance, levels, tris, sphere, localSphere, vehicleNear, facadeTier: mesh.userData.facadeTier,
        level: 0, visible: true, near: true, detail: !lodGeometries.has(mesh.geometry),
      };
      items.push(item);
      itemOf.set(mesh, item);
    }
    // ombres : seul le décor fixe en projette (la carte d'ombres n'est pas redessinée à chaque image)
    batch.userData.fixe = meshes.every(m => !lodGeometries.has(m.geometry) && !m.userData.facadeTier && !m.userData.vehicleNear);
    out.add(batch);
  }

  /** Après avoir déplacé un objet d'origine : reporte sa position dans les lots. */
  function refresh(object: THREE.Object3D) {
    object.updateMatrixWorld(true);
    object.traverse((mesh) => {
      const it = itemOf.get(mesh);
      if (!it) return;
      it.batch.setMatrixAt(it.instance, mesh.matrixWorld);
      it.sphere.copy(it.localSphere).applyMatrix4(mesh.matrixWorld);
      it.moved = true;
    });
  }

  const last = new THREE.Vector3(Infinity, 0, 0);
  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
  const stats = { drawn: 0, triangles: [0, 0, 0] };
  function update(camera: THREE.PerspectiveCamera, margin = 0) {
    camera.updateMatrixWorld();
    const moved = camera.position.distanceToSquared(last) >= 4;  // distances : tous les 2 m
    if (moved) last.copy(camera.position);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    stats.drawn = 0;
    stats.triangles.fill(0);
    for (const it of items) {
      if (moved || it.moved) {
        it.moved = false;
        const distance = camera.position.distanceTo(it.sphere.center) - it.sphere.radius;
        const level = distance < profile.lodNear ? 0 : distance < profile.lodMid ? 1 : 2;
        const r = it.sphere.radius;
        it.near = !(r < SMALL && distance > profile.hideSmall) && !(it.detail && r < TINY && distance > profile.hideTiny);
        if (it.vehicleNear) it.near = level === 0;
        if (it.facadeTier) it.near = distance < (it.facadeTier === 'close' ? profile.lodNear : profile.hideTiny);
        if (level !== it.level) { it.batch.setGeometryIdAt(it.instance, it.levels[level]); it.level = level; }
      }
      // hors champ : on ne dessine pas (chaque image, la caméra peut tourner sur place)
      it.sphere.radius += margin;
      const visible = it.near && frustum.intersectsSphere(it.sphere);
      it.sphere.radius -= margin;
      if (visible !== it.visible) { it.batch.setVisibleAt(it.instance, visible); it.visible = visible; }
      if (visible) { stats.drawn++; stats.triangles[it.level] += it.tris[it.level]; }
    }
  }
  // triangles des personnages et véhicules à chaque niveau (mesure de l'allègement)
  const lod = [0, 1, 2].map((l) => items.reduce((sum, it) => sum + (it.detail ? 0 : it.tris[l]), 0));
  return { lod, object: out, update, refresh, invalidate: () => last.set(Infinity, 0, 0), batches: out.children.length, instances: items.length, stats };
}

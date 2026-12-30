import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Texture, Vector3 } from 'three';
import { HERO_BUILDINGS } from '../game/heroStreet.ts';
import { optimize } from '../game/optimize.ts';
import { addDistrictFacades, applyStreetVehicles, loadStreetAppearance, streetAppearanceEnabled } from '../game/streetAppearance.ts';

function glb(path) {
  const bytes = readFileSync(new URL(path, import.meta.url));
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  return { bytes: bytes.length, data: JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12))) };
}
const original = glb('../../blender/exports/AKWA_PREVIEW.glb').data;
const tris = (data, mesh) => mesh.primitives.reduce((sum, p) => sum + data.accessors[p.indices].count / 3, 0);
const sorted = set => [...set].sort();
const baseVehicles = original.nodes.filter(node => /^VEH_/.test(node.name));

test('facade tiers cover the OSM district, share one atlas and respect the add-on budget', () => {
  const { bytes, data } = glb('../public/art/district-facades.glb');
  const district = JSON.parse(readFileSync(new URL('../../data/processed/akwa_local.json', import.meta.url)));
  const base = data.nodes.filter(node => node.extras.facadeTier === 'base');
  const close = data.nodes.filter(node => node.extras.facadeTier === 'close');
  const hero = new Set(HERO_BUILDINGS.map(name => Number(name.slice(4))));
  const ids = nodes => new Set(nodes.flatMap(node => node.extras.osmIds));
  const coverage = ids(base);
  assert.equal(district.buildings.length, 411);
  assert.equal(original.nodes.filter(node => /^BLD_/.test(node.name)).length, 411);
  assert.deepEqual(sorted(coverage), sorted(new Set(district.buildings.map(b => b.osm_id).filter(id => !hero.has(id)))));
  assert.ok(ids(close).size >= 40);
  assert.ok([...ids(close)].every(id => coverage.has(id)));
  assert.equal(data.nodes.length, base.length + close.length);
  assert.ok(data.nodes.length < 245);
  assert.equal(data.materials.length, 1);
  assert.equal(data.images.length, 1);
  assert.equal(data.images[0].mimeType, 'image/jpeg');
  assert.ok(bytes < 1_000_000);
  let triangles = 0;
  for (const mesh of data.meshes) {
    assert.equal(mesh.primitives.length, 1);
    assert.ok(mesh.primitives[0].attributes.TEXCOORD_0 !== undefined);
    const pos = data.accessors[mesh.primitives[0].attributes.POSITION];
    assert.ok(pos.min[1] >= 0 && pos.max[1] < 45);
    triangles += tris(data, mesh);
  }
  assert.ok(triangles < 46_000);
});

function limits(data, mesh) {
  const positions = mesh.primitives.map(p => data.accessors[p.attributes.POSITION]);
  return [0, 1, 2].map(axis => [
    Math.min(...positions.map(p => p.min[axis])),
    Math.max(...positions.map(p => p.max[axis])),
  ]);
}

test('all vehicle templates and their LODs preserve scale, anchor and low triangle counts', () => {
  const { bytes, data } = glb('../public/art/street-vehicles.glb');
  const lod = glb('../../blender/exports/AKWA_LOD.glb').data;
  const oldFar = new Map(lod.meshes.map(mesh => [mesh.extras?.source, mesh]));
  const meshes = new Map(data.meshes.map(mesh => [mesh.name, mesh]));
  const names = new Set(baseVehicles.map(node => node.extras.asset));
  assert.equal(names.size, 24);
  assert.equal(data.materials.length, 2);
  assert.equal(data.materials.filter(m => m.alphaMode === 'BLEND').length, 1);
  const glass = data.materials.find(m => m.alphaMode === 'BLEND').pbrMetallicRoughness.baseColorFactor;
  assert.ok(glass.slice(0, 3).every(c => c < .2) && glass[3] > .5 && glass[3] < .8, 'tinted glazing with visible occupants');
  assert.equal(data.meshes.length, names.size * 2 + 3);
  assert.ok(bytes < 800_000);
  for (const name of names) {
    const originalMesh = original.meshes.find(mesh => mesh.name === name);
    const full = meshes.get(name), far = meshes.get('LOD_' + name);
    const fullBounds = limits(data, full), farBounds = limits(data, far);
    const originalBounds = limits(original, originalMesh);
    for (const bounds of [fullBounds, farBounds]) {
      assert.ok(Math.abs(bounds[1][0]) < .09, name + ' ground anchor');
      assert.ok(bounds[2][0] < -.75 && bounds[2][1] > .75, name + ' longitudinal anchor');
      for (let axis = 0; axis < 3; axis++) {
        const extent = b => b[axis][1] - b[axis][0];
        assert.ok(Math.abs(extent(bounds) - extent(originalBounds)) < .32, name + ' dimensions');
      }
    }
    const motorcycle = name.startsWith('VEH_moto');
    assert.equal(full.primitives.length, motorcycle ? 1 : 2);
    assert.equal(far.primitives.length, 1);
    assert.ok(tris(data, full) < (motorcycle ? 3600 : 2050));
    assert.ok(tris(data, far) < (motorcycle ? 930 : 670));
    assert.ok(tris(data, far) < tris(data, full) * .4);
  }
  let oldTriangles = 0, oldFarTriangles = 0, fullTriangles = 0, farTriangles = 0;
  for (const node of baseVehicles) {
    const template = node.extras.asset;
    const mesh = original.meshes[node.mesh];
    const distant = oldFar.get(template);
    oldTriangles += tris(original, mesh);
    oldFarTriangles += distant ? tris(lod, distant) : tris(original, mesh);
    fullTriangles += tris(data, meshes.get(template));
    if (node.extras.role === 'traffic' && !template.startsWith('VEH_moto')) {
      const kind = template.includes('_truck_') ? 'lorry' : template.includes('_minibus_') ? 'van' : 'saloon';
      fullTriangles += tris(data, meshes.get('OCCUPANT_' + kind));
    }
    farTriangles += tris(data, meshes.get('LOD_' + template));
  }
  assert.ok(fullTriangles < oldTriangles * .68);
  assert.ok(farTriangles < oldFarTriangles * .6);
});

test('vehicle overlays retain all original nodes, role metadata, and movement transforms', () => {
  const root = new Group(), library = new Group();
  const opaque = new MeshStandardMaterial(), glass = new MeshStandardMaterial({ transparent: true });
  const originalGeo = new BoxGeometry(), body = new BoxGeometry(), low = new BoxGeometry();
  function addMesh(name, geometry, material, parent) {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
  for (const kind of ['saloon', 'van', 'lorry']) addMesh('OCCUPANT_' + kind, body, opaque, library);
  for (const item of new Set(baseVehicles.map(node => node.extras.asset))) {
    const model = new Group();
    model.name = item;
    library.add(model);
    addMesh('body', body, opaque, model);
    if (!item.startsWith('VEH_moto')) addMesh('glass', body, glass, model);
    addMesh('LOD_' + item, low, opaque, library);
  }
  const snapshots = baseVehicles.map(node => {
    const instance = new Group();
    instance.name = node.name;
    instance.position.fromArray(node.translation ?? [0, 0, 0]);
    instance.quaternion.fromArray(node.rotation ?? [0, 0, 0, 1]);
    instance.scale.fromArray(node.scale ?? [1, 1, 1]);
    instance.userData = { ...node.extras };
    addMesh('original', originalGeo, opaque, instance);
    instance.updateMatrix();
    root.add(instance);
    return { instance, name: node.name, matrix: instance.matrix.clone(), extras: node.extras };
  });
  const missing = library.getObjectByName('LOD_VEH_car_00');
  missing.removeFromParent();
  assert.equal(applyStreetVehicles(root, { scene: library }).count, 0);
  assert.ok(snapshots.every(({ instance }) => instance.children[0].geometry === originalGeo));
  library.add(missing);
  assert.equal(applyStreetVehicles(root, null).count, 0);
  const applied = applyStreetVehicles(root, { scene: library });
  assert.equal(applied.count, 457);
  assert.equal(applied.silhouettes.get(body), low);
  assert.deepEqual(root.children, snapshots.map(i => i.instance));
  const roles = {};
  for (const { instance, name, matrix, extras } of snapshots) {
    assert.equal(instance.name, name);
    assert.deepEqual(instance.userData, extras);
    assert.ok(instance.matrix.equals(matrix));
    const key = extras.role ?? extras.event;
    roles[key] = (roles[key] ?? 0) + 1;
    const painted = instance.children.filter(child => child.userData.vehicleBody);
    assert.equal(painted.length, 1);
    assert.equal(painted[0].geometry, body);
    assert.equal(instance.children.some(mesh => mesh.name.startsWith('OCCUPANT_')),
      extras.role === 'traffic' && !extras.asset.startsWith('VEH_moto'));
  }
  const traffic = snapshots.find(item => item.extras.role === 'traffic');
  const before = traffic.instance.children[0].getWorldPosition(new Vector3());
  traffic.instance.position.x += 8;
  const after = traffic.instance.children[0].getWorldPosition(new Vector3());
  assert.equal(after.x - before.x, 8);
  assert.deepEqual(roles, { traffic: 357, parked: 69, moto_stand: 30, breakdown: 1 });
});

test('profile and failed optional art preserve the original district', async () => {
  const root = new Group(), facade = new Group();
  const requests = [];
  const loader = {
    async loadAsync(path) {
      requests.push(path);
      if (path.endsWith('street-vehicles.glb')) throw new Error('unavailable');
      return { scene: facade };
    },
  };
  const signal = new AbortController().signal;
  for (const [quality, look] of [['light', 'realism'], ['auto', 'original'], ['auto', 'materials']]) {
    const enabled = streetAppearanceEnabled(quality, look);
    assert.equal(enabled, false);
    assert.deepEqual(await loadStreetAppearance(loader, enabled, signal), { facades: null, vehicles: null });
  }
  assert.deepEqual(requests, []);
  const enabled = streetAppearanceEnabled('auto', 'realism');
  assert.equal(enabled, true);
  const result = await loadStreetAppearance(loader, enabled, signal);
  assert.equal(requests.length, 2);
  assert.equal(result.vehicles, null);
  const chunk = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  chunk.userData.facadeTier = 'base';
  facade.add(chunk);
  assert.equal(addDistrictFacades(root, result.facades), 0);
  assert.equal(root.children.length, 0);
  chunk.material.map = new Texture();
  assert.equal(addDistrictFacades(root, result.facades), 1);
});

test('the batch switches the opaque shell, glass and occupant together and culls facade tiers', async () => {
  const root = new Group(), car = new Group();
  car.name = 'VEH_car_demo';
  car.position.z = -9;
  root.add(car);
  const material = new MeshStandardMaterial();
  const body = new Mesh(new BoxGeometry(2, 1, 4, 2, 2, 2), material);
  const near = new Mesh(new BoxGeometry(.1, .2, .1), material);
  near.geometry.translate(0, 0, 1.8);
  body.userData.vehicleBody = true;
  near.userData.vehicleNear = true;
  car.add(body, near);
  const low = new BoxGeometry(2, 1, 4);
  for (const tier of ['base', 'close']) {
    const chunk = new Mesh(new BoxGeometry(), material);
    chunk.userData.facadeTier = tier;
    chunk.position.set(1, 0, -8.5);
    root.add(chunk);
  }
  const profile = { lodNear: 8, lodMid: 18, hideSmall: 70, hideTiny: 24 };
  const batched = await optimize(root, undefined, profile, new Map([[body.geometry, low]]));
  const camera = new PerspectiveCamera(65, 1, .1, 100);
  batched.update(camera);
  assert.equal(batched.stats.drawn, 4);
  camera.position.z = 8;
  batched.update(camera);
  assert.equal(batched.stats.drawn, 2);
  assert.equal(batched.stats.triangles[1], 24);
  car.position.z = -5;
  batched.refresh(car);
  batched.update(camera);
  assert.equal(batched.stats.drawn, 2);
  profile.hideTiny = 5;
  batched.invalidate();
  batched.update(camera);
  assert.equal(batched.stats.drawn, 1);
});

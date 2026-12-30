import * as THREE from 'three';
import { createCollisionWorld, type Body, type Footprint, type Pose } from './collision.ts';
import type { createCrowd, Blocked } from './crowd';
import type { Point2 } from './movement.ts';

const BODY_HEIGHT = 1.65;
const SOLID_PROP = /^PROP_(barrier|bin|chair|cone|crates|generator|jerrycans|kiosk|stall|table)(?:[_.]|$)/;
const TRUNK = /^VEG_(palm|tree)(?:[_.]|$)/;
const POLE = /^PROP_(pole|lamp)(?:[_.]|$)/;
const STATIONARY_PERSON = /^CHR_(stand|sit|carry)_/;

function bodyAt(pose: Pose, halfX: number, halfZ: number, radius = 0): Body {
  return { from: { ...pose }, to: pose, halfX, halfZ, radius, sweep: false };
}

function disk(x: number, z: number, radius: number) {
  return bodyAt({ x, z, yaw: 0 }, 0, 0, radius);
}

/** Les bornes locales et le pivot du modèle restent valides quand le véhicule tourne. */
function modelFootprint(object: THREE.Object3D, vehicle: boolean) {
  const box = new THREE.Box3();
  const inverse = object.matrixWorld.clone().invert();
  const transform = new THREE.Matrix4(), bounds = new THREE.Box3();
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    bounds.copy(mesh.geometry.boundingBox!).applyMatrix4(transform.multiplyMatrices(inverse, mesh.matrixWorld));
    // Pour un étal, ignorer l'auvent dégagé et conserver le comptoir sous celui-ci.
    if (!vehicle && bounds.min.y * object.scale.y > BODY_HEIGHT) return;
    box.union(bounds);
  });
  if (box.isEmpty() || (box.max.y - box.min.y) * object.scale.y < .12) return null;
  const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const world = new THREE.Vector3(), axis = new THREE.Vector3();
  const read = (pose: Pose) => {
    world.copy(center).applyMatrix4(object.matrixWorld);
    axis.set(0, 0, 1).transformDirection(object.matrixWorld);
    pose.x = world.x;
    pose.z = world.z;
    pose.yaw = Math.atan2(axis.x, axis.z);
  };
  const pose = { x: 0, z: 0, yaw: 0 };
  read(pose);
  const scale = object.getWorldScale(new THREE.Vector3());
  const body = bodyAt(pose, size.x * scale.x / 2, size.z * scale.z / 2);
  body.vehicle = vehicle;
  return { body, read };
}

function advance(body: Body, read: (pose: Pose) => void) {
  Object.assign(body.from, body.to);
  read(body.to);
  // Les retours au début d'une voie sont des téléportations.
  body.sweep = Math.hypot(body.to.x - body.from.x, body.to.z - body.from.z) < 2;
}

export function createStreetCollision(blocked: Blocked, walkers: ReturnType<typeof createCrowd>['walkers'], root?: THREE.Object3D) {
  const world = createCollisionWorld(blocked);
  const vehicles: NonNullable<ReturnType<typeof modelFootprint>>[] = [];
  const pedestrians = walkers.map((w) => ({
    body: disk(w.home.x, w.home.z, .26 * w.scale),
    read(pose: Pose) {
      pose.x = w.home.x - Math.sin(w.yaw) * w.offset;
      pose.z = w.home.z - Math.cos(w.yaw) * w.offset;
    },
  }));
  root?.updateMatrixWorld(true);
  for (const object of root?.children ?? []) {
    const name = String(object.userData.name ?? object.name);
    const vehicle = name.startsWith('VEH_');
    if (vehicle || SOLID_PROP.test(name)) {
      const collider = modelFootprint(object, vehicle);
      if (!collider) continue;
      if (vehicle && object.userData.role === 'traffic') vehicles.push(collider);
      else world.add(collider.body);
    } else if (STATIONARY_PERSON.test(name)) {
      const position = object.getWorldPosition(new THREE.Vector3());
      const scale = object.getWorldScale(new THREE.Vector3());
      world.add(disk(position.x, position.z, .27 * Math.max(.7, Math.min(1.4, Math.abs(scale.x)))));
    } else if (TRUNK.test(name) || POLE.test(name)) {
      const position = object.getWorldPosition(new THREE.Vector3());
      world.add(disk(position.x, position.z, TRUNK.test(name) ? .24 : .095));
    }
  }

  const actors = [...vehicles, ...pedestrians];
  const movers = actors.map(({ body }) => body);
  function update(clients: readonly Point2[] = []) {
    for (const { body, read } of actors) advance(body, read);
    movers.length = actors.length;
    for (const client of clients) movers.push(disk(client.x, client.z, .28));
    world.indexMoving(movers);
  }
  update();

  function addPerson(position: Point2) {
    world.add(disk(position.x, position.z, .28));
  }

  function addVehicle(object: THREE.Object3D) {
    object.updateWorldMatrix(true, true);
    const collider = modelFootprint(object, true);
    if (collider) world.add(collider.body);
  }

  let pinnedFor = 0;
  function move(start: Point2, step: Point2, footprint: Footprint, dt: number, path?: Point2[]) {
    const result = world.move(start, step, footprint, pinnedFor >= .6, path);
    pinnedFor = result.pinned && !result.recovered ? pinnedFor + dt : 0;
    return result;
  }
  const reset = () => { pinnedFor = 0; };
  return { move, update, addPerson, addVehicle, reset, clearFixed: world.clearFixed };
}

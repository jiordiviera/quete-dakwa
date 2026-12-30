import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createWalk } from '../game/walk.ts';
import { createStreetCollision } from '../game/streetCollision.ts';

test('le déplacement au clavier ne traverse pas une voiture stationnée', async (t) => {
  const events = new EventTarget();
  const original = globalThis.addEventListener;
  globalThis.addEventListener = events.addEventListener.bind(events);
  t.after(() => {
    if (original) globalThis.addEventListener = original;
    else delete globalThis.addEventListener;
  });
  const scene = new THREE.Group();
  const car = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 4.5));
  car.name = 'VEH_car_test';
  car.position.set(0, .75, -4);
  scene.add(car);
  const crowd = { plan() {}, update() {}, player() {}, walkers: [] };
  const walk = await createWalk(crowd, new THREE.PerspectiveCamera(),
    { target: new THREE.Vector3(), update() {} }, new EventTarget(),
    { x: 0, z: 0, yaw: 0 }, new AbortController().signal,
    { buildings: [], sidewalk: [], lines: [] }, scene);
  const key = (type, code) => events.dispatchEvent(Object.assign(new Event(type), { code }));
  for (const hz of [20, 60, 144]) {
    walk.place(0, 0, new THREE.Vector3(0, 0, -4));
    key('keydown', 'KeyW');
    for (let i = 0; i < 3 * hz; i++) walk.update(1 / hz);
    const contact = walk.player.position.z;
    assert.ok(contact > -1.4 && contact < -1.38, 'z = ' + contact);
    key('keyup', 'KeyW');
    key('keydown', 'KeyS');
    for (let i = 0; i < hz; i++) walk.update(1 / hz);
    assert.ok(walk.player.position.z > contact + 1);
    key('keyup', 'KeyS');
  }
});

test('deux voitures opposées libèrent le joueur après une pression prolongée', () => {
  const street = new THREE.Group();
  for (const z of [-1.45, 1.45]) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 2));
    car.name = 'VEH_car_test';
    car.position.set(0, .75, z);
    street.add(car);
  }
  const collision = createStreetCollision((x) => Math.abs(x) > .4, [], street);
  const footprint = { radius: .35, offsets: [0], yaw: 0 };
  let position = { x: 0, z: .098 };
  for (let frame = 0; frame < 30; frame++) {
    const result = collision.move(position, { x: 0, z: .025 }, footprint, .02);
    assert.equal(result.recovered, false);
    position = result.position;
  }
  const exit = collision.move(position, { x: 0, z: .025 }, footprint, .02);
  assert.equal(exit.recovered, true);
  assert.equal(exit.travel, 0);
  assert.ok(Math.abs(exit.position.z) > 2.8);
});

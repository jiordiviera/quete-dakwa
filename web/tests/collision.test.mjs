import assert from 'node:assert/strict';
import test from 'node:test';
import { createCollisionWorld, overlap } from '../game/collision.ts';

const foot = { radius: .35, offsets: [0], yaw: 0 };
const posed = (x, z, yaw = 0) => ({ x, z, yaw });
const solid = (x, z, halfX, halfZ, yaw = 0) => {
  const to = posed(x, z, yaw);
  return { from: to, to, sweep: false, halfX, halfZ, radius: 0 };
};
const stop = { x: 0, z: 0 };

test('rectangle orienté, pivot et coin arrondi', () => {
  const car = solid(2, 4, .9, 2.2, Math.PI / 2);
  assert.equal(overlap(posed(2, 5.3), .35, car.to, car), null);
  const side = overlap(posed(2, 5.15), .35, car.to, car);
  assert.ok(side.depth > .09 && side.z > .99);
  assert.ok(overlap(posed(4.3, 5.05), .35, car.to, car));
  assert.equal(overlap(posed(4.47, 5.17), .35, car.to, car), null);
});

test('le dégagement statique tient compte des murs et du stationnement', () => {
  const city = createCollisionWorld((x) => x < 0);
  city.add(solid(5, 0, 1, 2));
  city.indexMoving([solid(9, 0, 1, 2)]);
  assert.equal(city.clearFixed(posed(-1, 0), .4), false);
  assert.equal(city.clearFixed(posed(5, 0), .4), false);
  assert.equal(city.clearFixed(posed(3, 0), .4), true);
  assert.equal(city.clearFixed(posed(3, 0), 1.4), false);
  assert.equal(city.clearFixed(posed(9, 0), 1.4), true);
});

test('la vitesse élevée rencontre un obstacle mince et glisse sur un véhicule', () => {
  const city = createCollisionWorld(() => false);
  city.add(solid(0, 0, .08, 3));
  const result = city.move(posed(-4, -2), posed(8, 3), foot);
  assert.ok(result.position.x < -.43);
  assert.ok(result.position.z > .8);
  assert.ok(result.impact > 0);
});

test('le nez de la moto touche avant son centre, même en marche arrière', () => {
  const city = createCollisionWorld(() => false);
  city.add(solid(0, 0, 2, 1));
  const bike = { radius: .43, offsets: [-.61, 0, .61], yaw: 0 };
  for (const sign of [-1, 1]) {
    const result = city.move(posed(0, sign * 4), posed(0, -sign * 4), bike);
    assert.ok(result.position.z * sign > 2.04);
  }
});

test('un véhicule mobile est traité sur son trajet, même si le joueur ne bouge pas', () => {
  const city = createCollisionWorld(() => false);
  const car = { ...solid(3, 0, .9, 2), from: posed(-3, 0), sweep: true };
  city.indexMoving([car]);
  const result = city.move(stop, stop, foot);
  assert.ok(result.position.x > 4.25);
  assert.equal(result.travel, 0);
  assert.deepEqual(city.move(stop, stop, foot), result);
  city.indexMoving([{ ...car, sweep: false }]);
  assert.deepEqual(city.move(stop, stop, foot).position, stop, 'une réapparition ne balaie pas la rue');
});

test('un piéton bloque et le mur conserve son glissement', () => {
  const city = createCollisionWorld((x) => x > 1);
  city.add({ ...solid(-1, 0, 0, 0), radius: .28 });
  assert.ok(city.move(posed(-1, 2), posed(0, -3), foot).position.z > .63);
  const slide = city.move(posed(.8, 0), posed(.5, 1), foot);
  assert.ok(slide.position.x <= 1 && slide.position.z > .95);
});

test('un resserrement entre véhicules laisse une sortie et ne crédite pas de distance', () => {
  const city = createCollisionWorld((x) => x > 1.8);
  const cars = [solid(-.85, 0, .8, 1.8), solid(.85, 0, .8, 1.8)];
  cars.forEach(city.add);
  const result = city.move(stop, stop, foot);
  assert.equal(result.recovered, true);
  assert.ok(Math.abs(result.position.z) > 2.1);
  for (const car of cars) assert.equal(overlap(result.position, foot.radius, car.to, car), null);
  assert.equal(result.travel, 0);
  const following = city.move(result.position, posed(0, .5 * Math.sign(result.position.z)), foot);
  assert.ok(following.travel > .45);
});

test('la sortie d’une impasse exige deux véhicules opposés et une commande persistante', () => {
  const city = createCollisionWorld((x) => Math.abs(x) > .4);
  const front = { ...solid(0, 1.45, .8, 1), vehicle: true };
  city.add(front);
  assert.equal(city.move(stop, posed(0, .3), foot, true).recovered, false);
  const rear = { ...solid(0, -1.45, .8, 1), vehicle: true };
  city.add(rear);
  const approach = posed(0, .08);
  const contact = city.move(approach, posed(0, .3), foot);
  assert.equal(contact.pinned, true);
  assert.equal(contact.recovered, false);
  const freed = city.move(contact.position, posed(0, .3), foot, true);
  assert.equal(freed.recovered, true);
  assert.ok(Math.abs(freed.position.z) > 2.8);
  assert.ok(Math.abs(freed.position.x) <= .4);
  assert.equal(freed.travel, 0);
});

test('le quadrillage écarte les corps lointains et déduplique ceux à cheval sur les cellules', () => {
  const city = createCollisionWorld(() => false);
  for (let x = 25; x < 225; x += 2) {
    for (let z = -200; z < 200; z += 8) city.add(solid(x, z, 1, 2));
  }
  city.add(solid(0, 0, 1, 2));
  assert.equal(city.move(posed(-2, 0), posed(2, 0), foot).candidates, 1);
});

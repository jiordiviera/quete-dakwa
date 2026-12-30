import assert from 'node:assert/strict';
import test from 'node:test';
import { approachVelocity, BIKE_MAX, driveSpeed, RUN, WALK } from '../game/movement.ts';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' ≠ ' + b);

test('la marche puis l’arrêt s’intègrent à 20, 30, 60 et 144 images/s', () => {
  for (const target of [WALK / 2, WALK, RUN]) {
    const walk = approachVelocity({ x: 0, z: 0 }, { x: 0, z: target }, 1);
    const stop = approachVelocity(walk.velocity, { x: 0, z: 0 }, 1);
    assert.ok(stop.displacement.z > 0);
    for (const hz of [20, 30, 60, 144]) {
      let v = { x: 0, z: 0 }, z = 0;
      for (const demand of [target, 0]) {
        for (let i = 0; i < hz; i++) {
          const motion = approachVelocity(v, { x: 0, z: demand }, 1 / hz);
          v = motion.velocity;
          z += motion.displacement.z;
        }
      }
      near(v.z, 0);
      near(z, walk.displacement.z + stop.displacement.z);
    }
  }
});

test('la moto accélère progressivement, dose les gaz et freine dans les deux sens', () => {
  near(driveSpeed(0, 1, false, 3).speed, BIKE_MAX);
  near(driveSpeed(0, .3, false, 3).speed, BIKE_MAX * .3);
  near(driveSpeed(0, 1, false, .2).speed, .9);
  near(driveSpeed(-1.5, 0, true, .1).speed, -.5);
  near(driveSpeed(-1.5, 0, true, .2).speed, 0);
  assert.ok(driveSpeed(6, 0, true, .2).distance < driveSpeed(6, 0, false, .2).distance);
});

test('la distance moto est indépendante du dt en ligne droite, y compris lors de l’inversion', () => {
  const phases = [[1, false, 3], [0, false, 1], [-1, false, 2], [0, true, 1]];
  function ride(hz) {
    let v = 0, meters = 0;
    for (const [throttle, brake, seconds] of phases) {
      for (let i = 0; i < seconds * hz; i++) {
        const motion = driveSpeed(v, throttle, brake, 1 / hz);
        meters += motion.distance;
        v = motion.speed;
      }
    }
    return { meters, v };
  }
  const normal = ride(60);
  for (const hz of [20, 30, 144]) {
    const { meters, v } = ride(hz);
    near(v, normal.v);
    near(meters, normal.meters);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createShift } from '../game/benskin.ts';
import { createStreetCollision } from '../game/streetCollision.ts';

test('gaz et frein, négociation, pourboire et bilan sur une rue de test', (t) => {
  const events = new EventTarget();
  const original = Object.getOwnPropertyDescriptors(globalThis);
  const storage = new Map();
  Object.assign(globalThis, {
    addEventListener: events.addEventListener.bind(events),
    localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    Audio: class { play() { return Promise.resolve(); } pause() {} },
  });
  t.after(() => {
    for (const key of ['addEventListener', 'localStorage', 'Audio']) {
      if (original[key]) Object.defineProperty(globalThis, key, original[key]);
      else delete globalThis[key];
    }
  });
  let seed = 41;
  t.mock.method(Math, 'random', () => (seed = seed * 16807 % 2147483647) / 2147483647);
  const signal = new AbortController();
  t.after(() => signal.abort());
  const walk = { blocked: (_x, z) => z < -121.5, ground: () => 0 };
  walk.collision = createStreetCollision(walk.blocked, []);
  const parked = new THREE.Mesh(new THREE.BoxGeometry(4, 1.5, 1.5));
  parked.position.set(-122, .75, -118.5);
  walk.collision.addVehicle(parked);
  const district = {
    roads: [{ name: 'Rue de test', width: 3, coords: [[-140, 120.5], [80, 120.5]] }],
    pois: [{ name: 'Marché', x: -116, y: 118.5 }],
  };
  const character = { scene: new THREE.Group(), animations: [new THREE.AnimationClip('idle', 1, [])] };
  let hud, goal, dialogue, day;
  const shift = createShift([character], new THREE.Group(), new THREE.Group(), district, walk,
    new THREE.PerspectiveCamera(), {
      onHud: (value) => { hud = value; }, onGoal: (value) => { goal = value; },
      onDialogue: (value) => { dialogue = value; }, onDayEnd: (value) => { day = value; },
    }, signal.signal);
  const step = () => shift.update(1 / 20);
  const send = (name, detail) => events.dispatchEvent(new CustomEvent(name, { detail }));
  function until(predicate, frames = 800) {
    for (let i = 0; i < frames && !predicate(); i++) step();
    assert.ok(predicate(), JSON.stringify({ position: shift.position, goal, hud, dialogue }));
  }
  function driveUpTo(distance) {
    send('quete:manche', { x: 0, y: -1 });
    until(() => goal.distance <= distance);
    send('quete:frein', true);
    for (let i = 0; i < 30; i++) step();
    send('quete:manche', { x: 0, y: 0 });
    send('quete:frein', false);
  }

  step();
  driveUpTo(8);
  assert.equal(dialogue.choices.length, 3);
  const price = Number(dialogue.choices[0].match(/\d+/)[0]);
  send('quete:choix', 0);
  step();
  assert.match(hud.info, /Confort 100 %.*pour le pourboire/);
  const initialTime = Number(hud.info.match(/(\d+) s pour/)[1]);
  for (let i = 0; i < 40; i++) step();
  assert.equal(Number(hud.info.match(/(\d+) s pour/)[1]), initialTime - 2);
  driveUpTo(8);
  assert.equal(hud.money, price + 100);
  assert.ok(Math.abs(shift.position.x + 110) < 5, 'la dépose utilise le point libre côté marché');
  assert.match(dialogue.text, /100 F en plus/);

  until(() => day, 7201);
  assert.equal(day.rides, 1);
  assert.equal(day.earned, price + 100);
  assert.equal(day.owed, 2000);
  assert.ok(day.fuel > 0);
  assert.equal(day.savings, day.earned - day.owed - day.fuel);
  assert.deepEqual(JSON.parse(storage.get('quete-dakwa:benskin')), { day: 2, savings: day.savings });
});

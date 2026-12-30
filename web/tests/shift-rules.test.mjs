import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bargain, CLASSIC_DAY, contractActive, contractTransition, dayAction, profiles,
  quote, readBank, readTour, ridePayment, settleDay, TOUR_DAY, WAIT_SECONDS,
} from '../game/shiftRules.ts';
import { streetRoutes } from '../game/streetRoute.ts';

test('trois comportements indépendants du modèle : prix, patience, confort et délai', () => {
  const [balanced, rushed, careful] = profiles;
  const offers = profiles.map((profile) => quote(profile, 150, .5));
  assert.deepEqual(offers, [{ first: 250, cap: 350 }, { first: 300, cap: 450 }, { first: 250, cap: 300 }]);
  assert.equal(bargain(balanced, 450, 350), 'counter');
  assert.equal(bargain(rushed, 500, 450), 'leave');
  assert.equal(bargain(careful, 450, 300), 'counter');
  assert.equal(bargain(rushed, 450, 450), 'accept');
  assert.equal(ridePayment(rushed, 450, 65, 1).tip, 150);
  assert.equal(ridePayment(rushed, 450, 100, 0).tip, 0);
  assert.equal(ridePayment(balanced, 350, 65, 1).tip, 0);
  assert.equal(ridePayment(balanced, 350, 80, 1).tip, 100);
  assert.equal(ridePayment(careful, 300, 89, 10).tip, 0);
  assert.equal(ridePayment(careful, 300, 90, -100).tip, 200);
  assert.deepEqual(ridePayment(balanced, 100, 39, 20), { tip: 0, cut: 100, total: 0 });
});

test('la tournée accepte une branche, exige chaque arrêt et paie une seule fois', () => {
  for (const [events, payment] of [
    [['wait', 'ready', 'arrive', 'arrive'], 1800],
    [['detour', 'arrive', 'arrive', 'arrive'], 1650],
  ]) {
    let contract = 'available';
    let total = 0;
    for (const event of ['arrive', 'accept', 'arrive', 'arrive', ...events, 'arrive', 'accept']) {
      const result = contractTransition(contract, event);
      contract = result.next;
      total += result.payment;
    }
    assert.equal(contract, 'paid');
    assert.equal(total, payment);
    assert.equal(contractActive(contract), false);
  }
  assert.deepEqual(contractTransition('declined', 'accept'), { next: 'declined', payment: 0 });
  assert.deepEqual(contractTransition('wait', 'arrive'), { next: 'wait', payment: 0 });
  assert.deepEqual(contractTransition('return', 'ready'), { next: 'return', payment: 0 });
});

const base = {
  day: 2, savings: -35, version: 1, circuit: 'validé', time: 160, earned: 300,
  rides: 1, fuel: 55.8, pose: { x: 80, z: -120, heading: 1.5 },
  contract: 'wait', wait: WAIT_SECONDS - 2, ride: null, end: null,
};
const read = (state) => readTour(JSON.parse(JSON.stringify(state)), 'validé', (id) => id === 4);
test('reprise locale de la tournée et rejet des combinaisons impossibles', () => {
  for (const contract of ['available', 'supplier', 'decision', 'wait', 'backup', 'delivery', 'delivery-backup', 'return', 'return-backup', 'paid']) {
    assert.equal(read({ ...base, contract }).contract, contract);
  }
  const ride = { stop: 4, profile: 'careful', comfort: 89, price: 250, left: -20 };
  assert.deepEqual(read({ ...base, contract: 'paid', ride }).ride, ride);
  assert.equal(read({ ...base, ride }), null);
  assert.equal(read({ ...base, contract: 'declined', ride: { ...ride, stop: 5 } }), null);
  assert.equal(read({ ...base, circuit: 'ancien plan' }), null);
  assert.equal(read({ ...base, contract: 'inventé' }), null);
  assert.equal(read({ ...base, pose: { ...base.pose, x: -251 } }), null);
  assert.equal(read({ ...base, wait: WAIT_SECONDS + 1 }), null);
  assert.deepEqual(readBank({ day: 7, savings: -450 }), { day: 7, savings: -450 });
});

test('la fermeture bloque les offres et le bilan sauvegardé ne prélève qu’une fois', () => {
  assert.equal(dayAction(CLASSIC_DAY, TOUR_DAY, false), 'open');
  for (const limit of [CLASSIC_DAY, TOUR_DAY]) {
    assert.equal(dayAction(limit - .01, limit, false), 'open');
    assert.equal(dayAction(limit, limit, true), 'finish-ride');
    assert.equal(dayAction(limit, limit, false), 'settle');
  }
  const end = settleDay(base, 1, 300, 55.8);
  assert.deepEqual(end, { day: 2, savings: -1791, rides: 1, earned: 300, fuel: 56, owed: 2000, left: -1756 });
  const closed = { ...base, time: TOUR_DAY, contract: 'paid', end };
  assert.deepEqual(read(closed).end, end);
  assert.equal(read({ ...closed, contract: 'delivery' }), null);
  assert.equal(read({ ...closed, end: { ...end, savings: 0 } }), null);
});

test('le guidage préfère les rues qui contournent un obstacle et écarte les îlots isolés', () => {
  const roads = [
    { width: 3, coords: [[0, 0], [20, 0], [20, 15]] },
    { width: 3, coords: [[5, 14], [10, 14]] },
  ];
  const stops = [{ x: 0, z: 0 }, { x: 20, z: -15 }, { x: 5, z: -14 }];
  const clear = ({ x, z }) => x >= 18 || z >= -2 || z < -12;
  const target = streetRoutes(roads, stops, clear).toward(1);
  assert.ok(target.metres(0) >= 34);
  assert.equal(target.metres(2), Infinity);
  assert.equal(target.guide(stops[0]).z, 0);
  assert.equal(target.guide({ x: 15, z: -10 }), null);
});

test('une chaussée à sens unique ne suggère pas un trajet à contre-sens', () => {
  const stops = [
    { x: 0, z: 0, direction: { x: 1, z: 0 } },
    { x: 16, z: 0, direction: { x: 1, z: 0 } },
  ];
  const network = streetRoutes([{ width: 3, coords: [[0, 0], [16, 0]], oneway: 'yes' }], stops, () => true);
  assert.equal(network.toward(0).metres(1), Infinity);
  assert.equal(network.from(1).metres(0), Infinity);
  assert.ok(network.from(0).metres(1) >= 16);
  assert.ok(network.toward(1).guide(stops[0]).x > 0);
});

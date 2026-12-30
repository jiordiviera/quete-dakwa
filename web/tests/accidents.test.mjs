import test from 'node:test';
import assert from 'node:assert/strict';
import { freshAccidents, impactConsequence, immobilized, tickAccidents, readAccidents, REPAIR_CAP } from '../game/accidents.ts';
import { settleDay, readTour } from '../game/shiftRules.ts';

test('contact lent ou subi immobile, choc mineur et choc fort sont distincts', () => {
  const s=freshAccidents();
  assert.equal(impactConsequence(s,12,0).kind,'none');
  assert.equal(impactConsequence(s,1,11).kind,'none');
  const minor=impactConsequence(s,4,5);
  assert.equal(minor.kind,'minor'); assert.equal(minor.fee,0); assert.ok(!immobilized(minor.state));
  const major=impactConsequence(s,8,9);
  assert.equal(major.kind,'major'); assert.equal(major.fee,150); assert.ok(immobilized(major.state));
  assert.equal(impactConsequence(major.state,11,11).fee,0);
  const elapsed=tickAccidents(major.state,3,1); assert.ok(immobilized(elapsed));
  const released=tickAccidents(elapsed,.1,0); assert.ok(!immobilized(released));
  assert.equal(impactConsequence(released,11,11).fee,0);
});
test('les réparations et immobilisations sont plafonnées, sérialisables et rétrocompatibles', () => {
  const full=impactConsequence({ ...freshAccidents(), repairs:550 },10,11);
  assert.equal(full.fee,50); assert.equal(full.state.repairs, REPAIR_CAP);
  assert.equal(impactConsequence({...freshAccidents(),repairs:REPAIR_CAP},10,11).fee,0);
  assert.deepEqual(readAccidents(undefined),freshAccidents());
  assert.deepEqual(readAccidents(JSON.parse(JSON.stringify(full.state))),full.state);
  assert.equal(readAccidents({...full.state, repairs:601}),null);
  assert.equal(readAccidents({...full.state, paused:6}),null);
  const old=settleDay({day:1,savings:0},1,1800,50);
  const end=settleDay({day:1,savings:0},1,1800,50,150);
  assert.equal(end.left,old.left-150); assert.equal(end.repairs,150);
  const saved={version:1,day:1,savings:0,circuit:'test',time:660,earned:1800,fuel:50,rides:1,wait:0,contract:'paid',pose:{x:1,z:2,heading:0},ride:null,end,accidents:{...freshAccidents(),repairs:150}};
  assert.deepEqual(readTour(saved,'test',()=>true)?.end,end);
  assert.equal(readTour({...saved,end:{...end,repairs:0}},'test',()=>true),null);
});

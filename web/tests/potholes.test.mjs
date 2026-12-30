import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createStreetCollision } from '../game/streetCollision.ts';
import { createCollisionWorld } from '../game/collision.ts';
import { enters, placeHoles, roughness } from '../game/potholes.ts';

const hole = { x: 0, z: 0, radius: 1, turn: 0 };
const point = (x, z = 0) => ({ x, z });

test('traversée complète, frôlement, lenteur et sortie du creux', () => {
  assert.ok(enters(hole, point(-2), point(2)));
  assert.ok(enters(hole, point(2), point(-2)));
  assert.equal(enters(hole, point(-2,.77), point(2,.77)), false);
  assert.ok(enters({...hole, turn:Math.PI/2}, point(-2,.77), point(2,.77)));
  assert.equal(roughness(12/3.6, 1), 0);
  assert.ok(roughness(11, 1) > roughness(6, 1));
  assert.ok(roughness(6, 1) > roughness(6, .6));
  const path = [-2, -.8, -.8, 0, .8, 2];
  assert.equal(path.slice(1).filter((x,i) => enters(hole,point(path[i]),point(x))).length, 1);
});

test('la trajectoire glisse le long du mur, sans toucher un trou derrière', () => {
  const world = createCollisionWorld((x,z) => x > 0 && z < 2);
  const path = [];
  world.move(point(-1,-2), point(3,5), {radius:.4,offsets:[0],yaw:0}, false, path);
  const crossed = h => path.slice(1).some((b,i) => enters(h,path[i],b));
  assert.equal(crossed({ ...hole,x:.38,z:.3,radius:.2 }),false);
  assert.ok(crossed({ ...hole,x:-.05,z:.3,radius:.2 }));
});

test('implantation reproductible, dégagement des arrêts et emprise de chaussée', () => {
  const roads = [{width:7, coords:[[-160,0],[160,0]]}];
  const walk = { ground: (x) => x>70 ? .16 : 0, collision:{clearFixed:p=>p.x > -120} };
  const start = point(-40);
  const first = placeHoles(roads,walk,start,[]);
  assert.ok(first.length >= 2);
  const stops = [first[0]];
  const holes = placeHoles(roads,walk,start,stops);
  assert.deepEqual(holes,placeHoles(roads,walk,start,stops));
  assert.ok(holes.length);
  for (const h of holes) {
    assert.ok(Math.hypot(h.x-stops[0].x,h.z-stops[0].z) > 3.4+h.radius);
    assert.ok(Math.abs(h.z)+h.radius*1.24 <= 3.5);
    assert.ok(h.x < 70 && h.x > -120);
    assert.ok(Math.hypot(h.x-start.x,h.z-start.z)>15);
  }
});


test('les passants immobiles, assis et porteurs bloquent désormais le joueur', () => {
  const root = new THREE.Group();
  for (const [i, role] of ['stand', 'sit', 'carry'].entries()) {
    const actor = new THREE.Group(); actor.name = `CHR_${role}_00.${i}`; actor.position.set(0,0,i*4); root.add(actor);
  }
  const collision = createStreetCollision(() => false, [], root);
  for (let i=0;i<3;i++) {
    const start=point(-2,i*4); const result=collision.move(start,point(4),{radius:.30,offsets:[0],yaw:0},.2);
    assert.ok(result.position.x < 0, 'le joueur ne traverse pas le PNJ');
    const back=collision.move(result.position,point(-1),{radius:.30,offsets:[0],yaw:0},.2);
    assert.ok(back.position.x < result.position.x,'on peut reculer');
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BoxGeometry, Float32BufferAttribute } from 'three';
import { cartonUV } from '../game/shopfront.ts';

test('un carton issu des étagères conserve ses triangles et reçoit six faces imprimées orientées', () => {
  const box = new BoxGeometry(.31, .45, .2);
  box.rotateY(.64); box.translate(81,1.3,-118);
  const position = box.getAttribute('position'), positions = position.array.slice();
  const indices = box.index.array.slice();
  box.setAttribute('color',new Float32BufferAttribute(Array(position.count*3).fill(.52),3));
  assert.ok(cartonUV(box)); assert.deepEqual(position.array,positions); assert.deepEqual(box.index.array,indices);
  const uv=box.getAttribute('uv');
  for(let i=0;i<uv.count;i+=4) {
    const us=Array.from({length:4},(_,j)=>uv.getX(i+j)), vs=Array.from({length:4},(_,j)=>uv.getY(i+j));
    assert.ok(Math.max(...us)-Math.min(...us)>.2); assert.ok(Math.max(...vs)-Math.min(...vs)>.4);
    assert.ok(us.every(u=>u>=0&&u<=1)&&vs.every(v=>v>=0&&v<=1));
  }
  assert.equal(cartonUV(new BoxGeometry()),false);
});

test('la plaque de lumière Blender est monochrome 4 bits, sans dépasser le budget mobile', () => {
  const a=readFileSync(new URL('../public/art/quarter-light.png',import.meta.url));
  const b=readFileSync(new URL('../public/art/street-grain.png',import.meta.url));
  assert.equal(a.readUInt32BE(16),1024); assert.equal(a.readUInt32BE(20),1024);
  assert.equal(a[24],4); assert.equal(a[25],0);
  assert.equal(b.readUInt32BE(16),128); assert.equal(b.readUInt32BE(20),128);
  assert.ok(a.length+b.length<150*1024);
});

test('les trois textures de surface calculées avec Cycles tiennent dans un seul PNG RGB', () => {
  const b=readFileSync(new URL('../public/art/street-grain-realism.png',import.meta.url));
  assert.equal(b.readUInt32BE(16),256); assert.equal(b.readUInt32BE(20),256);
  assert.equal(b[24],8); assert.equal(b[25],2);
  assert.ok(b.length<180*1024);
});

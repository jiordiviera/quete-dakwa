import {test} from 'node:test';
import assert from 'node:assert/strict';
import {segmentBoxEntry,cameraFraction,cameraPlacement} from '../../public/street-preview/camera-collision.mjs';
const bounds={minX:-20,maxX:44.5,minZ:1.12,maxZ:15.32};
const a={x:4,y:1.42,z:2.4},b={x:1,y:2.35,z:2.4};
const pole={id:'poteau',minX:2.49,maxX:2.51,minZ:2.2,maxZ:2.6};
test('la caméra n’est jamais de l’autre côté d’un poteau mince entre deux extrémités libres',()=>{
 assert(segmentBoxEntry(a,b,pole,.18)>0);const t=cameraFraction(a,b,[pole],bounds);assert(t>0&&t<.5);const p=cameraPlacement(a,b,[pole],bounds);assert(p.x>pole.maxX+.18&&p.x<a.x);assert(p.y>1.42);
});
test('collision diagonale, parallèle et segment de longueur nulle',()=>{
 const wall={id:'mur',minX:1,maxX:2,minZ:1,maxZ:2};assert.equal(segmentBoxEntry({x:0,z:0},{x:3,z:3},wall),1/3);assert.equal(segmentBoxEntry({x:0,z:3},{x:3,z:3},wall),null);assert.equal(segmentBoxEntry({x:1.5,z:1.5},{x:1.5,z:1.5},wall),0);assert.equal(segmentBoxEntry({x:3,z:3},{x:3,z:3},wall),null);
});
test('itinéraire libre inchangé, la limite de scène coupe le bras',()=>{
 assert.deepEqual(cameraPlacement(a,b,[],bounds),b);const p=cameraPlacement({...a,x:-19},{...b,x:-23},[],bounds);assert(p.x>-20&&p.x<-19);
});
test('une moto montée n’obstrue pas sa propre caméra; la même moto étrangère l’obstrue',()=>{
 const bike={...pole,id:'moto-joueur'};assert.equal(cameraFraction(a,b,[bike],bounds,{ignoreId:'moto-joueur'}),1);assert(cameraFraction(a,b,[bike],bounds)<1);
});
test('bras contraint à proximité : position surélevée, sans traverser l’obstacle',()=>{
 const block={id:'mur proche',minX:3.60,maxX:3.71,minZ:2,maxZ:3};const p=cameraPlacement(a,b,[block],bounds);assert(p.x>=block.maxX+.18);assert(p.y>=2.58);
});

test('près d’un poteau, un bras oblique suffisamment libre est choisi sans franchir la boîte',()=>{
 const block={id:'poteau arrière',minX:3.55,maxX:3.65,minZ:2.2,maxZ:2.6},alternate={x:3.5,y:2.35,z:4.5};const p=cameraPlacement(a,b,[block],bounds,{alternates:[alternate]});assert(p.z>a.z+1);assert.equal(segmentBoxEntry(a,p,block,.18),null);
});

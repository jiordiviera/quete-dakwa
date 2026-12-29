import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {placeKit, fits, parkTaxi, clearOfRoads} from '../game/missionProps.ts';

const json = JSON.parse(readFileSync(new URL('../../data/processed/akwa_local.json',import.meta.url)));
const glb = path => {const a=readFileSync(new URL(path,import.meta.url));return JSON.parse(a.subarray(20,20+a.readUInt32LE(12)).toString())};
const addBounds=p=>({...p,box:new THREE.Box2().setFromPoints(p.ext.map(c=>new THREE.Vector2(...c)))});
const buildings=json.buildings.map(addBounds),sidewalks=json.sidewalk.map(addBounds);
const walls=json.lines.filter(l=>l.kind==='wall').flatMap(l=>l.coords.slice(1).map((b,i)=>new THREE.Line3(new THREE.Vector3(l.coords[i][0],0,-l.coords[i][1]),new THREE.Vector3(b[0],0,-b[1]))));
function inside(shapes,x,y) {
  return shapes.some(p=>{
    if(x<p.box.min.x||x>p.box.max.x||y<p.box.min.y||y>p.box.max.y)return false;
    let hit=false;
    for(const ring of [p.ext,...(p.holes||[])]) {
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const [xi,yi]=ring[i],[xj,yj]=ring[j];
        if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit;
      }
    }
    return hit;
  });
}
const walk={ground:(x,z)=>inside(sidewalks,x,-z)?.16:0, blocked:(x,z)=>Math.abs(x)>250||Math.abs(z)>250||
  [[0,0],[.9,0],[-.9,0],[0,.9],[0,-.9],[.63,.63],[-.63,.63],[.63,-.63],[-.63,-.63]].some(([dx,dz])=>inside(buildings,x+dx,-z-dz))||
  walls.some(w=>{const p=new THREE.Vector3(x,0,z);return w.closestPointToPoint(p,true,new THREE.Vector3()).distanceTo(p)<.35;})};
const specs=[
  ['Vendeuse de fruits',82.5,-122,.88,.55],['Vendeuse de plantain',90,-127,1.04,.60],
  ["Vendeuse d'eau",72,-112,.80,.55],['Taximan',86,-116,.54,.31],['Chargeur',66,-104,.48,.34],
  ['Client',20,-70,.62,.62],['Benskineur',84,-120,0,0],
];
function settle(x,z,client,taken){
  for(let r=0;r<16;r+=.4)for(let a=0;a<Math.PI*2;a+=Math.PI/8){
    const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
    if(!walk.blocked(px,pz)&&(!client||walk.ground(px,pz))&&taken.every(t=>Math.hypot(t.x-px,t.z-pz)>2))
      return new THREE.Vector3(px,walk.ground(px,pz),pz);
  }
  return new THREE.Vector3(x,walk.ground(x,z),z);
}
function aabb(x,z,dx,dz){return new THREE.Box2(new THREE.Vector2(x-dx,z-dz),new THREE.Vector2(x+dx,z+dz))}
test('chaque personnage de mission trouve un emplacement pour son matériel, hors bâtiments et accessoires déjà présents',()=>{
  const district=glb('../../blender/exports/AKWA_PREVIEW.glb'),given=[];
  const obstacles = district.nodes.flatMap(n=>{
    if(!/^(PROP_|VEG_(palm|tree)|VEH_)/.test(n.name)||n.extras?.role==='traffic'||n.mesh===undefined)return [];
    const mesh=district.meshes[n.mesh], local=new THREE.Box3();
    for(const p of mesh.primitives){const a=district.accessors[p.attributes.POSITION];local.union(new THREE.Box3(new THREE.Vector3(...a.min),new THREE.Vector3(...a.max)));}
    local.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation||[0,0,0])),new THREE.Quaternion(...(n.rotation||[0,0,0,1])),new THREE.Vector3(...(n.scale||[1,1,1]))));
    if(local.max.y-local.min.y<.25)return [];
    return [new THREE.Box2(new THREE.Vector2(local.min.x,local.min.z),new THREE.Vector2(local.max.x,local.max.z))];
  });
  const actors=specs.map(([role,x,z,width,depth])=>{const position=settle(x,z,role==='Client',given);given.push(position);return {role,position,width,depth};});
  const fixed=[...obstacles,...actors.map(a=>aabb(a.position.x,a.position.z,.40,.40))];
  for(const a of actors.filter(a=>a.width>0)){
    const p=placeKit(a,a.width,a.depth,walk,fixed,clearOfRoads(json.roads,a.position));
    console.log(a.role,a.position.toArray(),p);
    assert.ok(p,a.role);assert.ok(fits(p,walk,fixed));
    assert.equal(p.y,.16,'all current sets fit on pavement');
    // Bounding extent after its orientation, matching the runtime conservative AABB.
    const c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw));
    fixed.push(aabb(p.x,p.z,c*p.halfX+s*p.halfZ,s*p.halfX+c*p.halfZ));
  }
  const taxi=parkTaxi(actors.find(a=>a.role==='Taximan'),json.roads,walk,fixed);
  assert.equal(taxi,undefined,'no safe reserved taxi bay on the existing map');
  const spawn = new THREE.Vector2(80,-118.5);
  assert.ok(fixed.slice(obstacles.length+actors.length).every(b=>b.distanceToPoint(spawn)>.35),'new props do not obstruct the starting position');
});
test('le GLB Blender comprend tous les accessoires originaux, avec un budget de triangles réduit',()=>{
  const g=glb('../public/art/mission-props.glb');
  for(const name of ['water','plantain','fruit','loader','client','taxi_sign','taxi','carry_basket','carry_water'])assert.ok(g.nodes.some(n=>n.name===name),name);
  const tris=g.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+g.accessors[p.indices].count/3,0);
  assert.ok(tris<16000,String(tris));
});

import {exitStreetProp} from '../game/walk.ts';
test('la reprise d’une ancienne partie trouve une sortie si un accessoire recouvre la position',()=>{
  const blocked=(x,z)=>Math.abs(x-.1)<.45&&Math.abs(z-.1)<.45;
  const exit=exitStreetProp(.1,.1,blocked);
  assert.ok(exit&&!blocked(exit.x,exit.z));assert.ok(Math.hypot(exit.x-.1,exit.z-.1)<1);
  assert.equal(exitStreetProp(0,0,()=>true),null);
});

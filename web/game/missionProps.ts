import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CLIENT, LOADER, SELLER, WATER } from './mission.ts';
import type { createWalk } from './walk';

type Ground = Pick<Awaited<ReturnType<typeof createWalk>>, 'blocked' | 'ground'>;
type Actor = { role:string; position: THREE.Vector3 };
type Road = {width:number; coords:number[][]};
type Spot = {x:number; z:number; yaw:number; y:number; halfX:number; halfZ:number};
const kits: Record<string,{name:string;width:number;depth:number}> = {
  'Vendeuse de fruits': {name:'fruit',width:.88,depth:.55},
  [SELLER]: {name:'plantain',width:1.04,depth:.60},
  [WATER]: {name:'water',width:.80,depth:.55},
  [LOADER]: {name:'loader',width:.48,depth:.34},
  [CLIENT]: {name:'client',width:.62,depth:.62},
  'Taximan': {name:'taxi_sign',width:.54,depth:.31},
};

export function decorObstacles(root: THREE.Object3D) {
  // AABB of fixed street props only; no dynamic NPCs/traffic. Buildings and
  // walls are checked by the existing walk collision system.
  const boxes: THREE.Box2[]=[];
  root.updateMatrixWorld(true);
  for (const o of root.children) {
    if (!/^(PROP_|VEG_(palm|tree)|VEH_)/.test(o.name) || o.userData.role==='traffic') continue;
    const b=new THREE.Box3().setFromObject(o);
    if (!b.isEmpty() && b.max.y-b.min.y>.25)
      boxes.push(new THREE.Box2(new THREE.Vector2(b.min.x,b.min.z),new THREE.Vector2(b.max.x,b.max.z)));
  }
  return boxes;
}

function rotate(p:Spot,x:number,z:number) {
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return new THREE.Vector2(p.x+x*c+z*s,p.z-x*s+z*c);
}
function bounds(p:Spot, pad=0) {
  return new THREE.Box2().setFromPoints([-1,1].flatMap(x=>[-1,1].map(z=>rotate(p,x*(p.halfX+pad),z*(p.halfZ+pad)))));
}
function sample(p:Spot) {
  return [-1,0,1].flatMap(x=>[-1,0,1].map(z=>rotate(p,x*(p.halfX+.08),z*(p.halfZ+.08))));
}
export function fits(p:Spot,walk:Ground, obstacles:THREE.Box2[],road?: boolean) {
  if(obstacles.some(b=>b.intersectsBox(bounds(p,.07)))) return false;
  return sample(p).every(v=>!walk.blocked(v.x,v.y) &&
    (road? !walk.ground(v.x,v.y) : Math.abs(walk.ground(v.x,v.y)-p.y)<.04));
}
export function placeKit(actor:Actor,width:number,depth:number,walk:Ground,obstacles:THREE.Box2[],roadClear:(p:THREE.Vector2)=>boolean=()=>true) {
  // Preserve a free approach to the NPC and prefer a nearby sidewalk. Choose a
  // stance where the visible sign/product faces out toward the sidewalk or road.
  const {x,z,y}=actor.position;
  const local=obstacles.filter(b=>b.distanceToPoint(new THREE.Vector2(x,z))<4.2);
  const candidates: {spot:Spot;score:number}[]=[];
  for(const distance of [.88,1.10,1.32,1.56,1.83,2.1,2.4,2.7,3.0,3.4]) for(let i=0;i<16;i++) for(const turn of [0,Math.PI/4,-Math.PI/4,Math.PI/2]){
    const a=i*Math.PI/8, px=x+Math.sin(a)*distance,pz=z+Math.cos(a)*distance;
    // Front = +Z on the authored products after Blender Y-up export? Blender
    // lettering is on -Y, which becomes +Z. Face toward the interlocutor.
    const spot={x:px,z:pz,y:walk.ground(px,pz),yaw:a+Math.PI+turn,halfX:width/2,halfZ:depth/2};
    if(candidates.some(c=>c.score<distance-.21))continue;
    if(!fits(spot,walk,local) || !sample(spot).every(roadClear)) continue;
    const approach = Array.from({length:8},(_,j)=>{
      const theta=j*Math.PI/4;const q=new THREE.Vector2(x+Math.sin(theta)*.95,z+Math.cos(theta)*.95);
      return !walk.blocked(q.x,q.y) && !bounds(spot,.24).containsPoint(q);
    }).filter(Boolean).length;
    if(approach<3) continue;
    // Very near the owner first. A paved sidewalk is preferred over a roadway.
    candidates.push({spot,score:distance+(spot.y===0?4:0)+(y!==spot.y?.30:0)-approach*.025+Math.abs(turn)*.12});
  }
  candidates.sort((a,b)=>a.score-b.score);
  return candidates[0]?.spot;
}
export function clearOfRoads(roads:Road[],center:THREE.Vector3,radius=18) {
  const segments=roads.flatMap(r=>r.coords.slice(1).map((b,i)=>({
    a:new THREE.Vector2(r.coords[i][0],-r.coords[i][1]),
    b:new THREE.Vector2(b[0],-b[1]),width:r.width,
  }))).filter(l=>Math.min(l.a.distanceTo(new THREE.Vector2(center.x,center.z)),l.b.distanceTo(new THREE.Vector2(center.x,center.z))) < radius+l.a.distanceTo(l.b));
  return (q:THREE.Vector2)=>segments.every(({a,b,width})=>{
    const ab=b.clone().sub(a);const t=THREE.MathUtils.clamp(q.clone().sub(a).dot(ab)/Math.max(.0001,ab.lengthSq()),0,1);
    return q.distanceTo(a.clone().addScaledVector(ab,t))>=width/2+.10;
  });
}
export function parkTaxi(driver:Actor,roads:Road[],walk:Ground,obstacles:THREE.Box2[]) {
  // Fit the car *outside* the OSM road corridor, off the sidewalk. No stationary
  // taxi may sit in a moving traffic lane or block a pedestrian approach.
  const candidates: {spot:Spot;score:number}[]=[];
  for(const road of roads) for(let i=1;i<road.coords.length;i++){
    const a=new THREE.Vector2(road.coords[i-1][0],-road.coords[i-1][1]), b=new THREE.Vector2(road.coords[i][0],-road.coords[i][1]);
    const d=b.clone().sub(a);const length=d.length();if(length<5)continue;d.divideScalar(length);
    const driver2=new THREE.Vector2(driver.position.x,driver.position.z);
    const t=THREE.MathUtils.clamp(driver2.clone().sub(a).dot(d),2.5,length-2.5);
    for(const along of [0,-3,3]) for(const side of [-1,1]) for(const extra of [1.12,1.6,2.1,2.6]) {
      if(t+along<2.5||t+along>length-2.5)continue;
      const p=a.clone().addScaledVector(d,t+along).addScaledVector(new THREE.Vector2(-d.y,d.x),side*(road.width/2+extra));
      const score=p.distanceTo(driver2);if(score>12)continue;
      const spot={x:p.x,z:p.y,y:0,yaw:Math.atan2(-d.x,-d.y),halfX:.96,halfZ:2.22};
      if(!fits(spot,walk,obstacles,true))continue;
      // Independent crossing road lanes also rule out a parking position.
      const collision=sample(spot).some(q=>roads.some(r=>r.coords.slice(1).some((c,i)=>{
        const a=new THREE.Vector2(r.coords[i][0],-r.coords[i][1]), b=new THREE.Vector2(c[0],-c[1]), ab=b.clone().sub(a);
        const t=THREE.MathUtils.clamp(q.clone().sub(a).dot(ab)/Math.max(.0001,ab.lengthSq()),0,1);
        return q.distanceTo(a.addScaledVector(ab,t)) < r.width/2+.18;
      })));
      if(!collision)candidates.push({spot,score});
    }
  }
  candidates.sort((a,b)=>a.score-b.score);
  return candidates[0]?.spot;
}
export function furnishMission(gltf:GLTF|null,actors:Actor[],walk:Ground,roads:Road[],obstacles:THREE.Box2[],signal:AbortSignal) {
  const out=new THREE.Group(),solid:THREE.Box2[]=[];
  if(!gltf)return {object:out,solid};
  const fixed=[...obstacles,...actors.map(a=>new THREE.Box2(
    new THREE.Vector2(a.position.x-.40,a.position.z-.40),new THREE.Vector2(a.position.x+.40,a.position.z+.40)))];
  function add(name:string,p:Spot) {
    const source=gltf!.scene.getObjectByName(name);if(!source)return;
    const o=source.clone();o.position.set(p.x,p.y,p.z);o.rotation.y=p.yaw;
    o.userData.missionProp=name;out.add(o);
    const b=bounds(p);fixed.push(b);solid.push(b);
  }
  for(const a of actors){
    const kit=kits[a.role];if(!kit)continue;
    const p=placeKit(a,kit.width,kit.depth,walk,fixed,clearOfRoads(roads,a.position));
    if(p)add(kit.name,p);
  }
  const driver=actors.find(a=>a.role==='Taximan');
  if(driver){const p=parkTaxi(driver,roads,walk,fixed);if(p)add('taxi',p);}
  // One small instanced blob-shadow texture is shared by the stationary props
  // and mission NPCs, even in light mode. No per-frame extra shadow render pass.
  const n=32,data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const d=Math.hypot((x+.5)/n*2-1,(y+.5)/n*2-1);
    data[(y*n+x)*4+3]=Math.round(75*Math.pow(Math.max(0,1-d*d),2.4));
  }
  const tex=new THREE.DataTexture(data,n,n);tex.needsUpdate=true;
  const geo=new THREE.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
  const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const shadows=new THREE.InstancedMesh(geo,mat,actors.length+solid.length),dummy=new THREE.Object3D();
  let i=0;
  for(const a of actors){
    dummy.position.copy(a.position);dummy.position.y+=.012;dummy.scale.set(.88,1,a.role==='Benskineur'?1.9:.76);dummy.updateMatrix();shadows.setMatrixAt(i++,dummy.matrix);
  }
  for(const b of solid){const p=b.getCenter(new THREE.Vector2()),s=b.getSize(new THREE.Vector2());dummy.position.set(p.x,walk.ground(p.x,p.y)+.013,p.y);dummy.scale.set(s.x*1.12,1,s.y*1.10);dummy.updateMatrix();shadows.setMatrixAt(i++,dummy.matrix);}
  shadows.instanceMatrix.needsUpdate=true;shadows.computeBoundingSphere();out.add(shadows);
  signal.addEventListener('abort',()=>{geo.dispose();mat.dispose();tex.dispose();gltf.scene.traverse(o=>{const mesh=o as THREE.Mesh;if(mesh.isMesh){mesh.geometry.dispose();for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])m.dispose();}});},{once:true});
  return {object:out,solid};
}

import assert from 'node:assert/strict';
import {POTHOLES,poseAt,step,ROAD} from '../../lib/noyau/bike-physics.mjs';
for(const h of POTHOLES){
 for(const speed of [1.5,6]){
  let p=poseAt({x:h.x-h.rx-2,z:h.z,yaw:0});p.speed=speed;const hits=[];
  for(let i=0;i<1500&&p.x<h.x+h.rx+1;i++){
   p=step(p,{throttle:speed>2?1:(p.speed<1.6?.15:0),brake:speed>2?0:p.speed>1.8?.3:0},1/120,{road:ROAD,potholes:POTHOLES,colliders:[]},true);hits.push(...p.events);
  }
  assert(p.x>h.x+h.rx,`${h.id} crossed`);
  assert.equal(hits.filter(e=>e.type==='pothole'&&e.id===h.id).length,1);
  if(speed<2)assert.equal(p.health,100);else assert(p.health<90&&p.health>0);
 }
}

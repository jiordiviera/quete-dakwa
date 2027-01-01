// Pure deterministic bicycle-model simulation, metres / seconds / radians.
export const BIKE=Object.freeze({wheelbase:1.28,halfSpan:.61,radius:.35,wheelRadius:.3005,maxSpeed:9.72,passengerSpeed:7,accel:2.8,brake:5.2,drag:.48,maxSteer:.56,steerRate:2.8,holeSpeed:2.2,maxStep:1/120});
export const ROAD=Object.freeze({minX:-20,maxX:44.5,minZ:3.12,maxZ:12.85});
export const POTHOLES=Object.freeze([{id:'nid-de-poule-avenue',x:8.6,z:5.7,rx:.85,rz:.6},{id:'nid-de-poule-ouest',x:-11.4,z:5.25,rx:.72,rz:.48},{id:'nid-de-poule-bureaux',x:30.2,z:10.15,rx:.94,rz:.63}]);
export const PARK=Object.freeze({x:21,z:4.15,yaw:Math.PI});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function poseAt(p=PARK){return {x:p.x,z:p.z,yaw:wrap(p.yaw),speed:0,steer:0,distance:0,wheelAngle:0,health:100,hole:null,contacts:0,collision:null};}
export function capsule(p){const dx=Math.cos(p.yaw)*BIKE.halfSpan,dz=Math.sin(p.yaw)*BIKE.halfSpan;return [{x:p.x-dx,z:p.z-dz},{x:p.x,z:p.z},{x:p.x+dx,z:p.z+dz}];}
// Exact segment-to-AABB distance, enlarged by capsule radius. No gaps between tyre/body discs.
function segmentBoxDistance(a,b,o){let lo=0,hi=1;for(const [k,min,max] of [['x',o.minX,o.maxX],['z',o.minZ,o.maxZ]]){const d=b[k]-a[k];if(Math.abs(d)<1e-12){if(a[k]<min||a[k]>max){lo=2;break;}}else{let x=(min-a[k])/d,y=(max-a[k])/d;if(x>y)[x,y]=[y,x];lo=Math.max(lo,x);hi=Math.min(hi,y);}}if(lo<=hi)return 0;const boxDist=p=>(p.x-clamp(p.x,o.minX,o.maxX))**2+(p.z-clamp(p.z,o.minZ,o.maxZ))**2;const dx=b.x-a.x,dz=b.z-a.z,den=dx*dx+dz*dz;let best=Math.min(boxDist(a),boxDist(b));for(const x of [o.minX,o.maxX])for(const z of [o.minZ,o.maxZ]){const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/den,0,1);best=Math.min(best,(x-a.x-t*dx)**2+(z-a.z-t*dz)**2);}return best;}
export function blocked(p,world={}){const b=world.road||ROAD,R=BIKE.radius,[a,,c]=capsule(p);for(const q of [a,c])if(q.x-R<b.minX||q.x+R>b.maxX||q.z-R<b.minZ||q.z+R>b.maxZ)return 'bordure';for(const o of world.colliders||[]){if(o.id==='moto-joueur')continue;if(segmentBoxDistance(a,c,o)<R*R)return String(o.id||'obstacle');}return null;}
export function bikeBox(p){const pts=capsule(p),r=BIKE.radius;return{id:'moto-joueur',minX:Math.min(...pts.map(q=>q.x))-r,maxX:Math.max(...pts.map(q=>q.x))+r,minZ:Math.min(...pts.map(q=>q.z))-r,maxZ:Math.max(...pts.map(q=>q.z))+r};}
function holeAt(p,holes){return holes.find(h=>capsule(p).some(a=>((a.x-h.x)/h.rx)**2+((a.z-h.z)/h.rz)**2<1))||null;}
// No stepping when paused. Discard elapsed wall time beyond .1s on resume; never accelerate through a background-tab gap.
export function step(p,input,dt,world={},passenger=false){if(!Number.isFinite(dt)||dt<=0||input.paused)return {...p,events:[]};let n={...p},remaining=Math.min(dt,.1);const events=[];const throttle=clamp(Number(input.throttle)||0,0,1),brake=clamp(Number(input.brake)||0,0,1),steer=clamp(Number(input.steer)||0,-1,1);const holes=world.potholes||POTHOLES;
 while(remaining>1e-9){const h=Math.min(BIKE.maxStep,remaining);remaining-=h;
  if(n.health<=0){n.speed=0;break;}const oldSpeed=n.speed;const targetSteer=steer*BIKE.maxSteer;const delta=clamp(targetSteer-n.steer,-BIKE.steerRate*h,BIKE.steerRate*h);const steering=n.steer+delta;
  let speed=clamp(oldSpeed+(BIKE.accel*throttle*(1-brake)-BIKE.brake*brake-BIKE.drag)*h,0,passenger?BIKE.passengerSpeed:BIKE.maxSpeed);
  const inHole=holeAt(n,holes);if(inHole)speed=Math.min(speed,BIKE.holeSpeed);const travel=(oldSpeed+speed)*.5*h;
  const yaw=wrap(n.yaw+Math.tan(steering)*travel/BIKE.wheelbase),mid=wrap(n.yaw+wrap(yaw-n.yaw)*.5);let q={...n,steer:steering,speed,yaw,x:n.x+Math.cos(mid)*travel,z:n.z+Math.sin(mid)*travel};
  const hit=blocked(q,world);if(hit){const impact=Math.max(oldSpeed,speed);const newHit=n.collision!==hit;const damage=newHit?Math.min(30,Math.max(0,(impact-1.1)*3)):0;n={...n,steer:steering,speed:0,health:Math.max(0,n.health-damage),collision:hit,contacts:n.contacts+(newHit?1:0)};if(newHit)events.push({type:'collision',id:hit,speed:impact,damage});continue;}
  const hole=holeAt(q,holes);if(hole&&n.hole!==hole.id){const impact=speed;const damage=Math.min(25,Math.max(0,(impact-BIKE.holeSpeed)*3.1));q.health=Math.max(0,n.health-damage);q.speed=Math.min(speed,BIKE.holeSpeed);events.push({type:'pothole',id:hole.id,speed:impact,damage});}q.hole=hole?.id||null;const ahead={...q,x:q.x+Math.cos(q.yaw)*.12,z:q.z+Math.sin(q.yaw)*.12};q.collision=n.collision&&blocked(ahead,world)===n.collision?n.collision:null;if(q.collision)q.speed=0;q.distance=n.distance+travel;q.wheelAngle=wrap(n.wheelAngle+travel/BIKE.wheelRadius);if(q.health<=0)q.speed=0;n=q;
 }
 return {...n,events};}
export function stopPose(p){return {...p,speed:0,steer:0,events:[],collision:null};}
export function dismountPosition(p,world){
 if(p.speed>.15)return null;
 const box=bikeBox(p),walkerRadius=.235;
 for(const r of [.95,1.1,1.25,1.35])for(const side of [1,-1]){
  const a=p.yaw+side*Math.PI/2,q={x:p.x+Math.cos(a)*r,z:p.z+Math.sin(a)*r};
  const gap=Math.hypot(q.x-clamp(q.x,box.minX,box.maxX),q.z-clamp(q.z,box.minZ,box.maxZ));
  if(gap>walkerRadius+.015&&world?.canStand?.(q)===true)return q;
 }
 return null;
}

// Manual backward roll while dismounted, no fictional reverse gear. Both the bike and walker must have an unobstructed path.
export function pushBack(p,walker,world){if(p.speed>.15||!walker||distance(p,walker)>1.4||typeof world?.canStand!=='function')return null;const length=.45;let pose=p,q=walker;for(let i=1;i<=9;i++){const dx=-Math.cos(p.yaw)*length*i/9,dz=-Math.sin(p.yaw)*length*i/9;pose={...p,x:p.x+dx,z:p.z+dz};q={x:walker.x+dx,z:walker.z+dz};if(blocked(pose,world)||!world.canStand(q))return null;}return {pose:stopPose({...pose,wheelAngle:wrap(p.wheelAngle-length/BIKE.wheelRadius)}),walker:q};}

// Manoeuvre lente en poussant du pied, moteur sans marche arrière. Balayage de la capsule.
export function footBack(p,world,steer=0){
 if(p.speed>.15||p.health<=0)return null;
 const direction=clamp(Number(steer)||0,-1,1)*BIKE.maxSteer;
 let q={...p};const travel=-.045;
 for(let i=0;i<10;i++){
  const yaw=wrap(q.yaw+Math.tan(direction)*travel/BIKE.wheelbase),mid=wrap(q.yaw+wrap(yaw-q.yaw)*.5);
  q={...q,x:q.x+Math.cos(mid)*travel,z:q.z+Math.sin(mid)*travel,yaw};
  if(blocked(q,world))return null;
 }
 return stopPose({...q,wheelAngle:wrap(p.wheelAngle-.45/BIKE.wheelRadius)});
}

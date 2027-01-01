// Camera obstruction test in the same X/Z footprint space as the street collision system.
// A padded slab intersection catches thin walls between two clear endpoints without sampling gaps.
export function segmentBoxEntry(start,end,box,pad=0){
  let enter=0,exit=1;
  for(const [axis,min,max] of [['x',box.minX-pad,box.maxX+pad],['z',box.minZ-pad,box.maxZ+pad]]){
    const origin=start[axis],delta=end[axis]-origin;
    if(Math.abs(delta)<1e-10){if(origin<min||origin>max)return null;continue;}
    let t0=(min-origin)/delta,t1=(max-origin)/delta;
    if(t0>t1)[t0,t1]=[t1,t0];
    enter=Math.max(enter,t0);exit=Math.min(exit,t1);
    if(enter>exit)return null;
  }
  return enter;
}
function boundsExit(start,end,bounds){
  if(!bounds)return 1;
  let exit=1;
  for(const [axis,min,max] of [['x',bounds.minX,bounds.maxX],['z',bounds.minZ,bounds.maxZ]]){
    const from=start[axis],delta=end[axis]-from;
    if(from<min||from>max)return 0;
    if(delta>0)exit=Math.min(exit,(max-from)/delta);
    else if(delta<0)exit=Math.min(exit,(min-from)/delta);
  }
  return Math.max(0,exit);
}
export function cameraFraction(start,end,colliders,bounds,{ignoreId=null,pad=.18,margin=.07}={}){
  let first=boundsExit(start,end,bounds),obstructed=first<1;
  for(const b of colliders){
    if(ignoreId!==null&&b.id===ignoreId)continue;
    const at=segmentBoxEntry(start,end,b,pad);
    if(at!==null){obstructed=true;first=Math.min(first,at);}
  }
  const distance=Math.hypot(end.x-start.x,end.z-start.z);
  // Clip before the obstruction, not at its surface. Do not retreat if there is no obstruction.
  return !obstructed?1:Math.max(0,first-margin/Math.max(distance,1e-8));
}
export function cameraPlacement(start,end,colliders,bounds,{ignoreId=null,minArm=.78,elevatedY=2.58,alternates=[]}={}){
  const measure=point=>{const fraction=cameraFraction(start,point,colliders,bounds,{ignoreId}),distance=Math.hypot(point.x-start.x,point.z-start.z);return {point,fraction,distance,arm:fraction*distance};};
  let choice=measure(end);
  // When the normal shoulder is pinched by a pole/wall, try two oblique arms.
  // Keep the normal viewpoint if usable; avoid a side flip for a negligible gain.
  if(choice.arm<choice.distance*.55)for(const alternate of alternates){const candidate=measure(alternate);if(candidate.arm>choice.arm+.35)choice=candidate;}
  const {point,fraction,arm}=choice;
  const position={x:start.x+(point.x-start.x)*fraction,y:start.y+(point.y-start.y)*fraction,z:start.z+(point.z-start.z)*fraction};
  // In a narrow corridor keep the camera above the head, not inside the bag or face.
  if(arm<minArm)position.y=Math.max(position.y,elevatedY);
  return position;
}

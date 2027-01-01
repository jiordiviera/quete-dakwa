import {valid as validDay,MOTO_TARGET,SAVE_KEY as DAY_KEY,accounting as dayAccounting} from './day-one-state.js';
import {BIKE,PARK,ROAD,POTHOLES,poseAt,step,stopPose,distance,blocked,dismountPosition,bikeBox,pushBack,footBack} from './bike-physics.mjs';
export const SAVE_KEY='akwa-v2-day-two-bike-v1';
export const TERMS=Object.freeze({purchase:MOTO_TARGET,rent:100,deposit:100,fare:350});
// Proposed coordinates for one real block; integrate and verify against live colliders before visual release.
export const COURSE=Object.freeze({id:'akwa-course-initiation-01',label:'AKWA COURSE · Première course',pickup:{x:18.8,z:4.15},drop:{x:1.5,z:4.15},park:PARK,fee:TERMS.fare,pickupRadius:1.35,dropRadius:1.35});
// Two separate clients after the introductory journey; coordinates are actual navigable stops.
export const DAILY_COURSES=Object.freeze([
 Object.freeze({...COURSE,id:'akwa-course-matin',label:'Alain · Trajet du matin',client:'Alain',from:'Loueur',to:'Galerie',fee:450}),
 Object.freeze({...COURSE,id:'akwa-course-retour',label:'Moussa · Retour au quartier',client:'Moussa',from:'Galerie',to:'Loueur',pickup:COURSE.drop,drop:COURSE.pickup,fee:550})
]);
export const LONG_COURSES=Object.freeze([
 Object.freeze({...COURSE,id:'akwa-course-bureaux',label:'Célestin · Rendez-vous aux bureaux',client:'Célestin',from:'Loueur',to:'Bureaux',drop:{x:38,z:4.15},fee:700}),
 Object.freeze({...COURSE,id:'akwa-course-marche',label:'Moussa · Tournée des commerces',client:'Moussa',from:'Bureaux',to:'Dépôt ouest',pickup:{x:38,z:4.15},via:{x:1.5,z:4.15},drop:{x:-14,z:4.15},fee:1100})
]);
const scheduleFor=day=>day===2?[COURSE]:day===3?DAILY_COURSES:LONG_COURSES;
export const dayNumber=s=>s.career?2+s.career.history.length:2;
export const currentCourse=s=>s.career?scheduleFor(dayNumber(s))[s.career.results.length]:COURSE;
export const targetStop=s=>{const c=currentCourse(s);return c.via&&(s.career?.leg??0)===0?c.via:c.drop;};
export const hasStopover=s=>!!currentCourse(s).via&&(s.career?.leg??0)===0;
export const hasNextCourse=s=>!!s.career&&s.career.results.length<scheduleFor(dayNumber(s)).length-1&&['completed','cancelled'].includes(s.course);
export const dayClosed=s=>s.rentUsed&&s.access==='none'||!!s.career?.closed||s.recoveredOwned===true;
// One walking job when the player cannot fund the next rental, never a repeated cash grant.
export const EMERGENCY=Object.freeze({pickup:{x:2.55,z:1.28},drop:COURSE.park,fee:200,radius:1.8});
export const emergencyEarned=s=>s.emergencyJob==='done'?EMERGENCY.fee:0;
export const needsEmergencyJob=s=>!s.owned&&s.access==='none'&&!s.rentUsed&&s.emergencyJob!=='done'&&s.cash+s.savings<TERMS.rent+TERMS.deposit;
const completedDelta=status=>status==='completed'?1:status==='cancelled'?-1:0;
const summaryFor=s=>({day:dayNumber(s),cash:s.cash,savings:s.savings,reputation:s.reputation,earned:s.fareEarned,rent:s.rentPaid,damage:s.depositLost,purchase:s.purchasePaid,owned:s.owned,outcomes:[...(s.career?.results||[]),s.course],health:s.bike.health,...(emergencyEarned(s)?{emergencyEarned:emergencyEarned(s)}:{})});
function opening(s){const prior=s.career?.history.at(-1);return prior?{cash:prior.cash,savings:prior.savings,reputation:prior.reputation,owned:prior.owned,health:prior.health}:{cash:s.origin.cash,savings:s.origin.savings,reputation:s.origin.reputation,owned:false,health:100};}
function validCareer(s){if(s.career===undefined)return true;const c=s.career;if(!c||!Array.isArray(c.history)||c.history.length<1||c.history.length>1000||!Array.isArray(c.results)||c.results.length>=scheduleFor(dayNumber(s)).length||!c.results.every(x=>['completed','cancelled'].includes(x))||typeof c.closed!=='boolean'||![0,1].includes(c.leg??0))return false;
 const live=currentCourse(s);if((c.leg??0)===1&&(!live.via||!["aboard","completed","cancelled"].includes(s.course)))return false;if(live.via&&s.course==="completed"&&(c.leg??0)!==1)return false;
 let prev={cash:s.origin.cash,savings:s.origin.savings,reputation:s.origin.reputation,owned:false};
 for(let i=0;i<c.history.length;i++){const h=c.history[i],schedule=scheduleFor(i+2);if(!h||h.day!==i+2||!['cash','savings','reputation','earned','rent','damage','purchase'].every(k=>int(h[k]))||h.cash<0||h.savings<0||!Number.isFinite(h.health)||h.health<0||h.health>100||typeof h.owned!=='boolean'||!Array.isArray(h.outcomes)||h.outcomes.length<1||h.outcomes.length>schedule.length||h.outcomes.some((x,j)=>!['completed','cancelled','available'].includes(x)||(j<h.outcomes.length-1&&x==='available')))return false;
  if(![0,EMERGENCY.fee].includes(h.emergencyEarned??0)||((h.emergencyEarned??0)>0&&prev.cash+prev.savings>=TERMS.rent+TERMS.deposit)||h.earned!==h.outcomes.reduce((sum,x,j)=>sum+(x==='completed'?schedule[j].fee:0),0)||h.reputation!==prev.reputation+h.outcomes.reduce((sum,x)=>sum+completedDelta(x),0)||h.purchase!==(h.owned&&!prev.owned?TERMS.purchase:0)||prev.owned&&!h.owned||![0,TERMS.rent].includes(h.rent)||h.damage<0||h.damage>TERMS.deposit||(!h.rent&&h.damage)||(!h.rent&&!h.owned)||prev.cash+prev.savings+h.earned+(h.emergencyEarned??0)-h.rent-h.damage-h.purchase!==h.cash+h.savings)return false;prev=h;}
 return !c.closed||s.owned&&!s.riding&&!['accepted','aboard'].includes(s.course);
}
const clone=s=>structuredClone(s),int=n=>Number.isSafeInteger(n),near=(a,b,r=1.35)=>a&&b&&distance(a,b)<=r;
const closeToBike=(walker,p)=>near(walker,p,1.4);
const stationary=p=>p.speed<=.15;
const totals=s=>({opening:opening(s).cash+opening(s).savings,earned:s.fareEarned+emergencyEarned(s),spent:s.rentPaid+s.purchasePaid+s.depositLost,held:s.deposit,cash:s.cash,reserve:s.savings});
export const accounting=s=>{const t=totals(s);return t.opening+t.earned-t.spent-t.held===t.cash+t.reserve;};
export function importDay(day){if(!validDay(day)||!dayAccounting(day)||day.stage!==7||!int(day.cash)||!int(day.savings))return null;return {version:1,revision:0,origin:clone(day),cash:day.cash,savings:day.savings,reputation:day.reputation,access:'none',rentUsed:false,owned:false,rentPaid:0,purchasePaid:0,deposit:0,depositLost:0,fareEarned:0,course:'available',bike:poseAt(),checkpoint:{x:PARK.x,z:PARK.z,yaw:PARK.yaw},riding:false};}
export function valid(s){if(!s||s.version!==1||!int(s.revision)||s.revision<0||!validDay(s.origin)||s.origin.stage!==7)return false;
 if(!validCareer(s))return false;
 if(![undefined,'carrying','done'].includes(s.emergencyJob)||![undefined,true].includes(s.recoveredOwned))return false;
 if(s.emergencyJob!==undefined&&(opening(s).cash+opening(s).savings>=TERMS.rent+TERMS.deposit||s.emergencyJob==='carrying'&&(s.rentUsed||s.access!=='none'||s.owned)))return false;
 if(s.recoveredOwned===true&&(!s.owned||s.riding||s.bike?.health!==0||['accepted','aboard'].includes(s.course)))return false;
 if(!['cash','savings','reputation','rentPaid','purchasePaid','deposit','depositLost','fareEarned'].every(k=>int(s[k]))||s.cash<0||s.savings<0||!['none','rented','owned'].includes(s.access)||!['available','accepted','aboard','completed','cancelled'].includes(s.course)||typeof s.owned!=='boolean'||typeof s.rentUsed!=='boolean'||typeof s.riding!=='boolean'||!accounting(s))return false;
 const prior=opening(s),contract=currentCourse(s),earned=(s.career?.results||[]).reduce((sum,x,i)=>sum+(x==='completed'?scheduleFor(dayNumber(s))[i].fee:0),0)+(s.course==='completed'?contract.fee:0),rep=prior.reputation+(s.career?.results||[]).reduce((sum,x)=>sum+completedDelta(x),0)+completedDelta(s.course);
 if(s.rentPaid!==(s.rentUsed?TERMS.rent:0)||s.purchasePaid!==(s.owned&&!prior.owned?TERMS.purchase:0)||prior.owned&&!s.owned||s.owned!==(s.access==='owned')||s.deposit!==(s.access==='rented'?TERMS.deposit:0)||s.depositLost<0||s.depositLost>TERMS.deposit||(!s.rentUsed&&(s.depositLost!==0||s.access==='rented'))||(s.access==='rented'&&s.depositLost!==0)||s.fareEarned!==earned||s.reputation!==rep||(s.riding&&s.access==='none')||(s.course==='aboard'&&(!s.riding||s.access==='none'))||(s.course==='accepted'&&s.access==='none'))return false;
 const p=s.bike,c=s.checkpoint;if(!p||!c||![p.x,p.z,p.yaw,p.speed,p.steer,p.distance,p.wheelAngle,p.health,p.contacts,c.x,c.z,c.yaw].every(Number.isFinite)||p.speed<0||p.speed>BIKE.maxSpeed+.001||p.health<0||p.health>100||p.distance<0||!int(p.contacts)||p.contacts<0||blocked(p,{road:ROAD})||blocked(c,{road:ROAD}))return false;return true;}
export function wallet(s){return {...totals(s),target:TERMS.purchase,missingForPurchase:Math.max(0,TERMS.purchase-s.cash-s.savings),missingReserveForPurchase:Math.max(0,TERMS.purchase-s.savings),rentalAvailable:!s.rentUsed&&s.access==='none'&&s.cash+s.savings>=TERMS.rent+TERMS.deposit};}
// Financial/interaction transitions. Coordinates must come from the authoritative current game simulation, not UI-supplied values.
export function transition(s,event,ctx={}){if(!valid(s))return null;const n=clone(s),p=s.bike,t=event.type,contract=currentCourse(s),atPark=near(ctx.walker,COURSE.park,1.5)||s.riding&&near(p,COURSE.park,1.5),safeBike=!blocked(p,ctx.world||{});let result={};
 if(dayClosed(s)&&!['reserve-to-cash','cash-to-reserve','next-day'].includes(t))return null;
 switch(t){
  case 'next-day':{if(!dayClosed(s)||dayNumber(s)>=1001)return null;const hist=[...(s.career?.history||[]),summaryFor(s)];n.career={history:hist,results:[],closed:false,leg:0};n.rentUsed=false;n.rentPaid=0;n.purchasePaid=0;n.deposit=0;n.depositLost=0;n.fareEarned=0;n.course='available';n.access=s.owned?'owned':'none';n.riding=false;n.bike=poseAt();if(s.owned)n.bike.health=s.recoveredOwned?25:s.bike.health;delete n.recoveredOwned;delete n.emergencyJob;n.checkpoint={...PARK};break;}
  case 'start-emergency-job':if(!needsEmergencyJob(s)||s.emergencyJob!==undefined||!near(ctx.walker,EMERGENCY.pickup,EMERGENCY.radius))return null;n.emergencyJob='carrying';break;
  case 'finish-emergency-job':if(!needsEmergencyJob(s)||s.emergencyJob!=='carrying'||!near(ctx.walker,EMERGENCY.drop,EMERGENCY.radius))return null;n.emergencyJob='done';n.cash+=EMERGENCY.fee;break;
  case 'next-course':if(!hasNextCourse(s)||!s.riding||!stationary(p)||!safeBike||p.health<=0)return null;n.career.results.push(s.course);n.career.leg=0;n.course='available';break;
  case 'close-shift':if(!s.career||!s.owned||s.riding||!stationary(p)||!near(p,COURSE.park,1.5)||!near(ctx.walker,p,1.4)||['accepted','aboard'].includes(s.course)||!safeBike)return null;n.career.closed=true;break;
  case 'reserve-to-cash':{const a=event.amount;if(s.riding||!int(a)||a<=0||s.savings<a)return null;n.savings-=a;n.cash+=a;break;}
  case 'cash-to-reserve':{const a=event.amount;if(s.riding||!int(a)||a<=0||s.cash<a)return null;n.cash-=a;n.savings+=a;break;}
  case 'rent':if(s.access!=='none'||s.rentUsed||s.cash<TERMS.rent+TERMS.deposit||!atPark||blocked(PARK,ctx.world||{}))return null;n.access='rented';n.rentUsed=true;n.cash-=TERMS.rent+TERMS.deposit;n.rentPaid=TERMS.rent;n.deposit=TERMS.deposit;n.bike=poseAt();break;
  case 'purchase':{if(s.access!=='none'||s.owned||!atPark||s.savings<TERMS.purchase||blocked(PARK,ctx.world||{}))return null;n.savings-=TERMS.purchase;n.purchasePaid=TERMS.purchase;n.access='owned';n.owned=true;n.bike=poseAt();break;}
  case 'mount':if(s.access==='none'||s.riding||!stationary(p)||p.health<=0||!safeBike||!closeToBike(ctx.walker,p))return null;n.riding=true;break;
  case 'dismount':{if(!s.riding||s.course==='aboard'||!stationary(p)||!safeBike)return null;const q=dismountPosition(p,ctx.world);if(!q)return null;n.riding=false;n.bike=stopPose(p);result.walker=q;break;}
  case 'push-back':{if(s.access==='none'||s.riding||!stationary(p)||s.course==='aboard')return null;const q=pushBack(p,ctx.walker,ctx.world);if(!q)return null;n.bike=q.pose;result.walker=q.walker;break;}
  case 'foot-back':{if(!s.riding||s.access==='none'||!stationary(p))return null;const q=footBack(p,ctx.world,event.steer);if(!q)return null;n.bike=q;break;}
  case 'accept-course':if(s.access==='none'||s.course!=='available'||!s.riding||!stationary(p)||!near(p,contract.pickup)||!safeBike||p.health<=0)return null;n.course='accepted';break;
  case 'pickup':if(s.course!=='accepted'||!s.riding||!stationary(p)||!near(p,contract.pickup)||!safeBike||p.health<=0)return null;n.course='aboard';break;
  case 'stopover':if(s.course!=='aboard'||!s.riding||!stationary(p)||!hasStopover(s)||!near(p,contract.via)||!safeBike||p.health<=0)return null;n.career.leg=1;break;
  case 'drop':if(hasStopover(s)||s.course!=='aboard'||!s.riding||!stationary(p)||!near(p,contract.drop)||!safeBike||p.health<=0)return null;n.course='completed';n.fareEarned+=contract.fee;n.cash+=contract.fee;n.reputation++;break;
  case 'cancel-course':if(!['accepted','aboard'].includes(s.course)||!stationary(p)||(!safeBike&&p.health>0))return null;n.course='cancelled';n.reputation--;break;
  case 'return-rental':{if(s.access!=='rented'||s.riding||!stationary(p)||!near(p,COURSE.park,1.5)||!near(ctx.walker,p,1.4)||['accepted','aboard'].includes(s.course)||!safeBike)return null;const damage=Math.min(TERMS.deposit,Math.ceil(100-p.health));n.depositLost=damage;n.cash+=s.deposit-damage;n.deposit=0;n.access='none';break;}
  case 'recover-owned':{ // Workshop assistance: surrender the remaining shift and restart tomorrow at 25% health.
   if(!s.owned||s.access!=='owned'||p.health>0||!stationary(p)||['accepted','aboard'].includes(s.course)||(!s.riding&&!closeToBike(ctx.walker,p)))return null;
   n.riding=false;n.recoveredOwned=true;if(n.career)n.career.closed=true;result.recovery=true;break;}
  case 'recover-rental':{ // Explicit breakdown rescue: no fare; no debt; surrender whole caution if disabled away from depot.
   if(s.access!=='rented'||p.health>0||!stationary(p)||['accepted','aboard'].includes(s.course)||(!s.riding&&!closeToBike(ctx.walker,p)))return null;n.depositLost=s.deposit;n.deposit=0;n.access='none';n.riding=false;result.recovery=true;break;}
  case 'record-incident':if(!s.riding||s.access==='none'||!p.events?.some(e=>['pothole','collision'].includes(e.type)&&e.damage>0))return null;n.bike.events=[];break; // preserve last safe checkpoint, but store the damage immediately.
  case 'checkpoint':if(!stationary(p)||!safeBike||s.access==='none')return null;break;
  default:return null;
 }
 if(['rent','purchase','mount','dismount','push-back','foot-back','accept-course','pickup','drop','checkpoint','return-rental','recover-rental','next-course','close-shift','stopover'].includes(t))n.checkpoint={x:n.bike.x,z:n.bike.z,yaw:n.bike.yaw};
 n.revision++;return valid(n)?{state:n,...result}:null;}
// Simulation does not invent money or progression and never increments save revision frame by frame.
export function simulate(s,input,dt,world){if(!s.riding||s.access==='none'||input.paused)return s;const p=step(s.bike,input,dt,world,s.course==='aboard');return {...s,bike:p};}
// Durable save only after a successful synchronous write, with one key and monotonic revision.
// Local storage is not tamper-proof and does not provide multi-tab transactions: integration must permit only one active game tab.
export function read(storage){try{const raw=storage.getItem(SAVE_KEY);if(raw!==null){const s=JSON.parse(raw);return valid(s)?{state:s,saved:true}:{state:null,notice:'Sauvegarde Jour 2 incompatible ; ne pas écraser automatiquement.'};}const rawDay=storage.getItem(DAY_KEY);const s=rawDay&&importDay(JSON.parse(rawDay));return s?{state:s,saved:false}:{state:null,notice:'Termine le Jour 1 pour accéder au Jour 2.'};}catch{return {state:null,notice:'Sauvegarde locale indisponible ou illisible.'};}}
export function begin(storage){const r=read(storage);if(!r.state)return r;if(r.saved)return r;try{storage.setItem(SAVE_KEY,JSON.stringify(r.state));return {...r,saved:true};}catch{return {state:null,notice:'Impossible de créer la sauvegarde Jour 2.'};}}
export function commit(storage,s,event,ctx){const r=transition(s,event,ctx);if(!r)return {ok:false,state:s,reason:'Action impossible'};try{const prior=JSON.parse(storage.getItem(SAVE_KEY));if(!valid(prior)||prior.revision!==s.revision||JSON.stringify(prior.origin)!==JSON.stringify(s.origin))return {ok:false,state:s,reason:'Sauvegarde modifiée ailleurs ; recharge avant de continuer.'};storage.setItem(SAVE_KEY,JSON.stringify(r.state));return {ok:true,...r};}catch{return {ok:false,state:s,reason:'Échec de sauvegarde : action non validée.'};}}
// Resume at last saved checkpoint, never at speed. The adapter resolves newly occupied geometry before enabling simulation.
export function resume(s,world){if(!valid(s))return {state:null,blocked:'Sauvegarde incompatible'};if(dayClosed(s))return {state:{...s,bike:stopPose(s.bike)},blocked:null};const p=stopPose({...s.bike,...s.checkpoint});const hit=blocked(p,world);return hit?{state:null,blocked:hit,retry:true}:{state:{...s,bike:p},blocked:null};}
export {bikeBox,POTHOLES};

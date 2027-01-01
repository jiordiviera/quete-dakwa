// No synthesized fallback: only individually approved takes are eligible.
// Voice IDs describe fictional characters, not the identity of the source speaker.
export const voiceState=()=>({actorVoices:{},lastTake:{},uses:{}});
export function selectVoiceTake(state,bank,actorId,lineId){
 const valid=bank.filter(x=>x.approved===true&&typeof x.voiceId==="string"&&x.voiceId&&typeof x.takeId==="string"&&x.takeId&&typeof x.asset==="string"&&x.asset&&x.lineId===lineId);
 if(!valid.length)return null;
 const voiceIds=[...new Set(valid.map(x=>x.voiceId))].sort();
 const assigned=state.actorVoices[actorId];
 if(assigned&&!voiceIds.includes(assigned))return null; // never change one NPC's voice mid-dialogue
 const counts=Object.values(state.actorVoices).reduce((a,v)=>(a[v]=(a[v]||0)+1,a),{});
 const voice=assigned||voiceIds.reduce((a,b)=>(counts[b]||0)<(counts[a]||0)?b:a,voiceIds[0]);
 const pool=valid.filter(x=>x.voiceId===voice);
 const key=actorId+":"+lineId,last=state.lastTake[key],choices=pool.length>1?pool.filter(x=>x.takeId!==last):pool;
 const take=choices.reduce((a,b)=>(state.uses[key+":"+b.takeId]||0)<(state.uses[key+":"+a.takeId]||0)?b:a,choices[0]);
 return {take,state:{actorVoices:{...state.actorVoices,[actorId]:voice},lastTake:{...state.lastTake,[key]:take.takeId},uses:{...state.uses,[key+":"+take.takeId]:(state.uses[key+":"+take.takeId]||0)+1}}};
}

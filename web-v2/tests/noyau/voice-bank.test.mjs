import assert from "node:assert/strict";import {test} from "node:test";
import {voiceState,selectVoiceTake} from "../../lib/noyau/voice-bank.mjs";
const bank=["A","B","C","D"].flatMap(voiceId=>["1","2"].map(takeId=>({voiceId,takeId,lineId:"BW1",asset:voiceId+takeId+".ogg",approved:true})));
test("quatre voix distinctes lors des premières rencontres, identité stable ensuite",()=>{
 let s=voiceState(),voices=[];
 for(let i=0;i<4;i++){const r=selectVoiceTake(s,bank,"moto-"+i,"BW1");s=r.state;voices.push(r.take.voiceId);}
 assert.equal(new Set(voices).size,4);
 const r=selectVoiceTake(s,bank,"moto-0","BW1");assert.equal(r.take.voiceId,voices[0]);assert.notEqual(r.take.takeId,s.lastTake["moto-0:BW1"]);
});
test("aucune piste non approuvée ni changement de voix forcé",()=>{
 assert.equal(selectVoiceTake(voiceState(),bank.map(x=>({...x,approved:false})),"moto","BW1"),null);
 const r=selectVoiceTake(voiceState(),bank,"moto","BW1");
 assert.equal(selectVoiceTake(r.state,bank.filter(x=>x.voiceId!==r.take.voiceId),"moto","BW1"),null);
});

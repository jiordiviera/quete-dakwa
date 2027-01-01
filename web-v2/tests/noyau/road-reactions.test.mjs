import assert from "node:assert/strict";
import {test} from "node:test";
import {roadReaction,roadReactionState,ROAD_REACTIONS} from "../../lib/noyau/road-reactions.mjs";
const incident={id:"brake-1",actorId:"moto-4",actorKind:"benskineur",type:"emergency-brake",causedByPlayer:true};
test("aucune insulte à un passant ou sur une simple proximité",()=>{
  const s=roadReactionState();
  assert.equal(roadReaction(s,{...incident,actorKind:"passant"},0),null);
  assert.equal(roadReaction(s,{...incident,type:"proximity"},0),null);
  assert.equal(roadReaction(s,{...incident,causedByPlayer:false},0),null);
});
test("réaction liée au freinage, anti-répétition et variété",()=>{
  const s=roadReactionState(),r=roadReaction(s,incident,0);
  assert.equal(r.line.francam,"Je t’ai fait quoi, mon frère ?");
  assert.equal(roadReaction(r.state,incident,60),null);
  assert.equal(roadReaction(r.state,{...incident,id:"brake-2"},5),null);
  assert.equal(roadReaction(r.state,{...incident,id:"brake-3",actorId:"moto-5"},1),null);
  assert.notEqual(roadReaction(r.state,{...incident,id:"brake-4"},17).line.id,r.line.id);
});
test("les insultes fortes ne sont réservées qu'à un vrai danger",()=>{
  const s=roadReactionState();
  assert.equal(roadReaction(s,{...incident,type:"near-miss",confirmed:false,severe:true},0),null);
  const a=roadReaction(s,{...incident,type:"near-miss",confirmed:true,severe:true},0);
  const b=roadReaction(a.state,{...incident,id:"hit-2",type:"collision",impact:true},17);
  const c=roadReaction(b.state,{...incident,id:"hit-3",type:"collision",impact:true},34);
  assert.equal(a.line.francam,"Mouf ! Imbécile, tu regardes où, mon frère ?");
  assert.equal(c.line.francam,"Mouf ta maman !");
  for(const l of Object.values(ROAD_REACTIONS).flat())assert(l.francam&&l.fr&&l.en);
});

test("taximan a ses répliques, différentes du benskineur",()=>{
 const r=roadReaction(roadReactionState(),{...incident,actorKind:"taximan"},0);
 assert.equal(r.line.speaker,"Taximan");assert.equal(r.line.id,"TW1");
 const c=roadReaction(r.state,{...incident,actorKind:"taximan",id:"hit",type:"collision",impact:true},17);
 assert.equal(c.line.id,"TD1");
});

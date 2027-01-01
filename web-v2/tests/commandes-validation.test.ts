import assert from "node:assert/strict";
import { test } from "node:test";
import { toucheAutorisee, touchesValides, TOUCHES_INITIALES } from "../lib/touches.ts";
import { initiale, relire } from "../lib/sauvegarde.ts";
import { actionDeTouche, definirTouches } from "../lib/input.ts";

test("la conduite et la marche ne se remappent pas comme actions",()=>{
 for(const k of ["w","W","a","s","d","z","q"," ","Enter","Escape","Shift","Tab","ArrowUp"])assert.equal(toucheAutorisee(k),false,k);
 assert.equal(toucheAutorisee("R"),true);assert.equal(toucheAutorisee("é"),true);assert.equal(toucheAutorisee("8"),true);
});
test("mapping importé interdit ou dupliqué est remplacé par les valeurs sûres",()=>{
 assert.deepEqual(touchesValides({ok:"z",pause:"p",sac:"p",tel:" "}),TOUCHES_INITIALES);
 assert.deepEqual(touchesValides({ok:"Z",pause:"U",sac:"U",tel:"4"}),TOUCHES_INITIALES);
 assert.deepEqual(touchesValides({ok:"R",pause:"U",sac:"K",tel:"4"}),{ok:"r",pause:"u",sac:"k",tel:"4"});
 definirTouches({ok:"z",pause:"p",sac:"p",tel:" "});assert.equal(actionDeTouche("z"),undefined);assert.equal(actionDeTouche("p"),"pause");assert.equal(actionDeTouche("i"),"sac");
});
test("les volumes enregistrés sont bornés et finis ; pas de DOMException dans Audio.volume",()=>{
 const s=relire(JSON.stringify({...initiale,reglages:{...initiale.reglages,musique:999,voix:-20,ambiance:15}}))!;
 assert.equal(s.reglages.musique,100);assert.equal(s.reglages.voix,0);assert.equal(s.reglages.ambiance,15);
 const inf=relire(JSON.stringify(initiale).replace('"musique":70','"musique":1e999'))!;assert.equal(inf.reglages.musique,70);
});

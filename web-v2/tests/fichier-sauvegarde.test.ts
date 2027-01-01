import assert from "node:assert/strict";
import { test } from "node:test";
import * as j1 from "../lib/noyau/day-one-state.js";
import * as j2 from "../lib/noyau/bike-state.mjs";
import { initiale, CLE_PREFERENCES } from "../lib/sauvegarde.ts";
import { lire, commencerJour2 } from "../lib/partie.ts";
import { exporterFichier, importerFichier } from "../lib/fichier-sauvegarde.ts";
function memoire() {
  const map = new Map<string,string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k,v), removeItem: (k: string) => void map.delete(k) };
}
function partieMoto() {
  let day = j1.fresh();
  const apply = (e: j1.EvenementJour1) => { day = j1.transition(day,e)!; assert.ok(day); };
  apply({type:"offer",order:"safe"});
  for (const [product,n] of Object.entries(j1.OFFERS.safe.recipe)) for (let i=0;i<n;i++) apply({type:"pack-item",product:product as j1.Produit,delta:1});
  apply({type:"pack-confirm"}); apply({type:"help-choice",help:false}); apply({type:"deliver"}); apply({type:"settle",save:true});
  const s = memoire(); s.setItem(j1.SAVE_KEY,JSON.stringify(day));
  const moto = commencerJour2(s).state!;
  const rented = j2.commit(s,moto,{type:"rent"},{walker:j2.COURSE.park}); assert.ok(rented.ok);
  return {s, state:rented.state};
}
const ancienne = "quete-dakwa:mission";

test("export Jour 2 restaurable avec caution, réserve et checkpoint exacts ; V1 préservée", () => {
  const {s,state}=partieMoto(), t=memoire();
  t.setItem(ancienne, 'ancienne progression');
  const fichier=exporterFichier(s)!; assert.ok(importerFichier(t,fichier));
  assert.deepEqual(lire(t).partie,{jour:2,etat:state}); assert.equal(t.getItem(ancienne),'ancienne progression');
  const reexport=JSON.parse(exporterFichier(t)!); assert.deepEqual(reexport.jour2,state);
});
test("import avec origine du jour 1 incohérente refusé avant toute écriture",()=>{
  const {s}=partieMoto(), t=memoire(); t.setItem(ancienne,'v1');
  const obj=JSON.parse(exporterFichier(s)!); obj.jour1=j1.fresh();
  assert.equal(importerFichier(t,JSON.stringify(obj)),false); assert.deepEqual([...t.map],[[ancienne,'v1']]);
});
test("corruption du jour 2 refusée ; rien n'est écrasé",()=>{
  const {s}=partieMoto(), t=memoire(); t.setItem(CLE_PREFERENCES,JSON.stringify(initiale));
  const avant=[...t.map], obj=JSON.parse(exporterFichier(s)!); obj.jour2.cash+=5000;
  assert.equal(importerFichier(t,JSON.stringify(obj)),false); assert.deepEqual([...t.map],avant);
});
test("préférences seules gardent les deux sauvegardes",()=>{
  const {s,state}=partieMoto(); assert.ok(importerFichier(s,JSON.stringify({...initiale,langue:"en"}))); assert.deepEqual(lire(s).partie,{jour:2,etat:state});
});
test("restaurer le jour 1 remplace le jour 2 seulement après confirmation de l'appelant",()=>{
  const {s}=partieMoto(), t=memoire(); t.setItem(j1.SAVE_KEY,JSON.stringify(j1.fresh()));
  assert.ok(importerFichier(s,exporterFichier(t)!)); assert.equal(s.getItem(j2.SAVE_KEY),null); assert.deepEqual(lire(s).partie,{jour:1,etat:j1.fresh()});
});
test("quota refusé à l'écriture finale restaure le précédent jour 1 et les préférences",()=>{
  const {s}=partieMoto(), t=memoire(); t.setItem(j1.SAVE_KEY,JSON.stringify(j1.fresh())); t.setItem(CLE_PREFERENCES,JSON.stringify({...initiale,langue:"en"}));
  const avant=[...t.map];
  const refuses={ ...t,setItem:(k:string,v:string)=>{if(k===j2.SAVE_KEY)throw Error("quota");t.setItem(k,v);} };
  assert.equal(importerFichier(refuses,exporterFichier(s)!),false); assert.deepEqual([...t.map],avant);
});
test("révision modifiée après restauration empêche l'ancien onglet de réécrire",()=>{
  const {s,state}=partieMoto(); assert.ok(importerFichier(s,exporterFichier(s)!)); const nouveau=lire(s).partie!;
  assert.equal(nouveau.jour,2); if(nouveau.jour===2)assert.equal(nouveau.etat.revision,state.revision+1);
  assert.equal(j2.commit(s,state,{type:"cash-to-reserve",amount:1}).ok,false);
});
test("ne pas exporter une sauvegarde illisible comme si elle était complète",()=>{
  const t=memoire();t.setItem(j2.SAVE_KEY,'cassée');assert.equal(exporterFichier(t),null);
});

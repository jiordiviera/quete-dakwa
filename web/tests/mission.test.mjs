import test from 'node:test';
import assert from 'node:assert/strict';
import { createMission, clearMission, SELLER, CLIENT, RIDER, LOADER, WATER, TAXIMAN } from '../game/mission.ts';

const KEY = 'quete-dakwa:mission';
function fixture(saved) {
  const values = new Map(saved ? [[KEY, JSON.stringify(saved)]] : []);
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  let hud, rides = 0;
  const make = () => createMission(value => { hud = value; }, () => { rides++; });
  const result = { game:make(), reload() { result.game = make(); result.game.hud(); }, hud: () => hud, rides: () => rides, saved: () => JSON.parse(values.get(KEY) ?? 'null') };
  result.game.hud();
  return result;
}
const take = (g, person, index=0) => {
  const line = g.line(person);
  assert.ok(line?.choices?.[index], 'choix disponible pour ' + person);
  return line.choices[index].go();
};

test('trois missions à pied, progression et récompenses à chaque étape', () => {
  const f = fixture();
  const g = f.game;
  assert.equal(g.target(), SELLER);
  take(g, SELLER, 1);
  assert.equal(g.target(), SELLER);
  take(g, SELLER);
  assert.equal(g.target(), CLIENT);
  take(g, CLIENT);
  assert.equal(f.hud().money, 2500);
  assert.equal(f.hud().info, 'Mission 2/3');
  take(g, CLIENT, 1);
  assert.equal(g.target(), CLIENT);
  take(g, CLIENT);
  assert.equal(g.target(), SELLER);
  take(g, SELLER);
  assert.equal(f.hud().money, 2900);
  assert.equal(g.target(), LOADER);
  take(g, LOADER);
  assert.equal(g.target(), WATER);
  take(g, WATER);
  assert.equal(f.hud().money, 2700);
  assert.equal(g.target(), LOADER);
  take(g, LOADER);
  assert.equal(g.target(), null);
  assert.equal(f.hud().money, 3400);
  assert.equal(f.hud().info, '3 missions terminées');
});

test('la sauvegarde historique fini conserve son argent et démarre la mission 2', () => {
  const f = fixture({step:'fini', money:2200, rode:true});
  assert.equal(f.game.target(), CLIENT);
  assert.equal(f.hud().money, 2200);
  take(f.game, CLIENT);
  f.reload();
  assert.equal(f.game.target(), SELLER);
  assert.equal(f.hud().money, 2200);
  take(f.game, SELLER);
  assert.equal(f.hud().money, 2600);
  f.reload();
  assert.equal(f.game.target(), LOADER);
});

test('négociation et sauvegarde: un seul paiement et une seule récompense', () => {
  const f = fixture({step:'eau-achat', money:900, rode:false});
  const price = take(f.game, WATER, 1).choices[0].go;
  price(); price();
  assert.equal(f.hud().money, 750);
  f.reload();
  const paid = f.game.line(LOADER).choices[0].go;
  paid(); paid();
  assert.equal(f.hud().money, 1450);
  f.reload();
  assert.equal(f.game.target(), null);
  assert.equal(f.hud().money, 1450);
});

test('course en benskin de la première mission : négociation et pas de double débit', () => {
  const f = fixture();
  take(f.game, SELLER);
  const ride = take(f.game, RIDER, 1).choices[0].go;
  ride(); ride();
  assert.equal(f.hud().money, 750);
  assert.equal(f.rides(), 1);
  const delivery = f.game.line(CLIENT).choices[0].go;
  delivery(); delivery();
  assert.equal(f.hud().money, 2250);
  assert.equal(f.game.target(), CLIENT);
  assert.equal(f.game.line(RIDER).choices, undefined);
});

test('une nouvelle partie réinitialise même les missions terminées', () => {
  const f = fixture({step:'fini-v2', money:3500, rode:true});
  clearMission();
  f.reload();
  assert.equal(f.game.target(), SELLER);
  assert.equal(f.hud().money, 1000);
  assert.equal(f.saved(), null);
});

test('sauvegarde illisible et stockage bloqué : jeu jouable en mémoire', () => {
  const f = fixture({step:'unknown', money:-100, rode:false});
  assert.equal(f.hud().money, 1000);
  globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  f.reload();
  take(f.game, SELLER);
  take(f.game, CLIENT);
  assert.equal(f.hud().money, 2500);
});

test('le panier fragile récompense la marche et pénalise uniquement les mètres courus', () => {
  const f = fixture({step:'panier-offre', money:2500});
  take(f.game, CLIENT, 2);
  assert.match(f.hud().cargo, /300 F/);
  for (let i=0;i<50;i++) f.game.moved(1, false);
  f.game.moved(0, true); f.game.moved(80, true); f.game.moved(NaN, true);
  assert.match(f.hud().cargo, /300 F/);
  for (let i=0;i<10;i++) f.game.moved(0.5, true);
  assert.match(f.hud().cargo, /250 F/);
  f.reload();
  assert.match(f.hud().cargo, /250 F/);
  const claim=f.game.line(SELLER).choices[0].go;
  claim(); claim();
  assert.equal(f.hud().money, 3150);
  assert.equal(f.game.target(), LOADER);
});
test('le bonus fragile peut être perdu sans bloquer la mission', () => {
  const f=fixture({step:'panier-retour', money:2500, fragile:true, ran:29});
  f.game.moved(1,true);
  take(f.game,SELLER);
  assert.equal(f.hud().money,2900);
});
test('une commande d’eau supplémentaire exige un détour et paie une seule fois', () => {
  const f=fixture({step:'eau-achat',money:400});
  const buy=f.game.line(WATER).choices[2].go;
  buy(); buy();
  assert.equal(f.hud().money,100); assert.equal(f.game.target(),TAXIMAN);
  assert.match(f.hud().cargo,/3 bouteilles/);
  f.reload(); assert.equal(f.game.target(),TAXIMAN);
  assert.equal(f.game.line(LOADER),null);
  const delivery=f.game.line(TAXIMAN).choices[0].go;
  delivery(); delivery();
  assert.equal(f.hud().money,450); assert.match(f.hud().cargo,/2 bouteilles/);
  take(f.game,LOADER); assert.equal(f.hud().money,1150); assert.equal(f.game.target(),null);
});
test('le crédit évite le blocage des anciennes sauvegardes pauvres', () => {
  const f=fixture({step:'eau-achat',money:0});
  take(f.game,WATER); assert.equal(f.game.target(),WATER);
  take(f.game,WATER,2); f.reload();
  assert.match(f.hud().cargo,/200 F/);
  take(f.game,LOADER); assert.equal(f.hud().money,500); assert.equal(f.game.target(),null);
});

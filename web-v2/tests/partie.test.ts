import assert from "node:assert/strict";
import { test } from "node:test";
import { OFFERS, type EvenementJour1, type Produit } from "../lib/noyau/day-one-state.js";
import { agirJour1, commencerJour2, lire, recommencer, remplacerJour1, vue } from "../lib/partie.ts";

const memoire = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

test("un Jour 1 joué mène au Jour 2 avec le même argent, puis tout repart à zéro", () => {
  const s = memoire();
  assert.equal(lire(s).enCours, false);
  let etat = recommencer(s)!;
  const faire = (e: EvenementJour1) => { etat = agirJour1(s, etat, e)!; assert.ok(etat, e.type); };
  assert.equal(commencerJour2(s).state, null);
  faire({ type: "offer", order: "safe" });
  for (const [product, n] of Object.entries(OFFERS.safe.recipe)) for (let i = 0; i < n; i++) faire({ type: "pack-item", product: product as Produit, delta: 1 });
  faire({ type: "pack-confirm" });
  faire({ type: "help-choice", help: false });
  faire({ type: "deliver" });
  faire({ type: "settle", save: true });
  const fin = vue(lire(s).partie!);
  assert.deepEqual([fin.jour, fin.especes, fin.reserve, fin.objectifMoto], [1, 250, 300, 180000]);
  assert.ok(commencerJour2(s).state);
  const j2 = vue(lire(s).partie!);
  assert.deepEqual([j2.jour, j2.especes, j2.reserve], [2, 250, 300]);
  recommencer(s);
  assert.deepEqual([lire(s).partie!.jour, vue(lire(s).partie!).especes], [1, 200]);
});

test("une action refusée ou une sauvegarde Jour 2 abîmée ne change rien", () => {
  const s = memoire();
  const etat = recommencer(s)!;
  assert.equal(agirJour1(s, etat, { type: "deliver" }), null);
  s.setItem("akwa-v2-day-two-bike-v1", "abîmé");
  assert.equal(lire(s).partie, null);
  assert.equal(s.getItem("akwa-v2-day-two-bike-v1"), "abîmé");
});

test("une écriture refusée ne supprime pas le jour 2", () => {
  const s = memoire();
  const etat = recommencer(s)!;
  s.setItem("akwa-v2-day-two-bike-v1", "conserver");
  const interdit = { ...s, setItem: () => { throw new Error("quota"); } };
  assert.equal(recommencer(interdit), null);
  assert.equal(s.getItem("akwa-v2-day-two-bike-v1"), "conserver");
  assert.equal(agirJour1(s, etat, { type: "intro" }), null);
});

test("une suppression refusée restaure le jour 1 et conserve le jour 2", () => {
  const s = memoire();
  const etat = recommencer(s)!;
  const ancien = s.getItem("akwa-v2-day-one-story-v1");
  s.setItem("akwa-v2-day-two-bike-v1", "conserver");
  const interdit = { ...s, removeItem: () => { throw new Error("storage"); } };
  assert.equal(remplacerJour1(interdit, { ...etat, introSeen: true }), false);
  assert.equal(s.getItem("akwa-v2-day-one-story-v1"), ancien);
  assert.equal(s.getItem("akwa-v2-day-two-bike-v1"), "conserver");
});

test("un checkpoint invalide ou un état obsolète ne peut être écrasé", () => {
  const s = memoire();
  const etat = recommencer(s)!;
  assert.ok(agirJour1(s, etat, { type: "intro" }));
  assert.equal(agirJour1(s, etat, { type: "offer", order: "safe" }), null);
  s.setItem("akwa-v2-day-one-story-v1", "abîmé");
  assert.equal(lire(s).partie, null);
  assert.equal(lire(s).enCours, true);
  assert.equal(agirJour1(s, etat, { type: "intro" }), null);
  assert.equal(s.getItem("akwa-v2-day-one-story-v1"), "abîmé");
});

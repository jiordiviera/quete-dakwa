// La partie en cours dans le navigateur, au-dessus de la façade : React s'y abonne.
import * as j1 from "./noyau/day-one-state.js";
import { agirJour1, lire, recommencer, commencerJour2, agirJour2 } from "./partie";
import * as j2 from "./noyau/bike-state.mjs";
import { exporterFichier, importerFichier } from "./fichier-sauvegarde";

export type Jeu = { etat: j1.EtatJour1; enCours: boolean; illisible: boolean; echec: boolean; jour2: boolean; etat2: j2.EtatJour2 | null };

const vide: Jeu = { etat: j1.fresh(), enCours: false, illisible: false, echec: false, jour2: false, etat2: null };
let courant: Jeu | null = null;
let moteurMoto: j2.EtatJour2 | null = null;
let dernierePublicationMoto = 0;
const abonnes = new Set<() => void>();

function publier(suite: Jeu) {
  courant = suite;
  abonnes.forEach((p) => p());
}

export function lireJeu(): Jeu {
  if (!courant) {
    let r: ReturnType<typeof lire>;
    try { r = lire(localStorage); } catch { r = { partie: null, enCours: false, avis: "stockage" }; }
    // L’origine du jour 1 est conservée pour l’historique ; le moteur moto détient la pose courante.
    const etat = r.partie ? (r.partie.jour === 1 ? r.partie.etat : r.partie.etat.origin) : j1.fresh();
    moteurMoto = r.partie?.jour === 2 ? r.partie.etat : null;
    courant = { etat, enCours: r.enCours, illisible: !!r.avis, echec: false, jour2: !!moteurMoto, etat2: moteurMoto };
  }
  return courant;
}
export const lireJeuServeur = () => vide;
export function suivreJeu(prevenir: () => void) {
  abonnes.add(prevenir);
  return () => { abonnes.delete(prevenir); };
}

/** Faux si la règle refuse ou si l'écriture échoue : rien n'est alors acquis. */
export function agir(evenement: j1.EvenementJour1): boolean {
  const { etat, illisible, jour2 } = lireJeu();
  if (illisible || jour2) return false;
  const suivant = agirJour1(localStorage, etat, evenement);
  if (suivant) publier({ etat: suivant, enCours: true, illisible: false, echec: false, jour2: false, etat2: null });
  // La règle accepte mais rien n'est écrit : on le dit.
  else if (j1.transition(etat, evenement)) publier({ ...lireJeu(), echec: true });
  return !!suivant;
}

/** Ce que donnerait un événement, sans rien changer : les montants affichés viennent de là. */
export const apercu = (etat: j1.EtatJour1, evenement: j1.EvenementJour1) => j1.transition(etat, evenement) ?? etat;

export function nouvellePartie(): boolean {
  const etat = recommencer(localStorage);
  if (!etat) { publier({ ...lireJeu(), echec: true }); return false; }
  moteurMoto = null;
  publier({ etat, enCours: true, illisible: false, echec: false, jour2: false, etat2: null });
  return true;
}

// Après import réussi, l'écran recharge le jeu pour relire les checkpoints et
// réinitialiser la scène, le HUD, les caches et les commandes en cours.
export const exporter = () => { try { return exporterFichier(localStorage); } catch { return null; } };
export const importer = (texte: string) => { try { return importerFichier(localStorage, texte); } catch { return false; } };

/** Phase mobile du jour 2. La simulation tourne dans le noyau, jamais dans le HUD. */
export function entrerJour2(): boolean {
  const r = commencerJour2(localStorage);
  if (!r.state) { publier({ ...lireJeu(), echec: true }); return false; }
  moteurMoto = r.state;
  publier({ etat: r.state.origin, enCours: true, illisible: false, echec: false, jour2: true, etat2: r.state });
  return true;
}
export function lireMoto(): j2.EtatJour2 | null { lireJeu(); return moteurMoto; }
export function reprendreMoto(world: j2.Terrain): boolean {
  const s = lireMoto();
  if (!s) return true;
  if (s.access === "none") return true;
  const r = j2.resume(s,world);
  if (!r.state) return false;
  moteurMoto = r.state;
  publier({ ...lireJeu(), etat2: moteurMoto, echec: false });
  return true;
}
export function evenementMoto(event:j2.EvenementJour2, ctx:j2.Contexte = {}) {
  const s=lireMoto();
  if(!s)return null;
  const r=agirJour2(localStorage,s,event,ctx);
  if(!r.ok){
    if(r.reason!=="Action impossible")publier({...lireJeu(),echec:true});
    return null;
  }
  moteurMoto=r.state;
  publier({...lireJeu(),etat2:r.state,echec:false});
  return r;
}
export function avancerMoto(input:j2.EntreeMoto,dt:number,world:j2.Terrain):j2.EtatJour2|null{
  const s=lireMoto();if(!s||lireJeu().echec||!s.riding)return s;
  moteurMoto=j2.simulate(s,input,dt,world);
  if(moteurMoto.bike.events?.some(e=>e.damage>0)){
    evenementMoto({type:"record-incident"},{world});
  }else if(moteurMoto.bike.speed<=.15&&s.bike.speed>.15){
    evenementMoto({type:"checkpoint"},{world});
  }
  const now=performance.now();
  if(now-dernierePublicationMoto>130){dernierePublicationMoto=now;publier({...lireJeu(),etat2:moteurMoto});}
  return moteurMoto;
}
export function objectifMoto(s:j2.EtatJour2): j2.Point|null {
  if(j2.dayClosed(s))return null;
  if(j2.needsEmergencyJob(s))return s.emergencyJob==="carrying"?j2.EMERGENCY.drop:j2.EMERGENCY.pickup;
  if(s.access==="none")return j2.COURSE.park;
  if(s.bike.health===0)return s.bike;
  if(!s.riding)return s.bike;
  if(s.course==="available"||s.course==="accepted")return j2.currentCourse(s).pickup;
  if(s.course==="aboard")return j2.targetStop(s);
  if(j2.hasNextCourse(s))return null;
  if(s.access==="rented"||s.owned)return j2.COURSE.park;
  return null;
}

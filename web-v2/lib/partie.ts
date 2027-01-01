// Source de vérité unique de l'économie et des états de jeu : les noyaux testés de lib/noyau.
// L'interface lit une Vue et envoie des événements ; elle ne calcule jamais un montant.
import * as j1 from "./noyau/day-one-state.js";
import * as j2 from "./noyau/bike-state.mjs";

type Stockage = j2.Stockage & Pick<Storage, "removeItem">;
export type Partie = { jour: 1; etat: j1.EtatJour1 } | { jour: 2; etat: j2.EtatJour2 };
export type Lecture = { partie: Partie | null; enCours: boolean; avis?: string };

/** Le Jour 2 prime dès qu'il a commencé ; une sauvegarde illisible n'est jamais écrasée. */
export function lire(stockage: Stockage): Lecture {
  try {
    if (stockage.getItem(j2.SAVE_KEY) !== null) {
      const r = j2.read(stockage);
      return r.state ? { partie: { jour: 2, etat: r.state }, enCours: true } : { partie: null, enCours: true, avis: r.notice };
    }
    const r = j1.load(stockage);
    if (r.notice) return { partie: null, enCours: true, avis: r.notice };
    return { partie: { jour: 1, etat: r.state }, enCours: r.saved };
  } catch {
    return { partie: null, enCours: true, avis: "Sauvegarde locale indisponible." };
  }
}

/** Rien n'est acquis si la règle refuse ou si l'écriture échoue. */
export function agirJour1(stockage: Stockage, etat: j1.EtatJour1, evenement: j1.EvenementJour1): j1.EtatJour1 | null {
  try {
    if (stockage.getItem(j2.SAVE_KEY) !== null) return null;
    const actuel = j1.load(stockage);
    if (actuel.notice || JSON.stringify(actuel.state) !== JSON.stringify(etat)) return null;
    const suivant = j1.transition(etat, evenement);
    return suivant && j1.valid(suivant) && j1.persist(stockage, suivant) ? suivant : null;
  } catch { return null; }
}

/** Les positions de ctx viennent de la simulation, jamais d'un panneau. */
export const agirJour2 = (stockage: Stockage, etat: j2.EtatJour2, evenement: j2.EvenementJour2, ctx?: j2.Contexte) =>
  j2.commit(stockage, etat, evenement, ctx);

export const commencerJour2 = (stockage: Stockage) => j2.begin(stockage);

/** Écrit la nouvelle partie avant de retirer l'ancienne. En cas d'échec,
 * la clé du jour 2 reste prioritaire et la clé du jour 1 est restaurée. */
export function remplacerJour1(stockage: Stockage, etat: j1.EtatJour1): boolean {
  if (!j1.valid(etat)) return false;
  try {
    const avant = stockage.getItem(j1.SAVE_KEY);
    if (!j1.persist(stockage, etat)) return false;
    try {
      stockage.removeItem(j2.SAVE_KEY);
      return true;
    } catch {
      try {
        if (avant === null) stockage.removeItem(j1.SAVE_KEY);
        else stockage.setItem(j1.SAVE_KEY, avant);
      } catch { /* le jour 2 reste intact et prioritaire */ }
      return false;
    }
  } catch { return false; }
}

/** À n'appeler qu'après confirmation. */
export function recommencer(stockage: Stockage): j1.EtatJour1 | null {
  const etat = j1.fresh();
  return remplacerJour1(stockage, etat) ? etat : null;
}

export type Vue = { jour: 1 | 2; especes: number; reserve: number; caution: number; reputation: number; objectifMoto: number };

export const vue = ({ jour, etat }: Partie): Vue => ({
  jour, especes: etat.cash, reserve: etat.savings, caution: etat.deposit, reputation: etat.reputation, objectifMoto: j1.MOTO_TARGET,
});

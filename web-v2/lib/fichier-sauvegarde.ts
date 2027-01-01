// Aucune écriture avant validation complète. Les clés de la V1 restent intactes.
import * as j1 from "./noyau/day-one-state.js";
import * as j2 from "./noyau/bike-state.mjs";
import { lire } from "./partie.ts";
import { initiale, relire, CLE_PREFERENCES } from "./sauvegarde.ts";

type Stockage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const MAX_FICHIER_SAUVEGARDE = 1_000_000;

function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  if (v !== null && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map(k => `${JSON.stringify(k)}:${canon(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "undefined";
}

/** Le fichier reprend le dernier checkpoint durable, pas une pose de simulation non enregistrée. */
export function exporterFichier(stockage: Stockage): string | null {
  try {
    const lecture = lire(stockage);
    if (lecture.avis) return null;
    const prefs = relire(stockage.getItem(CLE_PREFERENCES) ?? "") ?? initiale;
    const partie = lecture.partie;
    return JSON.stringify({ ...prefs,
      jour1: partie && lecture.enCours ? (partie.jour === 1 ? partie.etat : partie.etat.origin) : undefined,
      jour2: partie?.jour === 2 ? partie.etat : undefined,
    }, null, 2);
  } catch { return null; }
}

/** L'appelant a obtenu la confirmation avant de remplacer la progression.
 * localStorage n'offre pas de transaction inter-clés : on restaure les anciennes
 * valeurs si une écriture échoue (dans la mesure où le stockage le permet).
 * Le jour 2 est écrit en dernier, car sa lecture est prioritaire.
 */
export function importerFichier(stockage: Stockage, texte: string): boolean {
  if (new TextEncoder().encode(texte).length > MAX_FICHIER_SAUVEGARDE) return false;
  const prefs = relire(texte);
  if (!prefs) return false;
  try {
    const obj = JSON.parse(texte);
    const p1: unknown = obj.jour1;
    const p2: unknown = obj.jour2;
    const aEcrire: [string, string | null][] = [[CLE_PREFERENCES, JSON.stringify(prefs)]];
    if (p2 !== undefined) {
      if (!j2.valid(p2) || (p1 !== undefined && (!j1.valid(p1) || canon(p1) !== canon(p2.origin)))) return false;
      // Une importation est une nouvelle révision du fichier local : un second
      // onglet qui détient le même ancien numéro ne doit pas l'écraser.
      let actuelle = -1;
      const brut = stockage.getItem(j2.SAVE_KEY);
      if (brut !== null) {
        try { const s: unknown = JSON.parse(brut); if (j2.valid(s)) actuelle = s.revision; }
        catch { /* après confirmation, le fichier valide peut réparer une copie illisible */ }
      }
      const revision = Math.max(p2.revision, actuelle + 1);
      if (!Number.isSafeInteger(revision) || revision >= Number.MAX_SAFE_INTEGER) return false;
      aEcrire.push([j1.SAVE_KEY, JSON.stringify(p2.origin)], [j2.SAVE_KEY, JSON.stringify({ ...p2, revision })]);
    } else if (p1 !== undefined) {
      if (!j1.valid(p1)) return false;
      aEcrire.push([j1.SAVE_KEY, JSON.stringify(p1)], [j2.SAVE_KEY, null]);
    }
    // Les fichiers de préférences seuls ne suppriment aucun jour.
    const avant = aEcrire.map(([k]) => stockage.getItem(k));
    const ecrire = (k: string, v: string | null) => v === null ? stockage.removeItem(k) : stockage.setItem(k, v);
    let i = 0;
    try {
      for (; i < aEcrire.length; i++) ecrire(...aEcrire[i]);
    } catch {
      // L'opération fautive n'a pas modifié le stockage selon l'API Storage.
      for (let j = i - 1; j >= 0; j--) {
        try { ecrire(aEcrire[j][0], avant[j]); } catch { /* stockage lui-même indisponible */ }
      }
      return false;
    }
    return true;
  } catch { return false; }
}

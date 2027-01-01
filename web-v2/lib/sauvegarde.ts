import { TOUCHES_INITIALES, touchesValides } from "./touches.ts";

// Préférences seulement : langue, réglages, coque. La partie vit dans lib/partie.ts (noyaux).
export type Langue = "fr" | "en";
export type Reglages = {
  nuit: boolean; conseils: boolean; muet: boolean; coque: number;
  musique: number; ambiance: number; voix: number;
  touches: { ok: string; pause: string; sac: string; tel: string };
};
export type Sauvegarde = { version: 1; langue: Langue | null; reglages: Reglages };

export const COQUES = ["#161817", "#315A43", "#C96E43", "#E8B92E"] as const;

export const initiale: Sauvegarde = {
  version: 1,
  langue: null,
  reglages: { nuit: false, conseils: true, muet: false, coque: 0, musique: 70, ambiance: 80, voix: 90, touches: {...TOUCHES_INITIALES} },
};

const objet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Relit un texte enregistré ou importé ; null s'il n'est pas une sauvegarde valide. */
export function relire(texte: string): Sauvegarde | null {
  let v: unknown;
  try { v = JSON.parse(texte); } catch { return null; }
  if (!objet(v) || v.version !== 1 || !objet(v.reglages) || !objet(v.reglages.touches)) return null;
  const r = v.reglages;
  const base = initiale.reglages;
  // Chaque réglage n'est repris que s'il a le bon type.
  const garder = <T extends object>(defaut: T, lu: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(defaut).map(([k, d]) => [k, typeof lu[k] === typeof d ? lu[k] : d])) as T;
  const reglages = { ...garder(base, r), touches: touchesValides(garder(base.touches, v.reglages.touches as Record<string, unknown>)) };
  for (const id of ["musique", "ambiance", "voix"] as const) {
    const n = reglages[id];
    reglages[id] = Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : base[id];
  }
  return {
    version: 1,
    langue: v.langue === "fr" || v.langue === "en" ? v.langue : null,
    reglages: { ...reglages, coque: COQUES[reglages.coque] ? reglages.coque : 0 },
  };
}

export const CLE_PREFERENCES = "quete-dakwa-v2";
let courante: Sauvegarde | null = null;
const abonnes = new Set<() => void>();

export function lire(): Sauvegarde {
  if (!courante) {
    let texte: string | null = null;
    try { texte = localStorage.getItem(CLE_PREFERENCES); } catch { /* stockage refusé */ }
    courante = (texte && relire(texte)) || initiale;
  }
  return courante;
}

export function ecrire(suite: Partial<Sauvegarde>) {
  courante = { ...lire(), ...suite };
  try { localStorage.setItem(CLE_PREFERENCES, JSON.stringify(courante)); } catch { /* les réglages ne sont pas gardés */ }
  abonnes.forEach((prevenir) => prevenir());
}

export function suivre(prevenir: () => void) {
  abonnes.add(prevenir);
  return () => { abonnes.delete(prevenir); };
}

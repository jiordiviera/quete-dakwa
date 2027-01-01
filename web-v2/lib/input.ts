import { TOUCHES_INITIALES, touchesValides } from "./touches.ts";

// Périphérique en cours et actions du jeu : clavier, manette, tactile.
export type Entree = "clavier" | "manette" | "tactile";
export type Action = "ok" | "retour" | "pause" | "sac" | "tel";

type Remappable = Exclude<Action, "retour">;
let clavier: Record<Remappable, string> = {...TOUCHES_INITIALES};
const manette: Record<Action, string> = { ok: "A", retour: "B", pause: "☰", sac: "Y", tel: "X" };

export const nomTouche = (touche: string) => (touche === " " ? "Espace" : touche.toUpperCase());

export function definirTouches(nouvelles: Record<Remappable, string>) {
  clavier = touchesValides(nouvelles);
  abonnes.forEach((prevenir) => prevenir());
}

export function actionDeTouche(touche: string): Action | undefined {
  const t = touche.toLowerCase();
  if (t === "escape") return "retour";
  return (Object.keys(clavier) as Remappable[]).find((action) => clavier[action] === t);
}

export function libelle(mode: Entree, action: Action) {
  if (mode === "manette") return manette[action];
  if (mode === "tactile") return "";
  return action === "retour" ? "Échap" : nomTouche(clavier[action]);
}

/** Numéros du mapping « standard » de l'API Gamepad. */
export const boutons: Record<number, Action> = { 1: "retour", 2: "tel", 3: "sac", 9: "pause" };

let entree: Entree | null = null;
const abonnes = new Set<() => void>();

export function lireEntree(): Entree {
  entree ??= window.matchMedia("(pointer: coarse)").matches ? "tactile" : "clavier";
  return entree;
}

export function changerEntree(nouvelle: Entree) {
  if (nouvelle === entree) return;
  entree = nouvelle;
  abonnes.forEach((prevenir) => prevenir());
}

export function suivreEntree(prevenir: () => void) {
  abonnes.add(prevenir);
  return () => { abonnes.delete(prevenir); };
}

// Le dernier écran monté reçoit l'action en premier ; il la garde en renvoyant autre chose que false.
type Ecoute = (action: Action) => boolean | void;
const ecoutes: Ecoute[] = [];

export function ecouterActions(ecoute: Ecoute) {
  ecoutes.push(ecoute);
  return () => { ecoutes.splice(ecoutes.indexOf(ecoute), 1); };
}

export function envoyer(action: Action) {
  for (let i = ecoutes.length - 1; i >= 0; i--) if (ecoutes[i](action) !== false) return true;
  return false;
}

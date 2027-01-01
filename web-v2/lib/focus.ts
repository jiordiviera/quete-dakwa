// Navigation au clavier et à la manette. Un élément [data-portee] (panneau) enferme le focus.
const cibles = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])";

export function portee(): ParentNode {
  const panneaux = document.querySelectorAll<HTMLElement>("[data-portee]");
  return panneaux[panneaux.length - 1] ?? document;
}

export function deplacer(sens: 1 | -1) {
  const liste = [...portee().querySelectorAll<HTMLElement>(cibles)].filter((el) => el.getClientRects().length > 0);
  if (!liste.length) return;
  const ici = liste.indexOf(document.activeElement as HTMLElement);
  const suivant = ici < 0 ? (sens === 1 ? 0 : liste.length - 1) : (ici + sens + liste.length) % liste.length;
  liste[suivant].focus();
}

/** Gauche/droite à la manette sur un curseur ou une liste : change sa valeur. */
export function regler(sens: 1 | -1) {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement && el.type === "range") {
    if (sens === 1) el.stepUp();
    else el.stepDown();
    el.dispatchEvent(new Event("input", { bubbles: true }));
  } else if (el instanceof HTMLSelectElement) {
    el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + sens));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  } else return false;
  return true;
}

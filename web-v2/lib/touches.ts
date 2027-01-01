// Les quatre actions remappables ne partagent jamais une touche entre elles
// ni avec la conduite, la marche, le sprint, la caméra ou la navigation native.
export type Touches = { ok: string; pause: string; sac: string; tel: string };
export const TOUCHES_INITIALES: Touches = { ok: "e", pause: "p", sac: "i", tel: "t" };
const RESERVEES = new Set(["w", "a", "s", "d", "z", "q", " ", "escape", "shift", "tab", "enter"]);
export function toucheAutorisee(touche: string): boolean {
  const t = touche.toLowerCase();
  return /^\p{L}$|^[0-9]$/u.test(t) && !RESERVEES.has(t);
}
export function touchesValides(v: Touches): Touches {
  const t = Object.fromEntries(Object.keys(TOUCHES_INITIALES).map(k => [k, typeof v?.[k as keyof Touches] === "string" ? v[k as keyof Touches].toLowerCase() : ""])) as Touches;
  const valeurs = Object.values(t);
  return valeurs.every(toucheAutorisee) && new Set(valeurs).size === valeurs.length ? t : {...TOUCHES_INITIALES};
}

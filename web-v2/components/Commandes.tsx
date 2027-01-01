"use client";

import { useEffect } from "react";
import { deplacer, regler } from "@/lib/focus";
import { actionDeTouche, boutons, changerEntree, envoyer, lireEntree, suivreEntree } from "@/lib/input";

/** Monté une fois, à la racine : écoute les trois périphériques. */
export default function Commandes() {
  useEffect(() => {
    const noter = () => { document.documentElement.dataset.entree = lireEntree(); };
    noter();
    const oublier = suivreEntree(noter);

    const clavier = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (e.key !== "Tab") changerEntree("clavier");
      const cible = e.target as HTMLElement;
      // On laisse la saisie et les réglages natifs tranquilles.
      const saisie = cible.matches("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea");
      if (saisie && e.key !== "Escape") return;
      const natif = cible.matches("input[type=range], input[type=radio], select");
      if (e.key.startsWith("Arrow")) {
        if (natif) return;
        e.preventDefault();
        deplacer(e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1);
        return;
      }
      const action = actionDeTouche(e.key);
      if (action && !e.repeat && envoyer(action)) e.preventDefault();
    };
    const toucher = (e: PointerEvent) => { if (e.pointerType === "touch") changerEntree("tactile"); };

    let avant: boolean[] = [];
    let image = 0;
    const manette = () => {
      image = requestAnimationFrame(manette);
      const pad = navigator.getGamepads?.().find(Boolean);
      if (!pad) { avant = []; return; }
      const [x = 0, y = 0] = pad.axes;
      const presses = pad.buttons.map((b) => b.pressed);
      presses[12] ||= y < -0.6;
      presses[13] ||= y > 0.6;
      presses[14] ||= x < -0.6;
      presses[15] ||= x > 0.6;
      const vient = (i: number) => presses[i] && !avant[i];
      if (presses.some((_, i) => vient(i))) changerEntree("manette");
      if (vient(12)) deplacer(-1);
      if (vient(13)) deplacer(1);
      if (vient(14) && !regler(-1)) deplacer(-1);
      if (vient(15) && !regler(1)) deplacer(1);
      // A : l'action de l'écran, sinon l'élément sélectionné.
      if (vient(0) && !envoyer("ok")) (document.activeElement as HTMLElement | null)?.click();
      for (const [i, action] of Object.entries(boutons)) if (vient(Number(i))) envoyer(action);
      avant = presses;
    };
    image = requestAnimationFrame(manette);

    addEventListener("keydown", clavier);
    addEventListener("pointerdown", toucher);
    return () => {
      oublier();
      cancelAnimationFrame(image);
      removeEventListener("keydown", clavier);
      removeEventListener("pointerdown", toucher);
    };
  }, []);
  return null;
}

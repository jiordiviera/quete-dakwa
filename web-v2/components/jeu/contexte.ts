"use client";

import { useSyncExternalStore } from "react";
import { lireJeu, lireJeuServeur, suivreJeu } from "@/lib/magasin";
import { initiale, type Langue, lire, suivre } from "@/lib/sauvegarde";
import { francs, textes } from "@/lib/textes";

export type Ecran = "menu" | "intro" | "hud" | "scene" | "bilan" | "moto";

const langueNavigateur = (): Langue => {
  const demandee = new URLSearchParams(location.search).get("lang") ?? navigator.language.slice(0, 2);
  return demandee === "fr" ? "fr" : "en";
};

export const useSauvegarde = () => useSyncExternalStore(suivre, lire, () => initiale);

export const useJeu = () => useSyncExternalStore(suivreJeu, lireJeu, lireJeuServeur);

export function useTextes() {
  const { langue: choisie } = useSauvegarde();
  const langue = useSyncExternalStore<Langue>(suivre, () => lire().langue ?? langueNavigateur(), () => "fr");
  return { t: textes[choisie ?? langue], langue: choisie ?? langue, f: (n: number) => francs(n, choisie ?? langue) };
}

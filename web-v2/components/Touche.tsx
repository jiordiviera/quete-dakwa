"use client";

import { useSyncExternalStore } from "react";
import { type Action, libelle, lireEntree, suivreEntree } from "@/lib/input";

/** La touche à montrer pour le périphérique en cours ; rien au tactile. */
export default function Touche({ action }: { action: Action }) {
  const texte = useSyncExternalStore(suivreEntree, () => libelle(lireEntree(), action), () => "");
  return texte ? <kbd className="rounded border border-current px-1.5 text-xs font-bold">{texte}</kbd> : null;
}

"use client";

import { type ReactNode, type SyntheticEvent, useEffect, useId, useRef } from "react";
import { useActions } from "@/components/useCommandes";
import { polices } from "@/app/polices";
import s from "./panneau.module.css";

/** Panneau au premier plan : il garde le focus et le rend en se fermant. */
/** `galerie` : classe de mise en page d’un écran passé à « La galerie » ; sans elle, la feuille standard. */
export default function Panneau({ titre, onFermer, pied, children, galerie }: { titre: string; onFermer: () => void; pied?: ReactNode; children: ReactNode; galerie?: string }) {
  const id = useId();
  const boite = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogue = boite.current!;
    const avant = document.activeElement as HTMLElement | null;
    // showModal rend le reste de la page inerte et sélectionne le premier élément.
    dialogue.showModal();
    dialogue.querySelector<HTMLElement>("[data-premier]")?.focus();
    return () => { dialogue.close(); avant?.focus(); };
  }, []);

  useActions((action) => {
    // Aucune action du jeu ne traverse un panneau ; « ok » valide l'élément sélectionné.
    if (action === "retour") onFermer();
    if (action === "ok") (document.activeElement as HTMLElement | null)?.click();
  });

  const props = { ref: boite, "data-portee": true, "aria-labelledby": id, onCancel: (e: SyntheticEvent) => { e.preventDefault(); onFermer(); } };

  return (
    <dialog {...props} className={`${polices} ${s.panneau} ${galerie ?? s.feuille}`}>
      <header><h2 id={id}>{titre}</h2></header>
      <div className={s.corps}>{children}</div>
      {pied ? <footer>{pied}</footer> : null}
    </dialog>
  );
}

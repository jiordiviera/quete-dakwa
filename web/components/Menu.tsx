"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { clearSave, loadSave } from "@/game/save";
import { useLang } from "./useLang";

const subscribe = () => () => {};

export default function Menu() {
  const { tr } = useLang();
  // faux au rendu serveur, vrai ensuite si une position est enregistrée
  const saved = useSyncExternalStore(subscribe, () => loadSave() !== null, () => false);
  const base = "font-titre font-semibold rounded-xl px-9 py-3.5 text-center text-lg transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  const primary = `${base} bg-taxi font-bold text-asphalte shadow-[0_6px_0_var(--color-terre)] hover:brightness-110`;
  const secondary = `${base} border border-white/40 bg-asphalte/40 hover:bg-white/10`;

  return (
    <nav className="flex w-72 flex-col gap-4 sm:w-auto sm:flex-row sm:items-center">
      {saved && <Link href="/jouer" className={primary}>{tr("Continuer", "Continue")}</Link>}
      <Link href="/jouer" className={saved ? secondary : primary} onClick={clearSave}>
        {saved ? tr("Nouvelle partie", "New game") : tr("Jouer", "Play")}
      </Link>
      <Link href="/jouer?mode=benskin" className={secondary}>{tr("Journée de benskineur", "A day as a bike taxi rider")}</Link>
    </nav>
  );
}

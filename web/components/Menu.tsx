"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { clearSave, loadSave } from "@/game/save";

const subscribe = () => () => {};

export default function Menu() {
  // faux au rendu serveur, vrai ensuite si une position est enregistrée
  const saved = useSyncExternalStore(subscribe, () => loadSave() !== null, () => false);
  const primary = "rounded-lg bg-taxi px-8 py-3 font-semibold text-asphalte hover:bg-sable";
  const secondary = "rounded-lg border border-white/30 px-8 py-3 hover:bg-white/10";

  return (
    <nav className="flex w-64 flex-col gap-3">
      {saved && <Link href="/jouer" className={primary}>Continuer</Link>}
      <Link href="/jouer" className={saved ? secondary : primary} onClick={clearSave}>
        {saved ? "Nouvelle partie" : "Jouer"}
      </Link>
    </nav>
  );
}

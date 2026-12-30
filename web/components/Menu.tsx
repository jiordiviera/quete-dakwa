"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { clearSave, loadSave } from "@/game/save";
import { useLang } from "./useLang";
import { getAnalyticsConsent, setAnalyticsConsent, watchAnalyticsConsent } from "@/game/analytics";
import { getQuality, setQuality, watchQuality, qualityHref } from "@/game/quality";

const subscribe = () => () => {};

export default function Menu() {
  const { tr } = useLang();
  // faux au rendu serveur, vrai ensuite si une position est enregistrée
  const saved = useSyncExternalStore(subscribe, () => loadSave() !== null, () => false);
  const quality = useSyncExternalStore(watchQuality, getQuality, () => "auto" as const);
  const analytics = useSyncExternalStore(watchAnalyticsConsent, getAnalyticsConsent, () => false);
  const base = "font-titre font-bold rounded-md px-9 py-3.5 text-center text-xl tracking-wide transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  const primary = `${base} bg-taxi font-bold text-asphalte shadow-[0_3px_0_var(--color-terre)] hover:brightness-110`;
  const secondary = `${base} border border-white/40 bg-asphalte/40 hover:bg-white/10`;

  return (
    <div className="flex flex-col items-center gap-4 sm:items-start">
    <nav className="flex w-72 flex-col gap-4 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
      {saved && <Link href={qualityHref("/jouer", quality)} className={primary}>{tr("Continuer", "Continue")}</Link>}
      <Link href={qualityHref("/jouer", quality)} className={saved ? secondary : primary} onClick={clearSave}>
        {saved ? tr("Nouvelle partie", "New game") : tr("Jouer", "Play")}
      </Link>
      <Link href={qualityHref("/jouer?mode=benskin", quality)} className={secondary}>{tr("Journée de benskineur", "A day as a bike taxi rider")}</Link>
      <Link href={qualityHref("/jouer?mode=tournee", quality)} className={secondary}>{tr("Tournée d’Akwa · service long", "Akwa tour · long shift")}</Link>
    </nav>
    <div role="group" aria-label={tr("Qualité graphique", "Graphics quality")} className="panneau flex flex-wrap items-center justify-center gap-2 px-3 py-2 text-sm sm:justify-start">
      <span>{tr("Graphismes", "Graphics")}</span>
      {(["auto", "light"] as const).map((value) => (
        <button key={value} type="button" aria-pressed={quality === value} onClick={() => setQuality(value)}
          className={`rounded-lg px-3 py-1.5 font-bold focus-visible:outline-2 focus-visible:outline-white ${quality === value ? "bg-taxi text-asphalte" : "bg-white/10 text-white"}`}>
          {value === "auto" ? tr("Auto", "Auto") : tr("Léger", "Light")}
        </button>
      ))}
    </div>
    <div className="max-w-sm text-xs text-white/85">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={analytics} onChange={(event) => setAnalyticsConsent(event.target.checked)} />
        {tr("Partager des statistiques anonymes de jeu (facultatif)", "Share anonymous game statistics (optional)")}
      </label>
      <p className="mt-1">{tr("Parties, durée active et erreurs, sans identifiant ni cookie. Révocable ici. Activé à la prochaine partie.", "Sessions, active time and errors, without identifiers or cookies. Turn off here. Applies from the next session.")}</p>
    </div>
    </div>
  );
}

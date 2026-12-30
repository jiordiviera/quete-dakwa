"use client";

import { Button } from "./trelund/button";
import { Switch, SwitchField } from "./trelund/switch";
import { Label, Description } from "./trelund/fieldset";
import { SegmentedControl } from "./trelund/segmented-control";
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
  const actionClass = "min-h-12 px-8 py-3 text-xl";

  return (
    <div className="flex flex-col items-center gap-4 sm:items-start">
    <nav className="flex w-72 flex-col gap-4 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
      {saved && <Button href={qualityHref("/jouer", quality)} className={actionClass}>{tr("Continuer", "Continue")}</Button>}
      {saved ? <Button href={qualityHref("/jouer", quality)} outline className={actionClass} onClick={clearSave}>{tr("Nouvelle partie", "New game")}</Button>
        : <Button href={qualityHref("/jouer", quality)} className={actionClass} onClick={clearSave}>{tr("Jouer", "Play")}</Button>}
      <Button href={qualityHref("/jouer?mode=benskin", quality)} outline className={actionClass}>{tr("Journée de benskineur", "A day as a bike taxi rider")}</Button>
      <Button href={qualityHref("/jouer?mode=tournee", quality)} outline className={actionClass}>{tr("Tournée d’Akwa · service long", "Akwa tour · long shift")}</Button>
    </nav>
    <div role="group" aria-label={tr("Qualité graphique", "Graphics quality")} className="panneau flex flex-wrap items-center justify-center gap-2 px-3 py-2 text-sm sm:justify-start">
      <span>{tr("Graphismes", "Graphics")}</span>
      <SegmentedControl aria-label={tr("Qualité graphique", "Graphics quality")} value={quality} onChange={setQuality} size="sm"
        options={[{ value: "auto", label: tr("Auto", "Auto") }, { value: "light", label: tr("Léger", "Light") }]} />
    </div>
    <div className="panneau max-w-sm px-4 py-3 text-left">
      <SwitchField>
        <Label>{tr("Partager des statistiques anonymes de jeu (facultatif)", "Share anonymous game statistics (optional)")}</Label>
        <Description>{tr("Parties, durée active et erreurs, sans identifiant ni cookie. Révocable ici. Activé à la prochaine partie.", "Sessions, active time and errors, without identifiers or cookies. Turn off here. Applies from the next session.")}</Description>
        <Switch checked={analytics} onChange={setAnalyticsConsent} />
      </SwitchField>
    </div>
    </div>
  );
}

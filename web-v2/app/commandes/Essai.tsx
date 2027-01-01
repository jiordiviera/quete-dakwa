"use client";

import { useState } from "react";
import Bouton from "@/components/Bouton";
import Panneau from "@/components/Panneau";
import Stick from "@/components/Stick";
import Touche from "@/components/Touche";
import { useActions, useEntree } from "@/components/useCommandes";

// Page témoin du socle d'interface.
export default function Essai() {
  const entree = useEntree();
  const [ouvert, setOuvert] = useState(false);
  const [derniere, setDerniere] = useState("aucune");
  const [volume, setVolume] = useState(60);
  const [conseils, setConseils] = useState(true);
  const [stick, setStick] = useState("0.0 0.0");

  useActions((action) => {
    setDerniere(action);
    if (action !== "pause") return false;
    setOuvert(true);
  });

  return (
    <main className="mx-auto flex max-w-2xl flex-col items-start gap-6 p-6">
      <h1 className="font-titre text-xxl">Commandes</h1>
      <p>Périphérique : <strong id="entree">{entree}</strong> · dernière action : <strong id="action">{derniere}</strong></p>
      <div className="flex flex-wrap gap-4">
        <Bouton id="ouvrir" onClick={() => setOuvert(true)}>Pause <Touche action="pause" /></Bouton>
        <Bouton id="autre" variante="secondaire">Autre bouton</Bouton>
        <Bouton variante="secondaire" disabled>Indisponible</Bouton>
      </div>
      <Stick label="Déplacement" onBouger={(x, y) => setStick(`${x.toFixed(1)} ${y.toFixed(1)}`)} />
      <p>Stick : <strong id="stick">{stick}</strong></p>

      {ouvert ? (
        <Panneau
          titre="Pause"
          onFermer={() => setOuvert(false)}
          pied={<Bouton id="reprendre" onClick={() => setOuvert(false)}>Reprendre <Touche action="retour" /></Bouton>}
        >
          <label className="flex min-h-tap items-center justify-between gap-4">
            Volume {volume}
            <input id="volume" type="range" min={0} max={100} step={10} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="accent-taxi" />
          </label>
          <label className="flex min-h-tap items-center justify-between gap-4">
            Afficher les conseils
            <input id="conseils" type="checkbox" checked={conseils} onChange={(e) => setConseils(e.target.checked)} className="size-6 accent-tropical-clair" />
          </label>
        </Panneau>
      ) : null}
    </main>
  );
}

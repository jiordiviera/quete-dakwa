import { useState } from "react";
import Bouton from "@/components/Bouton";
import Icon from "@/components/Icon";
import { useJeu, useTextes } from "@/components/jeu/contexte";
import Panneau from "@/components/Panneau";

export default function Sac({ onFermer, onTelephone }: { onFermer: () => void; onTelephone: () => void }) {
  const { t } = useTextes();
  const { etat } = useJeu();
  const [choisi, setChoisi] = useState(0);
  const objets = [
    ...(etat.stage >= 2 && etat.stage <= 5 ? [{ nom: etat.order === "fragile" ? t.fragile : t.ordinaire, aide: t.colisAide, icone: "panier" as const }] : []),
    ...(etat.water ? [{ nom: t.eauNom, aide: t.eauAide, icone: "piece" as const }] : []),
    ...(etat.stage === 6 ? [{ nom: t.recuNom, aide: t.recuAide, icone: "parler" as const }] : []),
    { nom: t.tel, aide: t.telAide, icone: "tel" as const },
  ];
  const objet = objets[choisi] ?? objets[0];
  return (
    <Panneau titre={t.sac} onFermer={onFermer} pied={<>
      {objet.icone === "tel" && <Bouton onClick={onTelephone}>{t.ouvrir}</Bouton>}
      <Bouton variante="secondaire" onClick={onFermer}>{t.ranger}</Bouton>
    </>}>
      <div className="flex flex-col gap-4 [@media(max-height:500px)]:flex-row">
      <div className="grid w-full max-w-64 shrink-0 grid-cols-3 gap-2 self-center [@media(max-height:500px)]:max-w-44">
        {Array.from({ length: 9 }, (_, i) => objets[i] ? (
          <button key={i} type="button" aria-label={objets[i].nom} aria-pressed={choisi === i} onClick={() => setChoisi(i)}
            className="grid aspect-square cursor-pointer place-items-center rounded-carte border-2 border-trait bg-fond-2 aria-pressed:border-taxi">
            <Icon name={objets[i].icone} className="size-8" />
          </button>
        ) : <span key={i} role="img" aria-label={t.vide} className="aspect-square rounded-carte border-2 border-dashed border-trait/40" />)}
      </div>
      <div aria-live="polite">
        <h3 className="font-titre text-l">{objet.nom}</h3>
        <p>{objet.aide}</p>
        <p className="text-s text-texte-doux">{objets.length} {t.places}</p>
      </div>
      </div>
    </Panneau>
  );
}

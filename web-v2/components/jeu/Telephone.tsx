import { currentCourse,dayNumber,hasNextCourse,hasStopover } from "@/lib/noyau/bike-state.mjs";
import { useState } from "react";
import Bouton from "@/components/Bouton";
import { useJeu, useSauvegarde, useTextes } from "@/components/jeu/contexte";
import Panneau from "@/components/Panneau";
import { COQUES, ecrire } from "@/lib/sauvegarde";

/** Seul le téléphone à touches existe dans le jeu ; les courses viendront avec le Jour 2. */
export default function Telephone({ onFermer }: { onFermer: () => void }) {
  const { t, langue, f } = useTextes();
  const { etat2 } = useJeu();
  const contrat=etat2?currentCourse(etat2):null;
  const { reglages } = useSauvegarde();
  const [choix, setChoix] = useState(false);
  const { coque } = reglages;

  return (
    <Panneau titre={choix ? t.monTel : t.modeles[0]} onFermer={onFermer} pied={<>
      <Bouton variante="secondaire" onClick={() => setChoix(!choix)}>{choix ? t.voirCourses : t.changer}</Bouton>
      <Bouton data-premier onClick={onFermer}>{t.ranger}</Bouton>
    </>}>
      {choix ? <>
        <ul className="grid gap-3 sm:grid-cols-3">
          {t.modeles.map((nom, m) => (
            <li key={nom} className={`flex flex-col gap-2 rounded-carte border-2 p-3 ${m === 0 ? "border-taxi bg-fond-2" : "border-trait"}`}>
              <h3 className="font-titre text-l">{nom}</h3>
              <p className="grow text-s">{t.descriptions[m]}</p>
              <span className={`font-bold ${m === 0 ? "text-taxi" : "text-texte-doux"}`}>{m === 0 ? t.enMain : t.pasEnVente}</span>
            </li>
          ))}
        </ul>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 font-bold">{t.taCoque}</legend>
          {COQUES.map((couleur, i) => (
            <label key={couleur} className="flex min-h-tap cursor-pointer items-center gap-2 rounded-full border-2 border-transparent px-3 has-checked:border-taxi has-focus-visible:outline-3 has-focus-visible:outline-white">
              <input type="radio" name="coque" checked={coque === i} onChange={() => ecrire({ reglages: { ...reglages, coque: i } })} className="sr-only" />
              <span className="size-6 rounded-full border-2 border-white" style={{ background: couleur }} />{t.coques[i]}
            </label>
          ))}
        </fieldset>
      </> : (
        <div className="mx-auto w-full max-w-72 shrink-0 rounded-[2rem] p-3 ring-1 ring-white/30" style={{ background: COQUES[coque] }}>
          <div className="flex min-h-40 flex-col gap-2 rounded-carte border-4 border-black bg-[#C9D3B8] p-3 text-s text-[#1E2418]">
            <b>{t.sms}{etat2?` · J${dayNumber(etat2)}`:""}</b>{contrat?.client&&<p><b>{contrat.client}</b> · {contrat.from} → {contrat.to}</p>}{etat2&&hasStopover(etat2)&&<p>{langue==="fr"?"Arrêt intermédiaire : galerie marchande":"Intermediate stop: shopping arcade"}</p>}{etat2&&hasNextCourse(etat2)&&<p>{langue==="fr"?"Une autre demande t’attend.":"Another request awaits."}</p>}
            <p>{etat2 ? (langue === "fr" ? `Course Akwa : ${f(contrat?.fee??350)} · ${({available:"près du trottoir, client disponible",accepted:"client confirmé",aboard:"passager à bord",completed:"course payée",cancelled:"course annulée"})[etat2.course]}` : `Akwa ride: ${f(contrat?.fee??350)} · ${etat2.course}`) : t.aucune}</p>
          </div>
        </div>
      )}
    </Panneau>
  );
}

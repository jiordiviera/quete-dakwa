import { useJeu, useTextes } from "@/components/jeu/contexte";
import Panneau from "@/components/Panneau";
import { MOTO_TARGET } from "@/lib/noyau/day-one-state.js";
import s from "./bilan.module.css";

export default function Bilan({ onContinuer, onMenu }: { onContinuer: () => void; onMenu: () => void }) {
  const { t, f } = useTextes();
  const { etat } = useJeu();
  if (!etat.order) return null;
  const signe = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  const lignes: [string, string, string?][] = [
    [t.commande, etat.order === "safe" ? t.ordinaire : t.fragile],
    [t.paie, `+ ${f(etat.deliveryEarned)}`, s.gain],
    [t.depannage, etat.help === "done" ? t.reputationPlus : t.decline],
    [t.gains, `+ ${f(etat.earned)}`, s.gain],
    [t.depenses, `− ${f(etat.spent)}`, etat.spent ? s.perte : ""],
    [t.reputation, signe(etat.reputation)],
  ];
  const poses = Math.floor(etat.savings / (MOTO_TARGET / 600));
  return (
    <Panneau galerie={s.bilan} titre={t.bilan} onFermer={onMenu} pied={<>
      <button type="button" data-premier className={s.suite} onClick={onContinuer}>{t.continuer}</button>
      <button type="button" className={s.menu} onClick={onMenu}>{t.menu}</button>
    </>}>
      <div className={s.comptes}>
        <dl>
          {lignes.map(([nom, valeur, teinte]) => <div key={nom}><dt>{nom}</dt><dd className={teinte}>{valeur}</dd></div>)}
        </dl>
        <p>{t.solde}<b>{f(etat.cash)}</b></p>
      </div>
      <div className={s.reserve}>
        <p>{t.reserve}</p>
        <p className={s.somme}><b>{f(etat.savings)}</b> / {f(MOTO_TARGET)}</p>
        {/* 600 pavés pour la moto ; ils se posent depuis le bas à gauche. */}
        <div className={s.chemin} aria-hidden="true">
          {Array.from({ length: 600 }, (_, i) => <i key={i} data-pose={(11 - Math.floor(i / 50)) * 50 + (i % 50) < poses} />)}
        </div>
        <p>{t.suiteJour2}</p>
      </div>
    </Panneau>
  );
}

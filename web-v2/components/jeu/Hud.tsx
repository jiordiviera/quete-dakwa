import CarteRue from "@/components/jeu/CarteRue";
import Icon from "@/components/Icon";
import { useJeu, useSauvegarde, useTextes } from "@/components/jeu/contexte";
import Stick from "@/components/Stick";
import Touche from "@/components/Touche";
import { useActions, useEntree } from "@/components/useCommandes";
import { MOTO_TARGET } from "@/lib/noyau/day-one-state.js";
import type { PositionRue } from "@/components/jeu/Decor";
import { polices } from "@/app/polices";
import s from "./hud.module.css";

export default function Hud({ onAgir, onPause, onSac, onTel, position, onBouger }: { onAgir: () => void; onPause: () => void; onSac: () => void; onTel: () => void; position: PositionRue | null; onBouger: (x:number,y:number) => void }) {
  const { t, f, langue } = useTextes();
  const { reglages } = useSauvegarde();
  const { etat } = useJeu();
  const entree = useEntree();
  const objectif = t.objectifs[etat.stage];
  const icone = (["parler", "panier", "parler", "piece", "parler", "panier", "piece", "piece"] as const)[etat.stage];
  const porte = etat.order === "fragile" && etat.stage >= 2 && etat.stage <= 5;
  const action = { nom: t.actions[etat.stage], icone, agir: onAgir };
  const proche = etat.stage === 7 || !!(position && position.stage === etat.stage && position.distance <= 2.05);

  useActions((a) => {
    if (a === "ok") action.agir();
    else if (a === "pause" || a === "retour") onPause();
    else if (a === "sac") onSac();
    else if (a === "tel") onTel();
    else return false;
  });

  const fr = langue === "fr";
  const boutonAction = (
    <button type="button" autoFocus disabled={!proche} onClick={action.agir} className={s.agir}><Icon name={action.icone} /> {action.nom} <Touche action="ok" /></button>
  );

  const outils = (
    <div className={s.outils}>
      {([["sac", t.sac, onSac], ["tel", t.tel, onTel], ["pause", t.pause, onPause]] as const).map(([id, nom, agir]) => (
        <button key={id} type="button" onClick={agir} className={s.outil}>
          <Icon name={id} /> <span>{nom}</span> <Touche action={id} />
        </button>
      ))}
    </div>
  );

  return (
    <div className={`${polices} ${s.hud}`}>
      <div className={s.haut}>
        <div className={s.gauche}>
          <div aria-label={`${t.solde} ${f(etat.cash)}`} className={s.solde}>
            <b>{f(etat.cash)}</b>
            <progress value={etat.savings} max={MOTO_TARGET} />
            <span>{t.moto} : {f(etat.savings)} / {f(MOTO_TARGET)}</span>
            {porte && <span>{t.etatColis} : {Math.round(etat.condition)} %</span>}
          </div>
          <div className={s.plan}><CarteRue position={position} fr={fr}/></div>
        </div>
        {entree === "tactile" && outils}
        <div className={s.mission}>
          <div className={s.jour}><span>{fr ? "Jour 1" : "Day 1"}</span><span aria-hidden="true" className={s.pas}>{Array.from({ length: 7 }, (_, i) => <i key={i} data-fait={i < etat.stage} />)}</span></div>
          <h2>{objectif[0]}</h2>
          {reglages.conseils && <p>{objectif[1]}</p>}
          <p className={s.distance}>{position ? (position.target ? `${Math.ceil(position.distance)} m · ${proche ? t.proche : t.approcher}` : "") : t.rueCharge}</p>
        </div>
      </div>

      <div />

      <div>
        {reglages.conseils && entree !== "tactile" && <p className={s.aide}>{entree === "clavier" ? (fr?"ZQSD / WASD : bouger · souris : regarder · E : agir":"WASD : move · mouse : look · E : interact") : (fr?"Stick gauche : bouger · droit : regarder · A : agir":"Left stick : move · right stick : look · A : interact")}</p>}
        <div className={s.bas}>
          {entree === "tactile" ? <><div className={s.stick}><Stick label={t.deplacer} onBouger={onBouger} /></div>{boutonAction}</> : <>{boutonAction}{outils}</>}
        </div>
      </div>
    </div>
  );
}

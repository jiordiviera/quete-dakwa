/* eslint-disable @next/next/no-img-element -- export statique : image servie telle quelle. */
import { useEffect,useState } from "react";
import { lireMediaDisponibles,type MediaAvailability } from "@/lib/media-availability";
import Consentement from "@/components/jeu/Consentement";
import {dayNumber} from "@/lib/noyau/bike-state.mjs";
import { useJeu, useTextes } from "@/components/jeu/contexte";
import Touche from "@/components/Touche";
import { useEntree } from "@/components/useCommandes";
import Logo from "@/components/Logo";
import { polices } from "@/app/polices";
import s from "./menu.module.css";

export default function Menu({ onContinuer, onNouvelle, onOptions }: { onContinuer: () => void; onNouvelle: () => void; onOptions: () => void }) {
  const { t, f, langue } = useTextes();
  const [media,setMedia]=useState<MediaAvailability|null>(null);
  useEffect(()=>{let mounted=true;void lireMediaDisponibles().then(v=>{if(mounted){setMedia(v);}});return()=>{mounted=false;};},[]);
  const { etat, etat2, enCours, illisible, jour2, echec } = useJeu();
  const entree = useEntree();
  const lignes = [
    ...(enCours && !illisible ? [{ nom: t.continuer, detail: f(etat2?.cash ?? etat.cash), agir: onContinuer }] : []),
    { nom: t.nouvelle, detail: t.introCourte, agir: onNouvelle },
    { nom: t.options, detail: "", agir: onOptions },
  ];
  return (
    <div className={`${polices} ${s.menu}`}>
      <div className={s.mur}>
        <h1><Logo className={s.logo} /></h1>
        <p className={s.accroche}>{t.accroche}</p>
        {illisible && <p role="alert" className={s.alerte}>{t.illisible}</p>}
        {jour2 && etat2 && <p role="status" className={s.jour}>JOUR {String(dayNumber(etat2)).padStart(2,"0")} · AKWA COURSE</p>}
        {echec && <p role="alert" className={s.alerte}>{t.echec}</p>}
        <div className={s.lignes}>
          {lignes.map((l, i) => (
            <button key={l.nom} type="button" autoFocus={i === 0} onClick={l.agir} className={s.ligne}>
              <b>{l.nom}</b>
              <span>{l.detail}</span>
            </button>
          ))}
        </div>
        <div className={s.infos}>
          <p><b>{t.beta}</b> · {t.betaNote}</p>
          <p>{t.betaPoids}</p>
          <p><a href="/credits/">{t.credits}</a></p>
          {media?.mode==="preview"&&<p role="status">{langue==="fr"?"Aperçu reproductible, non publiable : pistes non autorisées à la redistribution omises, sous-titres et ambiances conservés.":"Reproducible, not-for-release preview: audio without redistribution clearance omitted; subtitles and ambience retained."}</p>}
          {media?.mode==="local-audition"&&<p>{langue==="fr"?"Audition locale, non redistribuable.":"Local audition, not for redistribution."}</p>}
          <Consentement />
        </div>
        <p className={s.aide}>
          {entree === "tactile" ? t.toucher : <><span>{entree === "manette" ? <Touche action="ok" /> : t.entreeTouche} {t.choisir}</span><span>↑ ↓ {t.naviguer}</span></>}
        </p>
      </div>
      <div className={s.vue} aria-hidden="true"><div><img src="/accueil/depart.jpg" alt="" /></div></div>
    </div>
  );
}

"use client";
import { polices } from "@/app/polices";
import g from "./hud.module.css";
import Stick from "@/components/Stick";
import Icon from "@/components/Icon";
import CarteRue from "@/components/jeu/CarteRue";
import Touche from "@/components/Touche";
import { useActions, useEntree } from "@/components/useCommandes";
import { useJeu, useTextes } from "@/components/jeu/contexte";
import type { PositionRue } from "@/components/jeu/Decor";
import { TERMS,dayNumber,currentCourse,hasNextCourse,hasStopover,dayClosed,needsEmergencyJob } from "@/lib/noyau/bike-state.mjs";

export default function HudMoto({ position, onAgir, onPause, onSac, onTel, onBouger, throttle, brake }: {
 position:PositionRue|null; onAgir:()=>void;onPause:()=>void;onSac:()=>void;onTel:()=>void;onBouger:(x:number,y:number)=>void;throttle:(p:boolean)=>void;brake:(p:boolean)=>void;
}){
 const {etat2:s,echec}=useJeu();const {langue,f,t}=useTextes();const entree=useEntree();const fr=langue==="fr";
 useActions(a=>{if(a==="ok"){if(s&&position?.motoReady&&(!s.riding||s.bike.speed<=.15))onAgir();}else if(a==="pause"||a==="retour")onPause();else if(a==="sac")onSac();else if(a==="tel")onTel();else return false;});
 if(!s)return null;
 const contract=currentCourse(s);
 const titre=dayClosed(s)?(fr?"Journée terminée":"Day complete"):needsEmergencyJob(s)?(s.emergencyJob==="carrying"?(fr?"Remets le bon au loueur":"Deliver the order slip"):(fr?"Prends un petit travail chez Alain":"Get a small job from Alain")):s.access!=="none"&&s.bike.health===0?(fr?"Moto en panne · assistance":"Bike breakdown · assistance"):s.access==="none"?(s.rentUsed?(fr?"Journée terminée":"Day complete"):(fr?"Trouve le loueur de motos":"Find the motorcycle rental")):
 !s.riding?(fr?"Rejoins ta moto":"Get to your motorbike"):
 s.course==="available"||s.course==="accepted"?(fr?"Le client attend près du trottoir":"Your passenger is waiting"):
 s.course==="aboard"?(hasStopover(s)?(fr?"Arrêt demandé à la galerie":"Requested stop at the arcade"):(fr?"Dépose ton passager":"Drop off your passenger")):
 hasNextCourse(s)?(fr?"Une autre course est disponible":"Another ride is available"):
 s.access==="rented"?(fr?"Ramène la moto au loueur":"Return the rental"):(fr?"Course terminée":"Ride complete");
 const stop=s.bike.speed<=.15,ready=!!position?.motoReady;

 const near=position?.distance??0;
 const outils=<div className={g.outils}>{([["sac",t.sac,onSac],["tel",t.tel,onTel],["pause",t.pause,onPause]] as const).map(([id,nom,agir])=><button key={id} type="button" onClick={agir} className={g.outil}><Icon name={id}/> <span>{nom}</span> <Touche action={id}/></button>)}</div>;
 function held(label:string,handler:(p:boolean)=>void,style:string){
  return <button type="button" className={`${g.pedale} ${style}`} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);handler(true);}} onLostPointerCapture={()=>handler(false)} onPointerUp={()=>handler(false)} onPointerCancel={()=>handler(false)}>{label}</button>;
 }
 const bouton=<button type="button" className={g.agir} disabled={!ready||(s.riding&&!stop)} onClick={onAgir}>{dayClosed(s)?(fr?"Voir le bilan":"View summary"):s.riding&&!stop?(fr?"Freine d’abord":"Brake first"):(needsEmergencyJob(s)?(fr?"Petit travail":"Small job"):s.bike.health===0&&s.access!=="none"?(fr?"Assistance":"Assistance"):(fr?"Action moto":"Motorbike action"))}<Touche action="ok"/></button>;
 return <div className={`${polices} ${g.hud} ${g.moto}`}>
   <div className={g.haut}>
    <div className={g.gauche}><div className={g.solde}><b>{f(s.cash)}</b><span>{t.reserve} : {f(s.savings)}</span><span>{fr?"Caution":"Deposit"} : {f(s.deposit)}</span></div></div>
    {entree==="tactile"&&outils}
    <div className={g.mission}>
     <div className={g.jour}><span>{fr?"Jour":"Day"} {dayNumber(s)} · Akwa course</span></div>
     <h2>{titre}</h2>
     {contract.client&&!dayClosed(s)&&!needsEmergencyJob(s)&&<p className={g.client}>{contract.client} · {f(contract.fee)}</p>}
     <p className={g.distance}>{ready?(position?.target?`${Math.ceil(near)} m`:""):(fr?"Chargement de la moto…":"Loading the motorbike…")}</p>
     {ready&&<CarteRue position={position} fr={fr}/>}
    </div>
   </div>
   <div className={g.milieu}>
    {s.access!=="none"&&<div className={g.compteur}><b>{Math.round(s.bike.speed*3.6)} <small>km/h</small></b><span>{fr?"État moto":"Bike condition"} : {Math.round(s.bike.health)} %</span><progress max={100} value={s.bike.health}/>{s.course==="aboard"&&<span>{fr?"Passager à bord":"Passenger aboard"}</span>}</div>}
   </div>
   <div>
    {echec&&<p role="alert" className={g.aide}>{t.echec}</p>}
    {entree!=="tactile"&&<p className={g.aide}>{entree==="manette"?(s.riding?(fr?"Stick gauche : direction · RT/R2 : gaz · LT/L2 : frein":"Left stick : steering · RT/R2 : gas · LT/L2 : brake"):(fr?"Stick gauche : bouger · droit : regarder":"Left stick : move · right stick : look")):(s.riding?(fr?"Z/W : gaz · Q/A/D : direction · S/Espace : frein":"W : gas · A/D : steering · S/Space : brake"):"ZQSD / WASD")}</p>}
    <div className={g.bas}>
     {entree==="tactile"?<><div className={g.stick}><Stick label={s.riding?(fr?"Direction":"Steering"):t.deplacer} onBouger={onBouger}/></div>
      <div className={g.commandes}>{s.riding&&<div className={g.pedales}>{held(fr?"Frein":"Brake",brake,g.frein)}{held(fr?"Gaz":"Gas",throttle,g.gaz)}</div>}{bouton}</div></>:<>{bouton}{outils}</>}
    </div>
   </div>
   {s.access==="none"&&!s.rentUsed&&<div className="sr-only">{f(TERMS.rent)} + {f(TERMS.deposit)}</div>}
 </div>;
}

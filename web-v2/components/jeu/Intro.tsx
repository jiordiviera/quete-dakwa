"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { polices } from "@/app/polices";
import i from "./intro.module.css";
import { useSauvegarde,useTextes } from "@/components/jeu/contexte";
import { useActions } from "@/components/useCommandes";
import type { Rue } from "@/components/jeu/Decor";
import { lireMediaDisponibles,type MediaAvailability } from "@/lib/media-availability";

const DUREE=29.5;
const SOUS_TITRES=[
 {de:2.64,a:6.42,fr:"À Douala, quand le soleil se lève, chacun cherche sa part.",en:"In Douala, when the sun rises, everyone sets out to make a living."},
 {de:6.64,a:10.08,fr:"Ici, à Akwa, tu n’as que deux cents francs en poche.",en:"Here in Akwa, you have only two hundred francs in your pocket."},
 {de:10.08,a:12.04,fr:"Alain, l’épicier, t’attend.",en:"Alain, the grocer, is waiting for you."},
 {de:12.08,a:15.85,fr:"Une livraison, un premier salaire, puis une moto à toi…",en:"A delivery, your first pay, then a motorbike of your own…"},
 {de:15.92,a:18.92,fr:"Petit à petit, à toi de trouver ta place dans la ville.",en:"Little by little, it's up to you to find your place in the city."},
 {de:18.96,a:20.96,fr:"Allez. Ta journée commence maintenant.",en:"Come on. Your day starts now."}
];

/** Camera et foule réelles dans le moteur WebGL ; narration synchronisée sur son horloge audio. */
export default function Intro({onFin,scene,ready}:{onFin:()=>void;scene:RefObject<Rue|null>;ready:boolean}){
 const {t,langue}=useTextes();const {reglages}=useSauvegarde();const fr=langue==="fr";
 const voix=useRef<HTMLAudioElement>(null),musique=useRef<HTMLAudioElement>(null),rue=useRef<HTMLAudioElement>(null);
 const [joue,setJoue]=useState(false),[bloque,setBloque]=useState(false),[temps,setTemps]=useState(0),[media,setMedia]=useState<MediaAvailability|null>(null);
 useEffect(()=>{let mounted=true;void lireMediaDisponibles().then(v=>{if(mounted)setMedia(v);});return()=>{mounted=false;};},[]);
 const fini=useRef(false),essai=useRef(false),enDemarrage=useRef(false);
 const terminer=useCallback(()=>{if(fini.current)return;fini.current=true;[voix.current,musique.current,rue.current].forEach(a=>a?.pause());scene.current?.intro(null);onFin();},[onFin,scene]);
 const demarrer=useCallback(async()=>{if(!ready||!media||fini.current||enDemarrage.current)return;const pistes=[...(media.narration?[voix.current]:[]),...(media.music?[musique.current]:[]),rue.current];if(pistes.some(a=>!a))return;enDemarrage.current=true;
  try{await Promise.all(pistes.map(a=>a!.play()));setBloque(false);setJoue(true);}
  catch{pistes.forEach(a=>{a?.pause();if(a)a.currentTime=0;});setBloque(true);}finally{enDemarrage.current=false;}
 },[ready,media]);
 useEffect(()=>{if(ready&&media&&!essai.current){essai.current=true;void demarrer();}},[ready,media,demarrer]);
 useEffect(()=>{const v=voix.current,m=musique.current,r=rue.current;
  if(v){v.volume=Math.min(1,reglages.voix/100);v.muted=reglages.muet;}
  if(m){m.volume=.46*reglages.musique/100;m.muted=reglages.muet;}
  if(r){r.volume=.28*reglages.ambiance/100;r.muted=reglages.muet;}
 },[reglages]);
 useEffect(()=>{if(!joue||!media)return;let raf=0;let last=-1;const monde=scene.current,start=performance.now();monde?.intro(0);
  const tick=()=>{const v=voix.current;if(fini.current)return;const t=Math.min(media.narration&&v?v.currentTime:(performance.now()-start)/1000,DUREE);monde?.intro(t);if(Math.floor(t*10)!==last){last=Math.floor(t*10);setTemps(t);}if(t>=DUREE-.05||(media.narration&&v?.ended)){terminer();return;}raf=requestAnimationFrame(tick);};raf=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(raf);monde?.intro(null);};
 },[joue,media,scene,terminer]);
 useActions(a=>{if(a==="retour"){terminer();return true;}if(a==="ok"&&!joue&&ready){void demarrer();return true;}return false;});
 const texte=SOUS_TITRES.find(c=>temps>=c.de&&temps<c.a);const debut=temps<2.1,fin=temps>25.4;
 const base="/street-preview/assets/";
 const note=media&&media.mode!=="release"&&(!media.narration||!media.music);
 return <div className={`${polices} ${i.intro} absolute inset-0 z-10 flex flex-col justify-between overflow-hidden text-center`}>
  <audio ref={voix} src={media?.narration?base+"intro-local/narration.ogg":undefined} preload={media?.narration?"auto":"none"} onEnded={media?.narration?terminer:undefined}/>
  <audio ref={musique} src={media?.music?base+"audio/makossa-original.ogg":undefined} preload={media?.music?"auto":"none"} loop/>
  <audio ref={rue} src={base+"audio/traffic.ogg"} preload="auto" loop/>
  {!joue&&<div className="absolute inset-0 bg-asphalte/90"/>}
  {joue&&<div className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/30 via-transparent via-[58%] to-black/65"/>}
  <div className="relative flex items-center justify-between p-4 md:p-8"><span className="text-xs tracking-[.2em] uppercase text-white/85">Akwa · Douala{note&&<small className="block normal-case tracking-normal">{fr?"Aperçu : pistes sans droit de redistribution omises":"Preview: tracks without redistribution clearance omitted"}</small>}</span><button type="button" className={i.passer} onClick={terminer}>{t.passer}</button></div>
  {!joue?<div className="relative mx-auto flex max-w-md flex-col items-center gap-5 px-6 pb-12"><h1 className={i.titre}>{fr?"La ville se réveille":"The city wakes up"}</h1><p>{!ready?(fr?"Chargement du quartier…":"Loading the neighbourhood…"):bloque?(fr?"Prêt à entrer dans Akwa ?":"Ready to enter Akwa?"):(fr?"Le prologue commence…":"The prologue is starting…")}</p>{ready&&bloque&&<button type="button" className={i.lancer} onClick={()=>void demarrer()}>{fr?"Lancer le prologue":"Play prologue"}</button>}</div>:
  <>{(debut||fin)&&<div className="relative mx-auto px-5"><h1 className={`${i.grand} drop-shadow-lg`}>{debut?"Quête d’Akwa":fr?"Jour 01":"Day 01"}</h1><p className="text-sm tracking-wide">{debut?(fr?"Douala, Cameroun":"Douala, Cameroon"):(fr?"Objectif : trouver du travail":"Goal: find work")}</p></div>}
  <div className="relative mx-auto flex min-h-24 w-full max-w-3xl flex-col items-center justify-end gap-3 p-4 md:p-8">
   <p role="status" aria-live="polite" className="text-base font-semibold leading-snug drop-shadow-lg md:text-xl">{texte&&(fr?texte.fr:texte.en)}</p>
   <progress className="h-2 w-full" max={DUREE} value={temps} aria-label={fr?"Progression du prologue":"Prologue progress"}/>
  </div></>}
 </div>;
}

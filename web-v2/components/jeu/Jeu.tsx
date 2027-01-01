"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createUsage,getAnalyticsConsent,watchAnalyticsConsent,FLUSH_MS } from "@/lib/analytics";
import Bilan from "@/components/jeu/Bilan";
import BilanMoto from "@/components/jeu/BilanMoto";
import { type Ecran, useJeu, useSauvegarde, useTextes } from "@/components/jeu/contexte";
import Decor, { type PositionRue, type Rue } from "@/components/jeu/Decor";
import Hud from "@/components/jeu/Hud";
import HudMoto from "@/components/jeu/HudMoto";
import ActionsMoto from "@/components/jeu/ActionsMoto";
import type { Replique } from "@/lib/noyau/road-reactions.mjs";
import { dayClosed, type EvenementJour2 } from "@/lib/noyau/bike-state.mjs";
import Confirmation from "@/components/jeu/Confirmation";
import Intro from "@/components/jeu/Intro";
import Menu from "@/components/jeu/Menu";
import Journee from "@/components/jeu/Journee";
import Pause from "@/components/jeu/Pause";
import Sac from "@/components/jeu/Sac";
import Telephone from "@/components/jeu/Telephone";
import { definirTouches } from "@/lib/input";
import { agir, nouvellePartie, entrerJour2, evenementMoto, lireMoto } from "@/lib/magasin";

export default function Jeu() {
  const { t, langue } = useTextes();
  const { reglages } = useSauvegarde();
  const { etat, enCours, jour2, etat2 } = useJeu();
  const rue = useRef<Rue | null>(null);
  const usage=useRef<ReturnType<typeof createUsage>|null>(null);
  const dernier=useRef<{x:number;z:number;yaw:number;generation:number}|null>(null);
  const consentement=useSyncExternalStore(watchAnalyticsConsent,getAnalyticsConsent,()=>false);
  const [position, setPosition] = useState<PositionRue | null>(null);
  const [erreurRue, setErreurRue] = useState("");
  const [reaction, setReaction] = useState<Replique|null>(null);
  useEffect(()=>{if(!reaction)return;const id=setTimeout(()=>setReaction(null),4500);return()=>clearTimeout(id);},[reaction]);
  const [generation, setGeneration] = useState(0);
  const [charger, setCharger] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [ecran, setEcran] = useState<Ecran>("menu");
  const [pause, setPause] = useState(false);
  const [poche, setPoche] = useState<"sac" | "tel" | null>(null);
  const finIntro = useCallback(() => { agir({ type: "intro" }); rue.current?.gesture(); setEcran("hud"); }, []);

  useEffect(() => { document.documentElement.lang = langue; }, [langue]);
  useEffect(() => { definirTouches(reglages.touches); }, [reglages.touches]);

  const commencer = () => { setConfirmer(false); if (nouvellePartie()) { initialMode.current=false; setGeneration(n => n + 1); setCharger(true); rue.current?.gesture(); setEcran("intro"); } };
  const jour2Fini=()=>{const s=lireMoto();return !!s&&dayClosed(s);};
  const reprendre = () => { initialMode.current=jour2; setCharger(true); rue.current?.gesture(); setEcran(jour2Fini()?"bilan":"hud"); };
  const interagir = () => {
    if(rue.current?.canInteract()) usage.current?.input();
    if (etat.stage === 7) { setEcran("bilan"); return; }
    if (rue.current?.canInteract()) { rue.current.focus(); setEcran("scene"); }
  };
  const actionMoto = (e:EvenementJour2) => {
    const scene=rue.current;
    if(!scene)return false;
    const r=evenementMoto(e,{walker:scene.position(),world:scene.terrain()});
    if(r?.walker)scene.setWalker(r.walker);
    if(r)usage.current?.input();
    return !!r;
  };
  const nouveauJour = () => { if(entrerJour2()){setGeneration(n=>n+1);setEcran("hud");} };
  const jourSuivant=()=>{if(evenementMoto({type:"next-day"})){setReaction(null);setGeneration(n=>n+1);setEcran("hud");}};
  const actif = ecran === "hud" && !pause && !poche && !confirmer && !erreurRue;

  const sessionActive=charger&&ecran!=="menu";
  const initialMode=useRef(jour2);
  useEffect(()=>{if(!sessionActive)initialMode.current=jour2;},[sessionActive,jour2]);
  useEffect(()=>{
    if(!sessionActive||!consentement)return;
    const u=createUsage({mode:initialMode.current?"benskin":"walk",quality:"auto",device:matchMedia("(pointer: coarse)").matches?"touch":"keyboard"});
    usage.current=u;dernier.current=null;
    const timer=setInterval(u.flush,FLUSH_MS);
    const cacher=()=>u.visibility(false);
    document.addEventListener("visibilitychange",cacher);window.addEventListener("pagehide",cacher);window.addEventListener("blur",cacher);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",cacher);window.removeEventListener("pagehide",cacher);window.removeEventListener("blur",cacher);u.close();if(usage.current===u)usage.current=null;dernier.current=null;};
  },[sessionActive,consentement]);
  useEffect(()=>{
    const u=usage.current;if(!u)return;
    if(erreurRue){u.error(/time|long/i.test(erreurRue)?"timeout":/webgl/i.test(erreurRue)?"webgl":/context/i.test(erreurRue)?"context-lost":"load");return;}
    if(position)u.ready();
    u.visibility(actif&&document.visibilityState==="visible"&&document.hasFocus());
    const p=dernier.current;
    if(actif&&position&&p&&p.generation===generation&&(Math.hypot(position.x-p.x,position.z-p.z)>.006||Math.abs(position.yaw-p.yaw)>.009))u.input();
    dernier.current=position?{x:position.x,z:position.z,yaw:position.yaw,generation}:null;
  },[position,actif,erreurRue,generation,sessionActive,consentement]);

  return (
    <main data-heure={reglages.nuit ? "nuit" : "jour"} className="relative h-dvh overflow-hidden bg-fond text-texte">
      <Decor scene={rue} charger={charger} actif={actif} muet={reglages.muet} volume={reglages.ambiance} voix={reglages.voix} musique={reglages.musique} nuit={reglages.nuit} generation={generation} onPosition={setPosition} onErreur={setErreurRue} onReaction={setReaction} />
      {reaction && ecran === "hud" && !pause && <div role="status" className="pointer-events-none absolute z-10 left-1/2 top-[24%] -translate-x-1/2 w-max max-w-[85vw] rounded-carte border-l-4 border-taxi bg-asphalte/90 px-4 py-2 text-center text-white"><b className="text-taxi">{reaction.speaker}</b><p>{reaction.francam}</p>{langue==="en"&&<p className="text-xs">{reaction.en}</p>}</div>}
      {erreurRue && <p role="alert" className="absolute left-1/2 top-2 z-20 -translate-x-1/2 rounded-carte bg-asphalte p-3 text-white">{t.rueErreur}</p>}
      {ecran === "menu" && <Menu onContinuer={reprendre} onNouvelle={() => (enCours ? setConfirmer(true) : commencer())} onOptions={() => setPause(true)} />}
      {ecran === "intro" && <Intro onFin={finIntro} scene={rue} ready={!!position&&!erreurRue} />}
      {ecran === "hud" && !jour2 && <Hud position={position} onBouger={(x,y) => rue.current?.stick(x,y)} onAgir={interagir} onPause={() => setPause(true)} onSac={() => setPoche("sac")} onTel={() => setPoche("tel")} />}
      {ecran === "hud" && jour2 && etat2 && <HudMoto position={position} onBouger={(x,y)=>rue.current?.stick(x,y)} throttle={pressed=>rue.current?.throttle(pressed)} brake={pressed=>rue.current?.brake(pressed)} onAgir={()=>setEcran(jour2Fini()?"bilan":"moto")} onPause={()=>setPause(true)} onSac={()=>setPoche("sac")} onTel={()=>setPoche("tel")}/>}
      {ecran === "moto" && <ActionsMoto position={position} evenement={actionMoto} onFermer={()=>setEcran(jour2Fini()?"bilan":"hud")}/>}
      {ecran === "scene" && <Journee onRetour={() => setEcran("hud")} onBilan={() => setEcran("bilan")} />}
      {ecran === "bilan" && (jour2?<BilanMoto onSuivant={jourSuivant} onRetour={()=>setEcran("hud")} onMenu={()=>setEcran("menu")}/>:<Bilan onContinuer={nouveauJour} onMenu={() => setEcran("menu")} />)}
      {confirmer && <Confirmation onOui={commencer} onNon={() => setConfirmer(false)} />}
      {poche === "sac" && <Sac onFermer={() => setPoche(null)} onTelephone={() => setPoche("tel")} />}
      {poche === "tel" && <Telephone onFermer={() => setPoche(null)} />}
      {pause && (
        <Pause titre={ecran === "menu" ? t.options : t.pause} onReprendre={() => { rue.current?.gesture(); setPause(false); }}
          onQuitter={ecran === "menu" ? undefined : () => { setPause(false); setEcran("menu"); }} />
      )}
    </main>
  );
}

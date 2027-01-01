"use client";

import { useEffect, useRef, type RefObject } from "react";
import { agir, lireJeu, lireMoto, avancerMoto, reprendreMoto, objectifMoto } from "@/lib/magasin";
import { controls } from "@/lib/noyau/bike-input.mjs";
import { currentCourse, POTHOLES, type EtatJour2, type Terrain, type Point } from "@/lib/noyau/bike-state.mjs";
import { roadReaction, roadReactionState, type Incident, type Replique } from "@/lib/noyau/road-reactions.mjs";
import { voiceState,selectVoiceTake } from "@/lib/noyau/voice-bank.mjs";
import { LOCAL_VOICE_BANK } from "@/lib/noyau/voice-bank-local";
import { actionDeTouche, changerEntree, envoyer } from "@/lib/input";
import { useTextes } from "@/components/jeu/contexte";
import type { EtatJour1 } from "@/lib/noyau/day-one-state.js";

export type PositionRue = { x: number; z: number; yaw: number; distance: number; target: { x: number; z: number } | null; stage: number; moved: number; hits: Record<string, number>; blocked: string | null; running: boolean; motoReady: boolean };
export type Rue = {
  configure: (callbacks: {
    read: () => EtatJour1; damage: (amount: number) => boolean; key: (key: string) => boolean; error: (message: string) => void;
    roadHoles: () => typeof POTHOLES; readBike: () => EtatJour2|null; targetBike: (s:EtatJour2)=>Point|null; courseBike:typeof currentCourse; resumeBike:(world:Terrain)=>boolean;
    drive:(keys:string[],touch:{steer:number;throttle:number;brake:number},pad:Gamepad|null,dt:number,world:Terrain)=>EtatJour2|null;
    roadIncident:(incident:Incident,simTime:number)=>string|null;
  }) => void;
  terrain:()=>Terrain; setWalker:(p:Point)=>boolean;
  throttle:(pressed:boolean)=>void; brake:(pressed:boolean)=>void;
  active: (running: boolean, muted: boolean, volume: number, night: boolean, voix?:number,musique?:number) => void;
  intro:(time:number|null)=>void; reset: () => void; key: (key: string, down: boolean) => void; gesture: () => void;
  stick: (x: number, y: number) => void; canInteract: () => boolean;
  focus: () => void; position: () => PositionRue;
};
type RueWindow = Window & { akwaScene?: Rue; akwaSceneError?: string };

/** Le cadre isole le moteur WebGL existant, pas l'économie ni l'interface.
 * Aucun stockage dans la rue : elle observe le magasin React et lui transmet les dégâts. */
export default function Decor({ scene, charger, actif, muet, volume, nuit, voix, musique, generation, onPosition, onErreur, onReaction }: {
  scene: RefObject<Rue | null>; charger: boolean; actif: boolean; muet: boolean; volume: number; nuit: boolean; voix:number; musique:number; generation: number;
  onPosition: (p: PositionRue) => void; onErreur: (s: string) => void; onReaction:(r:Replique)=>void;
}) {
  const cadre = useRef<HTMLIFrameElement>(null);
  const mode = useRef({ actif, muet, volume, nuit, voix, musique, generation });
  const { t } = useTextes();

  useEffect(() => {
    const avant = mode.current;
    mode.current = { actif, muet, volume, nuit, voix, musique, generation };
    if (generation !== avant.generation) scene.current?.reset();
    scene.current?.active(actif, muet, volume, nuit, voix, musique);
  }, [actif, muet, volume, nuit, voix, musique, generation, scene]);

  useEffect(() => {
    if (!charger) return;
    const depart = performance.now();
    let erreurSignalee = false;
    let reactions=roadReactionState();
    let prises=voiceState();
    const touche = (key: string) => {
      changerEntree("clavier");
      const action = actionDeTouche(key);
      return !!(action && envoyer(action));
    };
    const poll = window.setInterval(() => {
      const monde = cadre.current?.contentWindow as RueWindow | null;
      if (!monde) return;
      if (!scene.current && monde.akwaScene) {
        const rue = monde.akwaScene;
        rue.configure({ read: () => lireJeu().etat, damage: amount => agir({ type: "damage", amount }), key: touche, error: onErreur,
          roadHoles:()=>POTHOLES, readBike: lireMoto, targetBike: objectifMoto, courseBike:currentCourse, resumeBike: reprendreMoto,
          drive: (keys,touch,gamepad,dt,world) => avancerMoto(controls({keys:new Set(keys),touch,gamepad}),dt,world),
          roadIncident:(incident,time)=>{
            const r=roadReaction(reactions,incident,time);if(!r)return null;
            reactions=r.state;onReaction(r.line);
            // The approved sample set is intentionally limited to the two tested identities.
            const bank=LOCAL_VOICE_BANK.filter(x=>x.role===incident.actorKind);
            if(incident.actorKind==="benskineur"&&incident.actorId!=="benskineur-01")return null;
            const take=selectVoiceTake(prises,bank,incident.actorId,r.line.id);
            if(!take)return null;prises=take.state;return take.take.asset;
          },
        });
        scene.current = rue;
        const m = mode.current;
        rue.active(m.actif, m.muet, m.volume, m.nuit, m.voix,m.musique);
      }
      if (scene.current) onPosition(scene.current.position());
      else if (!erreurSignalee && (monde.akwaSceneError || performance.now() - depart > 180000)) {
        erreurSignalee = true; onErreur(monde.akwaSceneError || "Chargement de la rue trop long.");
      }
    }, 120);
    const keyDown = (e: KeyboardEvent) => {
      if (!mode.current.actif || e.ctrlKey || e.altKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (["w","a","s","d","z","q","arrowup","arrowdown","arrowleft","arrowright","shift"," "].includes(key)) {
        scene.current?.key(key, true);
        if (key.startsWith("arrow")) { e.preventDefault(); e.stopImmediatePropagation(); }
      }
    };
    const keyUp = (e: KeyboardEvent) => scene.current?.key(e.key.toLowerCase(), false);
    const blur = () => { for (const k of ["w","a","s","d","z","q","arrowup","arrowdown","arrowleft","arrowright","shift"," "]) scene.current?.key(k, false); };
    window.addEventListener("keydown", keyDown, true);
    window.addEventListener("keyup", keyUp, true);
    window.addEventListener("blur", blur);
    return () => {
      window.clearInterval(poll); scene.current?.active(false, true, 0, false); scene.current = null;
      window.removeEventListener("keydown", keyDown, true);
      window.removeEventListener("keyup", keyUp, true);
      window.removeEventListener("blur", blur);
    };
  }, [charger, scene, onPosition, onErreur, onReaction]);

  if (!charger) return <div aria-hidden className="absolute inset-0 bg-linear-to-br from-tropical to-asphalte" />;
  return <iframe ref={cadre} title={t.plan} src="/street-preview/index.html" allow="autoplay" tabIndex={-1}
    className={`absolute inset-0 h-full w-full border-0 ${actif ? "" : "pointer-events-none"}`} />;
}

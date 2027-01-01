"use client";
import { useState } from "react";
import Panneau from "@/components/Panneau";
import Bouton from "@/components/Bouton";
import { useJeu,useTextes } from "@/components/jeu/contexte";
import { COURSE,TERMS,EMERGENCY,needsEmergencyJob,currentCourse,hasNextCourse,hasStopover,targetStop,type EvenementJour2 } from "@/lib/noyau/bike-state.mjs";
import type { PositionRue } from "@/components/jeu/Decor";

export default function ActionsMoto({position,evenement,onFermer}:{position:PositionRue|null;evenement:(e:EvenementJour2)=>boolean;onFermer:()=>void}){
 const {etat2:s}=useJeu();const {langue,f,t}=useTextes();const fr=langue==="fr";const [message,setMessage]=useState("");
 if(!s||!position)return null;
 const contract=currentCourse(s);
 const near=(p:{x:number;z:number},r:number)=>Math.hypot(position.x-p.x,position.z-p.z)<=r;
 const stop=s.bike.speed<=.15,park=near(COURSE.park,1.5),bike=near(s.bike,1.4);
 const choix:{label:string;event:EvenementJour2;disabled?:boolean;stay?:boolean}[]=[];
 const add=(label:string,event:EvenementJour2,disabled=false,stay=false)=>choix.push({label,event,disabled,stay});
 if(needsEmergencyJob(s)){
  if(s.emergencyJob==="carrying")add(fr?`Remettre le bon au loueur · +${f(EMERGENCY.fee)}`:`Deliver the order slip · +${f(EMERGENCY.fee)}`,{type:"finish-emergency-job"},!near(EMERGENCY.drop,EMERGENCY.radius));
  else add(fr?"Récupérer le bon de commande chez Alain":"Collect the order slip from Alain",{type:"start-emergency-job"},!near(EMERGENCY.pickup,EMERGENCY.radius));
 }else if(s.access==="none"&&!s.rentUsed){
  const manque=Math.max(0,TERMS.rent+TERMS.deposit-s.cash);
  if(manque&&s.savings>=manque)add(fr?`Prendre ${f(manque)} sur la réserve`:`Use ${f(manque)} from savings`,{type:"reserve-to-cash",amount:manque},false,true);
  add(fr?`Louer · ${f(TERMS.rent)} + ${f(TERMS.deposit)} caution`:`Rent · ${f(TERMS.rent)} + ${f(TERMS.deposit)} deposit`,{type:"rent"},!park||s.cash<TERMS.rent+TERMS.deposit);
  add(fr?`Acheter · ${f(TERMS.purchase)}`:`Buy · ${f(TERMS.purchase)}`,{type:"purchase"},!park||s.savings<TERMS.purchase);
 }else if(s.access!=="none"&&!s.riding){
  add(fr?"Monter sur la moto":"Mount the bike",{type:"mount"},!bike||s.bike.health<=0);
  add(fr?"Reculer la moto à la main":"Push the bike back",{type:"push-back"},!bike,false);
  if(s.owned&&s.career)add(fr?"Terminer la journée":"End shift",{type:"close-shift"},!park||!bike||["accepted","aboard"].includes(s.course));
  if(s.access==="rented")add(fr?"Rendre la moto et récupérer la caution":"Return rental and recover deposit",{type:"return-rental"},!park||!bike||["accepted","aboard"].includes(s.course));
 }else if(s.riding){
  if(stop&&s.bike.health>0){add(fr?"Reculer avec les pieds":"Feet-powered reverse",{type:"foot-back",steer:0});add(fr?"Reculer en braquant à gauche":"Roll back steering left",{type:"foot-back",steer:-1});add(fr?"Reculer en braquant à droite":"Roll back steering right",{type:"foot-back",steer:1});}
  if(s.course==="available")add(fr?`Accepter la course · ${f(contract.fee)}`:`Accept ride · ${f(contract.fee)}`,{type:"accept-course"},!stop||s.bike.health<=0||!near(contract.pickup,contract.pickupRadius));
  if(s.course==="accepted")add(fr?"Faire monter le passager":"Pick up passenger",{type:"pickup"},!stop||s.bike.health<=0||!near(contract.pickup,contract.pickupRadius));
  if(s.course==="aboard"&&hasStopover(s))add(fr?"Faire l’arrêt demandé par le client":"Make the requested stop",{type:"stopover"},!stop||s.bike.health<=0||!near(targetStop(s),contract.dropRadius));
  if(s.course==="aboard"&&!hasStopover(s))add(fr?`Déposer le passager · +${f(contract.fee)}`:`Drop off passenger · +${f(contract.fee)}`,{type:"drop"},!stop||s.bike.health<=0||!near(contract.drop,contract.dropRadius));
  if(hasNextCourse(s))add(fr?"Recevoir la prochaine course":"Receive the next ride",{type:"next-course"},!stop||s.bike.health<=0);
  add(fr?"Descendre de la moto":"Dismount",{type:"dismount"},!stop||s.course==="aboard");
  }
 if(s.access!=="none"&&["accepted","aboard"].includes(s.course))add(fr?"Annuler la course (aucun paiement)":"Cancel ride (no fare)",{type:"cancel-course"},!stop);
 if(s.access!=="none"&&s.bike.health===0&&!['accepted','aboard'].includes(s.course)){
  if(s.owned)add(fr?"Appeler l’atelier · fin de journée, réparation de fortune demain":"Call the workshop · end shift, emergency repair tomorrow",{type:"recover-owned"},!stop||(!s.riding&&!bike));
  else add(fr?"Appeler le loueur · abandonner la caution":"Call the rental owner · forfeit deposit",{type:"recover-rental"},!stop||(!s.riding&&!bike));
 }
 return <Panneau titre={fr?"Moto · AKWA COURSE":"Motorbike · AKWA COURSE"} onFermer={onFermer} pied={<Bouton variante="secondaire" onClick={onFermer}>{t.retour}</Bouton>}>
   <p>{fr?"Espèces":"Cash"} : <b>{f(s.cash)}</b> · {t.reserve}: {f(s.savings)}</p>
   <p className="font-bold">{contract.client?`${contract.client} · ${f(contract.fee)}`:"AKWA COURSE"}</p>
   <p className="text-s">{s.rentUsed&&s.access==="none"?(fr?"Location terminée.":"Rental ended."):(needsEmergencyJob(s)?(fr?"Il te manque la somme pour louer. Récupère un bon chez Alain et porte-le au loueur.":"You cannot afford the rental. Collect an order slip at Alain’s shop and deliver it to the rental owner."):(fr?"Rapproche-toi de l’objectif et arrête-toi pour effectuer une action.":"Move close to the objective and stop to act."))}</p>
   {choix.map(c=><Bouton key={c.label} disabled={c.disabled} onClick={()=>{if(evenement(c.event)){setMessage("");if(!c.stay)onFermer();}else setMessage(fr?"Action impossible ici.":"Action unavailable here.");}}>{c.label}</Bouton>)}
   <p role="status">{message}</p>
 </Panneau>;
}

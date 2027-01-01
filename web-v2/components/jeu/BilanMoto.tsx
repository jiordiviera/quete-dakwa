"use client";
import Bouton from "@/components/Bouton";
import Panneau from "@/components/Panneau";
import { useJeu,useTextes } from "@/components/jeu/contexte";
import { evenementMoto } from "@/lib/magasin";
import { TERMS,dayClosed,dayNumber,emergencyEarned } from "@/lib/noyau/bike-state.mjs";

export default function BilanMoto({onMenu,onRetour,onSuivant}:{onMenu:()=>void;onRetour:()=>void;onSuivant:()=>void}){
 const {etat2:s,echec}=useJeu();const {langue,f,t}=useTextes();const fr=langue==="fr";
 if(!s||!dayClosed(s))return null;
 const gain=s.fareEarned+emergencyEarned(s)-s.rentPaid-s.depositLost-s.purchasePaid,recup=s.rentUsed?TERMS.deposit-s.depositLost:0;
 const choices=[100,250].filter(n=>s.cash>=n);
 return <Panneau titre={fr?`Bilan · Jour ${String(dayNumber(s)).padStart(2,"0")}`:`Day ${String(dayNumber(s)).padStart(2,"0")} · Summary`} onFermer={onRetour} pied={<><Bouton variante="secondaire" onClick={onRetour}>{t.retour}</Bouton><Bouton variante="secondaire" onClick={onMenu}>{t.menu}</Bouton><Bouton data-premier onClick={onSuivant}>{fr?`Commencer le jour ${dayNumber(s)+1}`:`Start day ${dayNumber(s)+1}`}</Bouton></>}>
  <div className="rounded-carte bg-fond-2 p-4"><p className="text-s text-texte-doux">{fr?"Bénéfice de la journée":"Today's profit"}</p><p className={`font-titre text-xxl ${gain>=0?'text-gain':'text-perte'}`}>{gain>=0?'+':'−'} {f(Math.abs(gain))}</p></div>
  <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-b border-trait pb-3">
  {[[fr?"Courses encaissées":"Fares received",`+ ${f(s.fareEarned)}`],...(emergencyEarned(s)?[[fr?"Petit travail chez Alain":"Small job for Alain",`+ ${f(emergencyEarned(s))}`]]:[]),[fr?"Location":"Rental",`− ${f(s.rentPaid)}`],[fr?"Caution récupérée":"Deposit refunded",f(recup)],[fr?"Retenue pour dégâts":"Damage deduction",`− ${f(s.depositLost)}`],[fr?"État de la moto":"Bike condition",`${Math.round(s.bike.health)} %`],[t.reputation,String(s.reputation)]].map(([label,value])=><div key={label} className="contents"><dt>{label}</dt><dd className="text-right font-bold">{value}</dd></div>)}
  </dl>
  {s.recoveredOwned&&<p role="status">{fr?"L’atelier garde la moto ce soir : tu repartiras demain avec 25 % d’état, sans frais de dépannage.":"The workshop keeps your bike overnight: tomorrow it will be at 25% condition, with no rescue fee."}</p>}
  <p className="flex items-baseline justify-between">{t.solde}<b className="font-titre text-xl">{f(s.cash)}</b></p>
  <div className="flex flex-col gap-2 rounded-carte bg-fond-2 p-4"><b>{fr?"Objectif : acheter ta moto":"Goal: buy your motorbike"}</b><p>{f(s.savings)} / {f(TERMS.purchase)}</p><progress value={Math.min(s.savings,TERMS.purchase)} max={TERMS.purchase} className="h-2 w-full accent-taxi"/><span className="text-s text-texte-doux">{fr?"Garde de quoi vivre ou ajoute une part de tes gains à la réserve.":"Keep money for living expenses or put some earnings aside."}</span>
  <div className="flex flex-wrap gap-2">{choices.map(n=><Bouton key={n} variante="secondaire" onClick={()=>evenementMoto({type:"cash-to-reserve",amount:n})}>{fr?`Épargner ${f(n)}`:`Save ${f(n)}`}</Bouton>)}</div>{echec&&<p role="alert" className="text-perte">{t.echec}</p>}</div>
 </Panneau>;
}

// Répliques originales de travail, à valider avec des locuteurs de Douala avant enregistrement.
// Le moteur de circulation doit fournir un incident réel : aucune insulte aléatoire sur un passant.
const line=(id,francam,fr,en)=>Object.freeze({id,francam,fr,en});
export const ROAD_REACTIONS=Object.freeze({
  warning:Object.freeze([
    line("BW2","Je t’ai fait quoi, mon frère ?","Je t’ai fait quoi, mon frère ?","What have I done to you, brother?"),
    line("BW1","Mouf !","Écarte-toi !","Move!"),
    line("BW3","Massa, pousse un peu !","Mon frère, écarte-toi un peu !","Mate, move over a bit!")
  ]),
  danger:Object.freeze([
    line("BD1","Mouf ! Imbécile, tu regardes où, mon frère ?","Écarte-toi ! Imbécile, tu regardes où, mon frère ?","Move! Idiot, where are you looking, brother?"),
    line("BD2","Wè ! Tu veux me cogner ?","Hé ! Tu veux me rentrer dedans ?","Hey! Are you trying to hit me?"),
    line("BD3","Mouf ta maman !","Dégage, bordel !","Get the hell out of the way!")
  ]),
  taxiWarning:Object.freeze([
    line("TW1","Hé patron, libère la route !","Hé, libère la route !","Hey, clear the road!"),
    line("TW2","Massa, tu ne vois pas le taxi là ?","Tu n'as pas vu le taxi ?","Can't you see the taxi?")
  ]),
  taxiDanger:Object.freeze([
    line("TD1","Hé ! Tu veux casser mon taxi, mon frère ?","Hé ! Tu veux casser mon taxi, mon frère ?","Hey! Are you trying to wreck my taxi, brother?"),
    line("TD2","Wè ! Tu veux me faire payer le garage ?","Tu veux que je paie des réparations ?","Do you want me to pay for repairs?"),
    line("TD3","Imbécile, tu conduis comment ?","Imbécile, tu conduis comment ?","Idiot, how are you driving?")
  ]),
  taxiRecovery:Object.freeze([
    line("TR1","C'est bon, on avance hein.","C'est bon, on avance.","All right, let's move.")
  ]),
  recovery:Object.freeze([
    line("BR1","Doucement hein, on est ensemble.","Doucement, on est ensemble.","Easy, we're good."),
    line("BR2","C’est bon, on go.","Ça va, on y va.","All right, let's go.")
  ])
});
export const roadReactionState=()=>({lastGlobal:-Infinity,lastByActor:{},countByKind:{},lastIncidentByActor:{}});
/** Les temps sont des secondes de simulation. Une réaction doit venir d'un vrai freinage
 * d'urgence, d'un quasi-accident confirmé par le moteur ou d'une collision. */
export function roadReaction(state,incident,now){
  if(!incident||!["benskineur","taximan"].includes(incident.actorKind)||typeof incident.actorId!=="string"||!incident.actorId
    ||!Number.isFinite(now)||now<0||now<state.lastGlobal||!incident.id||typeof incident.id!=="string")return null;
  let kind;
  if(incident.type==="collision"&&incident.impact===true)kind="danger";
  else if(incident.type==="near-miss"&&incident.confirmed===true)kind=incident.severe?"danger":"warning";
  else if(incident.type==="emergency-brake"&&incident.causedByPlayer===true)kind="warning";
  else if(incident.type==="recovered"&&incident.cleared===true&&state.lastByActor[incident.actorId]!==undefined)kind="recovery";
  else return null;
  if(state.lastIncidentByActor[incident.actorId]===incident.id||now-state.lastGlobal<4||
     now-(state.lastByActor[incident.actorId]??-Infinity)<16)return null;
  const group=incident.actorKind==="taximan"?"taxi"+kind[0].toUpperCase()+kind.slice(1):kind;
  const count=state.countByKind[group]??0,lines=ROAD_REACTIONS[group];
  return {line:{...lines[count%lines.length],speaker:incident.actorKind==="taximan"?"Taximan":"Benskineur",actorId:incident.actorId,kind},
    state:{lastGlobal:now,lastByActor:{...state.lastByActor,[incident.actorId]:now},
      countByKind:{...state.countByKind,[group]:count+1},lastIncidentByActor:{...state.lastIncidentByActor,[incident.actorId]:incident.id}}};
}

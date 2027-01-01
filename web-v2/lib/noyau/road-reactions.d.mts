export type Incident={id:string;actorId:string;actorKind:string;type:string;confirmed?:boolean;severe?:boolean;impact?:boolean;causedByPlayer?:boolean;cleared?:boolean};
export type Replique={id:string;francam:string;fr:string;en:string;speaker:string;actorId:string;kind:string};
export type ReactionState={lastGlobal:number;lastByActor:Record<string,number>;countByKind:Record<string,number>;lastIncidentByActor:Record<string,string>};
export function roadReactionState():ReactionState;
export function roadReaction(state:ReactionState,incident:Incident,now:number):{line:Replique;state:ReactionState}|null;

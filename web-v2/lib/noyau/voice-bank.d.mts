export type Take={voiceId:string;takeId:string;lineId:string;asset:string;approved:boolean;role?:string};
export type VoiceState={actorVoices:Record<string,string>;lastTake:Record<string,string>;uses:Record<string,number>};
export function voiceState():VoiceState;
export function selectVoiceTake(state:VoiceState,bank:Take[],actorId:string,lineId:string):{take:Take;state:VoiceState}|null;

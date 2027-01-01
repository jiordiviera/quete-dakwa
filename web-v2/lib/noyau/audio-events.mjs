// Semantic audio contract only. This module has no sounds or network calls.
// The renderer/audio adapter must supply original or permitted recordings later.
export const SCORE=Object.freeze({
 city:{genre:'makossa original',assetId:'score-city-makossa-original',available:false},
 nightlife:{genre:'mbolé original',assetId:'score-night-mbole-original',available:false,spatial:true},
});
export const SFX=Object.freeze({mount:'bike-start',dismount:'bike-stop',pushBack:'bike-roll-manual',pothole:'suspension-thump',collision:'impact',pickup:'passenger-boards',drop:'passenger-alights',courseComplete:'transaction-confirmation'});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// No audio before user gesture. Mute applies to every bus; subtitles independent of mute.
export function mixFrame({unlocked=false,muted=false,dialogue=false,cityMode='day',musicEnabled=true,volume=1,listener,bar,barOpen=cityMode==='night',riding=false,speed=0,throttle=0}={}){const main=unlocked&&!muted?clamp(Number(volume)||0,0,1):0;const dist=listener&&bar?Math.hypot(listener.x-bar.x,listener.z-bar.z):Infinity;const attenuation=barOpen?clamp(1-dist/22,0,1)**2:0;const duck=dialogue?.27:1;return {master:main,subtitleVisible:dialogue,cityAmbience:main*.78*(dialogue?.56:1),dialogue:dialogue?main:0,makossa:musicEnabled&&cityMode!=='night'?main*.28*duck:0,mbole:musicEnabled?main*.55*attenuation*duck:0,barSource:bar?{x:bar.x,z:bar.z,distance:dist}:null,motor:{playing:riding&&main>0,gain:riding?main*.65:0,rpmHint:riding?1100+clamp(speed/9.72,0,1)*3300+clamp(throttle,0,1)*900:0},musicAssetsDelivered:false};}

"use client";
import { useSyncExternalStore } from "react";
import { getAnalyticsConsent,setAnalyticsConsent,watchAnalyticsConsent } from "@/lib/analytics";
import { useTextes } from "@/components/jeu/contexte";
export default function Consentement(){
 const {langue}=useTextes();
 const consentement=useSyncExternalStore(watchAnalyticsConsent,getAnalyticsConsent,()=>false);
 const privacy=useSyncExternalStore(watchAnalyticsConsent,()=>navigator.doNotTrack==="1"||(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl===true,()=>false);
 return <label className="flex min-h-tap items-start gap-3 text-s"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-taxi" checked={consentement} disabled={!!privacy} onChange={(e)=>setAnalyticsConsent(e.target.checked)}/><span><b>{langue==="fr"?"Partager les statistiques de jeu (facultatif)":"Share gameplay statistics (optional)"}</b><br/>{langue==="fr"?"Durée active et problèmes de chargement, sans compte ni identifiant.":"Active play time and loading errors, without accounts or identifiers."}</span></label>;
}

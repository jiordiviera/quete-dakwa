"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getLang, setLang, watchLang, type Lang } from "@/game/lang";

/** Langue courante ; le serveur rend en français, le navigateur corrige ensuite. */
export function useLang() {
  const lang = useSyncExternalStore(watchLang, getLang, (): Lang => "fr");
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return { lang, tr: (fr: string, en: string) => (lang === "en" ? en : fr) };
}

export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang } = useLang();
  return (
    <div role="group" aria-label="Langue / Language" className={`flex gap-1 rounded-xl bg-asphalte/70 p-1 font-titre text-sm font-bold ${className}`}>
      {(["fr", "en"] as const).map((code) => (
        <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}
          className={`cursor-pointer rounded-lg px-2.5 py-1 uppercase ${lang === code ? "bg-taxi text-asphalte" : "text-white/80 hover:bg-white/10"}`}>
          {code}
        </button>
      ))}
    </div>
  );
}

"use client";

import { SegmentedControl } from "./trelund/segmented-control";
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
    <SegmentedControl aria-label="Langue / Language" className={className} value={lang} onChange={setLang} size="sm"
      options={[{ value: "fr", label: "FR" }, { value: "en", label: "EN" }]} />
  );
}

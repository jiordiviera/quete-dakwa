"use client";

import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { type Action, ecouterActions, type Entree, lireEntree, suivreEntree } from "@/lib/input";

export const useEntree = () => useSyncExternalStore<Entree>(suivreEntree, lireEntree, () => "clavier");

export function useActions(gerer: (action: Action) => boolean | void) {
  const ecoute = useEffectEvent(gerer);
  useEffect(() => ecouterActions((action) => ecoute(action)), []);
}

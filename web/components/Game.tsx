"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import LoadingScreen from "./LoadingScreen";
import Taxi from "./Taxi";
import TouchControls from "./TouchControls";
import type { Dialogue } from "@/game/interact";
import type { Hud } from "@/game/mission";

const coarse = "(pointer: coarse)";
const watchPointer = (change: () => void) => {
  const media = matchMedia(coarse);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
};

export default function Game() {
  const touch = useSyncExternalStore(watchPointer, () => matchMedia(coarse).matches, () => false);
  const container = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState({ progress: 0, label: "Préparation" });
  const [error, setError] = useState<string>();
  const [ready, setReady] = useState(false);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [goal, setGoal] = useState<{ distance: number; angle: number } | null>(null);
  const [riding, setRiding] = useState(false);

  useEffect(() => {
    if (!riding) return;
    const timer = setTimeout(() => setRiding(false), 2200);
    return () => clearTimeout(timer);
  }, [riding]);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let cancelled = false;
    // Three.js n'est chargé que dans le navigateur, sur cette page
    import("@/game/engine").then(({ createGame }) => {
      if (cancelled || !container.current) return;
      dispose = createGame(container.current, {
        onProgress: (progress, label) => setLoading({ progress, label }),
        onReady: () => setReady(true),
        onError: setError,
        onDialogue: setDialogue,
        onHud: setHud,
        onGoal: setGoal,
        onRide: () => setRiding(true),
      });
    });
    return () => {
      cancelled = true;
      dispose?.();
      setReady(false);
      setDialogue(null);
    };
  }, []);

  return (
    <div className="relative h-full overflow-hidden bg-[#b9c4cc]">
      <div ref={container} className="absolute inset-0 [&>canvas]:block" />
      <Link href="/" className="absolute top-3 left-3 z-20 rounded-md bg-asphalte/85 px-3 py-1.5 text-sm hover:bg-asphalte">
        Menu
      </Link>
      <LoadingScreen progress={ready ? 1 : loading.progress} label={ready ? "C'est parti" : loading.label} done={ready} error={error} />
      {ready && hud && (
        <div className="absolute top-3 right-3 w-[min(280px,65vw)] rounded-xl bg-asphalte/90 px-4 py-3 text-right">
          <p className="font-titre text-xl font-bold text-taxi tabular-nums">{hud.money.toLocaleString("fr-FR")} F CFA</p>
          <p aria-live="polite" className="text-sm">{hud.objective}</p>
          {goal && (
            <p className="mt-1 flex items-center justify-end gap-2 text-sm text-sable tabular-nums">
              <span aria-hidden="true" className="inline-block text-lg leading-none" style={{ transform: `rotate(${goal.angle}deg)` }}>↑</span>
              {goal.distance} m
            </p>
          )}
        </div>
      )}
      {riding && (
        <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-asphalte">
          <Taxi className="w-28 motion-safe:animate-[cahot_.35s_ease-in-out_infinite]" />
          <p className="text-lg">En benskin, accrochez-vous...</p>
        </div>
      )}
      {dialogue && (
        <div aria-live="polite" className={`absolute ${touch ? "bottom-44" : "bottom-16"} left-1/2 z-[6] w-[min(520px,90vw)] -translate-x-1/2 rounded-xl border-l-4 border-taxi bg-asphalte/95 px-4 py-3`}>
          <p className="font-titre text-lg font-bold text-taxi">{dialogue.speaker}</p>
          {dialogue.text && <p className="my-1">{dialogue.text}</p>}
          {dialogue.choices && (
            <div className="my-2 flex flex-col gap-2">
              {dialogue.choices.map((label, i) => (
                <button key={label} type="button" className="rounded-lg border border-white/30 px-3 py-2 text-left text-sm hover:bg-white/10"
                  onClick={() => dispatchEvent(new CustomEvent("quete:choix", { detail: i }))}>
                  <span className="mr-2 font-bold text-taxi">{i + 1}</span>{label}
                </button>
              ))}
            </div>
          )}
          {!touch && <p className="text-sm text-white/70">{dialogue.hint}</p>}
        </div>
      )}
      {ready && touch ? (
        // le bouton reprend l'indication clavier : « E : parler » devient « Parler »
        <TouchControls talk={dialogue && !dialogue.choices ? dialogue.hint.replace("E : ", "").replace(/^./, (c) => c.toUpperCase()) : null} />
      ) : (
        <p className="absolute bottom-6 left-3 rounded-md bg-asphalte/85 px-3 py-1.5 text-xs">
        ZQSD ou flèches : marcher · Maj : courir · Glisser : caméra · E : parler · V : survoler
      </p>
      )}
      <p className="absolute right-2 bottom-1 text-xs text-asphalte">© les contributeurs d&apos;OpenStreetMap (ODbL)</p>
    </div>
  );
}

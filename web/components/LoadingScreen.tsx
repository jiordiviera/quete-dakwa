"use client";

import Image from "next/image";
import { Button } from "./trelund/button";
import { useEffect, useState } from "react";
import Logo from "./Logo";
import Taxi from "./Taxi";
import { useLang } from "./useLang";
import type { StartupFailure } from "@/game/startup";
import { setQuality, type Quality } from "@/game/quality";

const tips = [
  ["Approchez d'un losange jaune et appuyez sur E pour parler.", "Walk up to a yellow diamond and press E to talk."],
  ["Maj pour courir quand le soleil tape moins fort.", "Hold Shift to run when the sun is kinder."],
  ["Sur la chaussée, les taxis s'arrêtent. Et ils klaxonnent.", "Step into the road and the taxis stop. And honk."],
  ["V : prenez de la hauteur pour voir tout le quartier.", "V: rise above the streets and see the whole district."],
  ["Votre position est gardée : « Continuer » vous y ramène.", "Your position is saved: “Continue” takes you back."],
];

const driveTips = [
  ["Approchez d’un client et arrêtez la moto pour négocier.", "Stop by a passenger to negotiate a fare."],
  ["Ralentissez avant les nids-de-poule : le confort compte.", "Slow down before potholes: comfort matters."],
  ["Votre versement au propriétaire est dû à la fin de la journée.", "The owner’s payment is due at the end of the day."],
];

function retryLight() {
  setQuality("light");
  const url = new URL(location.href);
  url.searchParams.set("quality", "light");
  location.replace(url.href);
}

export default function LoadingScreen({ progress, label, done, error, drive, quality }: {
  progress: number; label: string; done: boolean; error?: StartupFailure; drive: boolean; quality: Quality;
}) {
  const { tr } = useLang();
  const [tip, setTip] = useState(0);
  useEffect(() => {
    if (done || error) return;
    const timer = setInterval(() => setTip((t) => t + 1), 3500);
    return () => clearInterval(timer);
  }, [done, error]);
  const currentTips = drive ? driveTips : tips;
  const currentTip = currentTips[tip % currentTips.length];
  const percent = Math.round(progress * 100);

  return (
    <div className={`font-sans absolute inset-0 z-10 isolate bg-asphalte flex flex-col items-center justify-center-safe gap-5 overflow-y-auto px-6 py-24 text-center sm:gap-8 transition-opacity duration-700 ${done ? "pointer-events-none invisible opacity-0 transition-[opacity,visibility]" : ""}`}>
      <Image src="/img/akwa-rue.jpg" alt="" fill sizes="100vw" className="-z-20 object-cover blur-sm" />
      <div className="absolute inset-0 -z-10 bg-asphalte/85" />
      <Logo className="w-[min(22rem,80vw)]" />
      {error ? (
        <div className="panneau max-w-md space-y-4 p-5">
          <div role="alert" className="space-y-2">
            <h2 className="font-titre text-2xl font-bold text-taxi">{error === "webgl"
              ? tr("La 3D n’est pas disponible", "3D rendering is unavailable")
              : error === "context-lost" ? tr("Le moteur 3D s’est interrompu", "The 3D renderer stopped")
              : error === "timeout" ? tr("Le chargement est trop long", "Loading is taking too long")
              : tr("Le quartier n’a pas pu se charger", "The district could not load")}</h2>
            <p className="text-sm text-white/85">{error === "webgl"
              ? tr("Le navigateur ne permet pas de lancer WebGL. Essayez un navigateur compatible avec l’accélération graphique activée. Le mode léger nécessite lui aussi WebGL.", "Your browser could not start WebGL. Try a compatible browser with graphics acceleration enabled. Light mode also requires WebGL.")
              : error === "context-lost"
                ? tr("La carte graphique a perdu sa connexion avec le jeu. Vous pouvez relancer le quartier, éventuellement en mode léger.", "The graphics card lost its connection to the game. Restart the district, optionally in light mode.")
                : tr("Vérifiez votre connexion, puis réessayez. Le mode léger réduit les besoins graphiques, mais charge les mêmes modèles.", "Check your connection and try again. Light mode reduces graphics demands but loads the same models.")}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button type="button" onClick={() => location.reload()}>{tr("Réessayer", "Retry")}</Button>
            {quality !== "light" && error !== "webgl" && <Button type="button" onClick={retryLight}>
              {tr("Réessayer en mode léger", "Retry in light mode")}
            </Button>}
          </div>
        </div>
      ) : (
        <div className="w-[min(26rem,88vw)]">
          <div className="relative h-9">
            <div className="absolute bottom-0 -translate-x-1/2 transition-[left] duration-500" style={{ left: `calc(2rem + ${progress} * (100% - 4rem))` }}>
              <Taxi className="w-16" />
            </div>
          </div>
          <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-white/15">
            <div className="h-full bg-taxi transition-[width] duration-500" style={{ width: `${percent}%` }} />
          </div>
          <p role="status" className="mt-3 flex justify-between text-sm text-white/80"><span>{label}{quality === "light" ? tr(" · léger", " · light") : ""}</span><span>{percent} %</span></p>
          <p className="mt-6 min-h-12 text-lg font-semibold text-sable">{tr(currentTip[0], currentTip[1])}</p>
        </div>
      )}
    </div>
  );
}

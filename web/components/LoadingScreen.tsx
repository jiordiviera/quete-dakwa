"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Logo from "./Logo";
import Taxi from "./Taxi";
import { useLang } from "./useLang";

const tips = [
  ["Approchez d'un losange jaune et appuyez sur E pour parler.", "Walk up to a yellow diamond and press E to talk."],
  ["Maj pour courir quand le soleil tape moins fort.", "Hold Shift to run when the sun is kinder."],
  ["Sur la chaussée, les taxis s'arrêtent. Et ils klaxonnent.", "Step into the road and the taxis stop. And honk."],
  ["V : prenez de la hauteur pour voir tout le quartier.", "V: rise above the streets and see the whole district."],
  ["Votre position est gardée : « Continuer » vous y ramène.", "Your position is saved: “Continue” takes you back."],
];

export default function LoadingScreen({ progress, label, done, error }: {
  progress: number; label: string; done: boolean; error?: string;
}) {
  const { tr } = useLang();
  const [tip, setTip] = useState(0);
  useEffect(() => {
    if (done) return;
    const timer = setInterval(() => setTip((t) => (t + 1) % tips.length), 3500);
    return () => clearInterval(timer);
  }, [done]);
  const percent = Math.round(progress * 100);

  return (
    <div className={`font-titre absolute inset-0 z-10 isolate bg-asphalte flex flex-col items-center justify-center gap-8 px-6 text-center transition-opacity duration-700 ${done ? "pointer-events-none invisible opacity-0 transition-[opacity,visibility]" : ""}`}>
      <Image src="/img/akwa-rue.jpg" alt="" fill sizes="100vw" className="-z-20 object-cover blur-sm" />
      <div className="absolute inset-0 -z-10 bg-asphalte/85" />
      <Logo className="w-[min(22rem,80vw)]" />
      {error ? (
        <p role="alert" className="max-w-md rounded-lg bg-terre px-4 py-3">{tr("Le quartier n’a pas pu se charger : ", "The district could not load: ")}{error}</p>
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
          <p role="status" className="mt-3 flex justify-between text-sm text-white/80"><span>{label}</span><span>{percent} %</span></p>
          <p className="mt-6 min-h-12 text-lg font-semibold text-sable">{tr(tips[tip][0], tips[tip][1])}</p>
        </div>
      )}
    </div>
  );
}

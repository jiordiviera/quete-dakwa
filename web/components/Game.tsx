"use client";

import { Button } from "./trelund/button";
import { Dialog, DialogTitle } from "./trelund/dialog";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import LoadingScreen from "./LoadingScreen";
import Taxi from "./Taxi";
import TouchControls from "./TouchControls";
import { LangSwitch, useLang } from "./useLang";
import type { DayEnd } from "@/game/benskin";
import type { Dialogue } from "@/game/interact";
import type { Hud } from "@/game/mission";
import { num } from "@/game/lang";
import { getQuality, watchQuality } from "@/game/quality";
import { startGameAnalytics } from "@/game/analytics";
import { classifyStartupError, STARTUP_IDLE_MS, type StartupFailure } from "@/game/startup";

const coarse = "(pointer: coarse)";
const walkKeys = {
  fr: [["ZQSD", "marcher"], ["Maj", "courir"], ["E", "parler"], ["V", "survoler"]],
  en: [["WASD", "walk"], ["Shift", "run"], ["E", "talk"], ["V", "fly over"]],
};
const driveKeys = {
  fr: [["Z", "accélérer"], ["Espace", "freiner"], ["S", "reculer"], ["Q D", "tourner"], ["1–4", "répondre"]],
  en: [["W", "accelerate"], ["Space", "brake"], ["S", "reverse"], ["A D", "steer"], ["1–4", "answer"]],
};
const watchPointer = (change: () => void) => {
  const media = matchMedia(coarse);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
};

export default function Game() {
  const { lang, tr } = useLang();
  const touch = useSyncExternalStore(watchPointer, () => matchMedia(coarse).matches, () => false);
  const container = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState({ progress: 0, label: "" });
  const [error, setError] = useState<StartupFailure>();
  const quality = useSyncExternalStore(watchQuality, getQuality, () => "auto" as const);
  const [ready, setReady] = useState(false);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [goal, setGoal] = useState<{ distance: number; angle: number } | null>(null);
  const [riding, setRiding] = useState(false);
  const [drive, setDrive] = useState(false);
  const [dayEnd, setDayEnd] = useState<DayEnd | null>(null);

  useEffect(() => {
    if (!riding) return;
    const timer = setTimeout(() => setRiding(false), 2200);
    return () => clearTimeout(timer);
  }, [riding]);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    const mode = new URLSearchParams(location.search).get("mode");
    const long = mode === "tournee";
    const benskin = long || mode === "benskin";
    const chosenQuality = getQuality();
    const usage = container.current ? startGameAnalytics(benskin, chosenQuality, container.current) : undefined;
    let cancelled = false;
    let failed = false;
    let idleTimer: number | undefined;
    const stopTimer = () => window.clearTimeout(idleTimer);
    const stopGame = () => { dispose?.(); dispose = undefined; };
    const fail = (failure: StartupFailure) => {
      if (cancelled || failed) return;
      failed = true;
      stopTimer();
      stopGame();
      usage?.error(failure);
      setError(failure);
      setReady(false);
      setDialogue(null);
      setDayEnd(null);
      setRiding(false);
    };
    const watchLoading = () => {
      stopTimer();
      idleTimer = window.setTimeout(() => fail("timeout"), STARTUP_IDLE_MS);
    };
    watchLoading();
    // L'import, le constructeur WebGL (synchrone) et le chargement des assets (asynchrone)
    // doivent tous remonter une erreur à l'écran, sinon le quartier reste bloqué à 0 %.
    import("@/game/engine").then(({ createGame }) => {
      if (cancelled || failed || !container.current) return;
      setDrive(benskin);
      dispose = createGame(container.current, {
        onProgress: (progress, label) => {
          if (cancelled || failed) return;
          setLoading({ progress, label });
          watchLoading();
        },
        onReady: () => { if (!cancelled && !failed) { stopTimer(); usage?.ready(); setReady(true); } },
        onError: fail,
        onDialogue: (value) => { if (!cancelled && !failed) setDialogue(value); },
        onHud: (value) => { if (!cancelled && !failed) setHud(value); },
        onGoal: (value) => { if (!cancelled && !failed) setGoal(value); },
        onRide: () => { if (!cancelled && !failed) setRiding(true); },
        onDayEnd: (value) => { if (!cancelled && !failed) setDayEnd(value); },
      }, benskin, chosenQuality, long);
    }).catch((cause: unknown) => {
      if (cancelled || failed) return;
      console.error(cause);
      fail(classifyStartupError(cause));
    });
    return () => {
      cancelled = true;
      usage?.close();
      stopTimer();
      stopGame();
      setReady(false);
      setDialogue(null);
      setDayEnd(null);
      setHud(null);
      setGoal(null);
    };
  }, []);

  return (
    <div className="relative h-full overflow-hidden bg-[#b9c4cc] font-sans"
      onKeyDown={(event) => {
        // Le contrôle UI garde ses touches : les flèches d’un sélecteur ne conduisent pas la moto.
        if (event.target instanceof Element && event.target.closest('button,a[href],input,select,textarea,[contenteditable="true"]')
          && /^(Arrow|Space|Enter|Key[WAZQSDERV]|Shift)/.test(event.code)) event.stopPropagation();
      }}>
      <div ref={container} className="absolute inset-0 [&>canvas]:block [&>canvas]:touch-none" />
      <div className="absolute top-3 left-3 z-20"><Button href="/">Menu</Button></div>
      <LangSwitch className="absolute top-16 left-3 z-20" />
      <LoadingScreen progress={ready ? 1 : loading.progress} label={ready ? tr("C'est parti", "Let’s go") : loading.label || tr("Préparation", "Getting ready")} done={ready} error={error} drive={drive} quality={quality} />
      {ready && hud && (
        <div className="panneau absolute top-3 right-3 w-[min(290px,66vw)] px-4 py-3 text-right">
          <p className="font-titre text-4xl leading-none font-extrabold text-taxi tabular-nums">
            {num(hud.money)} <span className="text-sm font-semibold text-sable">F CFA</span>
          </p>
          <p aria-live="polite" className="mt-2 font-titre text-[19px] font-bold tracking-wide leading-tight">{hud.objective}</p>
          {hud.info && <p className="text-sm text-sable tabular-nums">{hud.info}</p>}
          {hud.cargo && <p className="mt-1 text-xs text-taxi font-semibold">{hud.cargo}</p>}
          {hud.nav && <p className="mt-1 text-sm text-sable">{hud.nav}</p>}
          {hud.incident && <p role="status" className="mt-2 border-l-2 border-taxi bg-taxi/10 px-2 py-1 text-sm font-semibold text-taxi">{hud.incident}</p>}
          {(typeof hud.speed === "number" || goal) && (
            <div className="mt-2 flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
              {typeof hud.speed === "number" && <span className="font-titre text-xl font-bold tabular-nums">{hud.speed} km/h</span>}
              {goal && (
                <p role="group" aria-label={tr("Guidage", "Navigation")} className="pastille tabular-nums">
                  <span aria-hidden="true" className="mr-2 inline-block text-base leading-none" style={{ transform: `rotate(${goal.angle}deg)` }}>↑</span>
                  {goal.distance} m
                </p>
              )}
            </div>
          )}
        </div>
      )}
      {riding && (
        <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-asphalte">
          <Taxi className="w-28 motion-safe:animate-[cahot_.35s_ease-in-out_infinite]" />
          <p className="text-2xl font-semibold text-sable">{tr("En benskin, accrochez-vous...", "On the bike taxi, hold tight...")}</p>
        </div>
      )}
      {dayEnd && (
        <Dialog open onClose={() => { /* Le bilan doit être validé avant la journée suivante. */ }} size="sm">
            <DialogTitle className="font-titre text-xl mb-2">{tr("Bilan de la journée", "End of day")}</DialogTitle>
            <p className="pastille">{tr("Fin du jour", "End of day")} {dayEnd.day}</p>
            <dl className="my-3 grid grid-cols-[1fr_auto] gap-y-1 tabular-nums">
              <dt>{dayEnd.rides} {tr("course", "ride")}{dayEnd.rides > 1 ? "s" : ""}</dt><dd className="text-right">{num(dayEnd.earned)} F</dd>
              <dt>{tr("Essence", "Fuel")}</dt><dd className="text-right">- {num(dayEnd.fuel)} F</dd>
              {!!dayEnd.repairs && <><dt>{tr("Réparations", "Repairs")}</dt><dd className="text-right">- {num(dayEnd.repairs)} F</dd></>}
              <dt>{tr("Versement", "Owner’s due")}</dt><dd className="text-right">- {num(dayEnd.owed)} F</dd>
              <dt className="border-t border-white/20 pt-2 font-bold">{dayEnd.left < 0 ? tr("Il vous manque", "You are short") : tr("Pour vous", "Yours to keep")}</dt>
              <dd className="border-t border-white/20 pt-2 text-right font-bold text-taxi">{num(Math.abs(dayEnd.left))} F</dd>
            </dl>
            <p className="text-sm text-white/70">{dayEnd.savings < 0 ? tr("Dette : ", "Debt: ") : tr("Économies : ", "Savings: ")}{num(Math.abs(dayEnd.savings))} F CFA</p>
            <Button type="button" className="mt-5 w-full"
              onClick={() => dispatchEvent(new CustomEvent("quete:jour"))}>{tr("Journée suivante", "Next day")}</Button>
        </Dialog>
      )}
      {dialogue && (
        <div aria-live="polite" className={`panneau absolute ${touch ? "bottom-[max(9rem,33vmin)]" : "bottom-20"} left-1/2 z-[6] w-[min(520px,92vw)] ${touch ? "max-h-[45dvh]" : "max-h-[60dvh]"} -translate-x-1/2 overflow-y-auto border-l-4 border-l-taxi px-5 pt-5 pb-4`}>
          <p className="pastille mb-2 shadow-md">{dialogue.speaker}</p>
          {dialogue.text && <p className="text-lg leading-snug font-medium">{dialogue.text}</p>}
          {dialogue.choices && (
            <div className="mt-3 mb-2 flex flex-col gap-3">
              {dialogue.choices.map((label, i) => (
                <Button key={label} type="button" className="!justify-start text-left"
                  onClick={() => dispatchEvent(new CustomEvent("quete:choix", { detail: i }))}>
                  <span className="mr-3 inline-block min-w-6 rounded-md bg-asphalte px-1.5 text-center text-sm text-taxi">{i + 1}</span>{label}
                </Button>
              ))}
            </div>
          )}
          {!touch && dialogue.hint && <p className="mt-1 text-sm text-sable">{dialogue.hint}</p>}
        </div>
      )}
      {ready && touch ? (
        // le bouton reprend l'indication clavier : « E : parler » devient « Parler »
        <TouchControls drive={drive} talk={!drive && dialogue && !dialogue.choices ? dialogue.hint.replace(/^E ?: /, "").replace(/^./, (c) => c.toUpperCase()) : null} />
      ) : ready && (
        <ul className="panneau absolute bottom-6 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-x-4 gap-y-1 px-3 py-2 text-sm">
          {(drive ? driveKeys : walkKeys)[lang].map(([key, action]) => (
            <li key={key} className="flex items-center gap-2"><kbd className="touche">{key}</kbd>{action}</li>
          ))}
        </ul>
      )}
      <p className="absolute right-2 bottom-1 text-xs text-asphalte">{tr("© les contributeurs d’OpenStreetMap (ODbL)", "© OpenStreetMap contributors (ODbL)")}</p>
    </div>
  );
}

"use client";

// Commandes au doigt : joystick à gauche, actions à droite. La caméra se tourne en glissant sur l'image.
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "./trelund/button";
import { useLang } from "./useLang";

const send = (name: string, detail?: unknown) => dispatchEvent(new CustomEvent(name, { detail }));

export default function TouchControls({ talk, drive }: { talk: string | null; drive: boolean }) {
  const { tr } = useLang();
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const finger = useRef<number | null>(null);
  const brakeFinger = useRef<number | null>(null);
  useEffect(() => {
    const reset = () => {
      finger.current = null;
      brakeFinger.current = null;
      setKnob({ x: 0, y: 0 });
      send("quete:manche", { x: 0, y: 0 });
      send("quete:frein", false);
    };
    const hidden = () => { if (document.hidden) reset(); };
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", hidden);
      send("quete:manche", { x: 0, y: 0 });
      send("quete:frein", false);
    };
  }, []);

  function move(e: PointerEvent<HTMLDivElement>) {
    if (finger.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const radius = Math.max(1, Math.min(box.width, box.height) * 0.34);
    let x = (e.clientX - box.left - box.width / 2) / radius, y = (e.clientY - box.top - box.height / 2) / radius;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    setKnob({ x: x * radius, y: y * radius });
    send("quete:manche", { x, y });
  }

  function release(e: PointerEvent<HTMLDivElement>) {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    setKnob({ x: 0, y: 0 });
    send("quete:manche", { x: 0, y: 0 });
  }

  function releaseBrake(e: PointerEvent<HTMLButtonElement>) {
    if (brakeFinger.current !== e.pointerId) return;
    brakeFinger.current = null;
    send("quete:frein", false);
  }

  const button = "bouton select-none";

  return (
    <>
      <div
        aria-label={drive ? tr("Joystick : haut accélérer, bas freiner puis reculer, côtés tourner", "Joystick: up to speed up, down to brake then reverse, sides to turn") : tr("Joystick : marcher, pousser à fond pour courir", "Joystick: walk, push all the way to run")} role="group"
        className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-5 z-[5] size-[clamp(5.5rem,27vmin,8rem)] touch-none rounded-full border-2 border-white/40 bg-asphalte/50 select-none"
        onPointerDown={(e) => { if (finger.current !== null) return; finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      >
        <div className="pointer-events-none absolute top-1/2 left-1/2 size-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80"
          style={{ marginLeft: knob.x, marginTop: knob.y }} />
      </div>
      <div className="absolute right-5 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[5] flex flex-col items-end gap-3">
        {drive && (
          <button
            type="button" className={`${button} size-24 touch-none text-lg`}
            onPointerDown={(e) => { if (brakeFinger.current !== null) return; brakeFinger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); send("quete:frein", true); }}
            onPointerUp={releaseBrake} onPointerCancel={releaseBrake}
            onLostPointerCapture={releaseBrake} onContextMenu={(e) => e.preventDefault()}
          >
            {tr("Freiner", "Brake")}
          </button>
        )}
        {!drive && <Button type="button" className="select-none text-sm" onClick={() => send("quete:survol")}>{tr("Survol", "Fly over")}</Button>}
        {talk && (
          <Button type="button" className="select-none h-16 min-w-24 text-lg" onClick={() => send("quete:parler")}>{talk}</Button>
        )}
      </div>
    </>
  );
}

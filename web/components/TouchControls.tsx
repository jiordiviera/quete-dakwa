"use client";

// Commandes au doigt : joystick à gauche, actions à droite. La caméra se tourne en glissant sur l'image.
import { useRef, useState, type PointerEvent } from "react";
import { useLang } from "./useLang";

const RADIUS = 44;   // px, course du joystick

const send = (name: string, detail?: unknown) => dispatchEvent(new CustomEvent(name, { detail }));

export default function TouchControls({ talk, drive }: { talk: string | null; drive: boolean }) {
  const { tr } = useLang();
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const finger = useRef<number | null>(null);

  function move(e: PointerEvent<HTMLDivElement>) {
    if (finger.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - box.left - box.width / 2) / RADIUS, y = (e.clientY - box.top - box.height / 2) / RADIUS;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    setKnob({ x, y });
    send("quete:manche", { x, y });
  }

  function release(e: PointerEvent<HTMLDivElement>) {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    setKnob({ x: 0, y: 0 });
    send("quete:manche", { x: 0, y: 0 });
  }

  const button = "bouton select-none";

  return (
    <>
      <div
        aria-label={drive ? tr("Joystick : haut accélérer, bas freiner, côtés tourner", "Joystick: up to speed up, down to brake, sides to turn") : tr("Joystick : marcher, pousser à fond pour courir", "Joystick: walk, push all the way to run")} role="group"
        className="absolute bottom-8 left-5 z-[5] size-32 touch-none rounded-full border-2 border-white/40 bg-asphalte/50 select-none"
        onPointerDown={(e) => { finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={move} onPointerUp={release} onPointerCancel={release}
      >
        <div className="pointer-events-none absolute top-1/2 left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80"
          style={{ marginLeft: knob.x * RADIUS, marginTop: knob.y * RADIUS }} />
      </div>
      <div className="absolute right-5 bottom-8 z-[5] flex flex-col items-end gap-3">
        {drive && (
          <button
            type="button" className={`${button} size-24 touch-none text-lg`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); send("quete:frein", true); }}
            onPointerUp={() => send("quete:frein", false)} onPointerCancel={() => send("quete:frein", false)}
            onLostPointerCapture={() => send("quete:frein", false)} onContextMenu={(e) => e.preventDefault()}
          >
            {tr("Freiner", "Brake")}
          </button>
        )}
        {!drive && <button type="button" className={`${button} text-sm`} onClick={() => send("quete:survol")}>{tr("Survol", "Fly over")}</button>}
        {talk && (
          <button type="button" className={`${button} h-16 min-w-24 text-lg`} onClick={() => send("quete:parler")}>{talk}</button>
        )}
      </div>
    </>
  );
}

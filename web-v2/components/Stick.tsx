"use client";

import { type PointerEvent, useState } from "react";

/** Joystick virtuel : x et y entre -1 et 1. */
export default function Stick({ onBouger, label }: { onBouger: (x: number, y: number) => void; label: string }) {
  const [position, setPosition] = useState({ x: 0, y: 0 });

  function suivre(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    const course = r.width / 2 - 24;
    let x = (e.clientX - r.left - r.width / 2) / course;
    let y = (e.clientY - r.top - r.height / 2) / course;
    const n = Math.hypot(x, y);
    if (n > 1) { x /= n; y /= n; }
    setPosition({ x: x * course, y: y * course });
    onBouger(x, y);
  }
  function lacher() {
    setPosition({ x: 0, y: 0 });
    onBouger(0, 0);
  }

  return (
    <div
      role="application"
      aria-label={label}
      className="grid size-32 touch-none place-items-center rounded-full border-2 border-white/40 bg-asphalte/60"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); suivre(e); }}
      onPointerMove={suivre}
      onLostPointerCapture={lacher}
    >
      <span className="size-12 rounded-full bg-ivoire" style={{ transform: `translate(${position.x}px, ${position.y}px)` }} />
    </div>
  );
}

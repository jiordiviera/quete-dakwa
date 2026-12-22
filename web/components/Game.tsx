"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Dialogue } from "@/game/interact";

export default function Game() {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Chargement du quartier…");
  const [ready, setReady] = useState(false);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let cancelled = false;
    // Three.js n'est chargé que dans le navigateur, sur cette page
    import("@/game/engine").then(({ createGame }) => {
      if (cancelled || !container.current) return;
      dispose = createGame(container.current, {
        onProgress: (mb) => setStatus(`Chargement du quartier… ${mb.toFixed(1)} Mo`),
        onReady: () => setReady(true),
        onError: (message) => setStatus(`Erreur : ${message}`),
        onDialogue: setDialogue,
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
      <Link href="/" className="absolute top-3 left-3 rounded-md bg-asphalte/85 px-3 py-1.5 text-sm hover:bg-asphalte">
        Menu
      </Link>
      {!ready && (
        <p role="status" className="absolute inset-0 m-auto h-fit w-fit rounded-lg bg-asphalte/90 px-5 py-3">{status}</p>
      )}
      {dialogue && (
        <div aria-live="polite" className="absolute bottom-16 left-1/2 w-[min(520px,90vw)] -translate-x-1/2 rounded-xl border-l-4 border-taxi bg-asphalte/95 px-4 py-3">
          <p className="font-semibold text-taxi">{dialogue.speaker}</p>
          {dialogue.text && <p className="my-1">{dialogue.text}</p>}
          <p className="text-sm text-white/70">{dialogue.hint}</p>
        </div>
      )}
      <p className="absolute bottom-6 left-3 rounded-md bg-asphalte/85 px-3 py-1.5 text-xs">
        ZQSD ou flèches : marcher · Maj : courir · Glisser : caméra · E : parler · V : survoler
      </p>
      <p className="absolute right-2 bottom-1 text-xs text-asphalte">© les contributeurs d&apos;OpenStreetMap (ODbL)</p>
    </div>
  );
}

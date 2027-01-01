"use client";
/* eslint-disable @next/next/no-img-element -- export statique : images servies telles quelles. */

import Link from "next/link";
import { useEffect } from "react";
import { useTextes } from "@/components/jeu/contexte";
import { ecrire } from "@/lib/sauvegarde";
import Logo from "@/components/Logo";
import s from "./accueil.module.css";

const textes = {
  fr: {
    titre: "Deux cents francs en poche. Toute la ville devant toi.",
    intro: "Une aventure à pied, puis à moto, dans les rues d’Akwa, à Douala.",
    jouer: "Jouer",
    metiers: [["À pied", "Jour 1"], ["Benskin", "Dès le jour 2"], ["Taxi", "Pas encore jouable"]],
    alts: ["Le joueur, sac au dos, devant l’épicerie d’Alain", "Le joueur sur une moto rouge, devant la galerie rose", "Un taxi jaune dans l’avenue"],
    epicier: "Alain, épicier de la galerie",
    replique: "« Bonjour petit, tu cherches le travail ? »",
    choix: "Deux commandes attendent Célestin, au point relais. L’une est sûre, l’autre paie mieux. C’est toi qui choisis.",
    colis: "Colis ordinaire", fragile: "Commande fragile", jusqua: "jusqu’à",
    sansDepot: "Aucun dépôt.", depot: "Dépôt de 100 F, rendu si l’état reste à 60 % ou plus.",
    moto: "Ta moto, pavé après pavé",
    motoNote: "La moto coûte 180 000 F. Ici, un pavé vaut 300 F. Il en faut 600 pour arriver au bout de la rue.",
    paves: "600 pavés, un seul est posé", premier: "Le plus que tu peux mettre de côté le premier jour.",
    atouts: [
      ["Téléphone ou ordinateur", "Au doigt, au clavier ou à la manette. Le jeu s’ouvre dans ton navigateur."],
      ["En français, en anglais", "Alain, Junior, Jeanne et Célestin te parlent. Tout est écrit à l’écran."],
      ["Un vrai quartier", "Galeries, avenue et trottoirs d’Akwa, en 3D."],
    ],
  },
  en: {
    titre: "Two hundred francs in your pocket. The whole city ahead.",
    intro: "An adventure on foot, then by motorbike, through the streets of Akwa, Douala.",
    jouer: "Play",
    metiers: [["On foot", "Day 1"], ["Benskin", "From day 2"], ["Taxi", "Not playable yet"]],
    alts: ["The player, wearing a backpack, outside Alain’s grocery", "The player on a red motorbike by the pink arcade", "A yellow taxi on the avenue"],
    epicier: "Alain, grocer under the arcade",
    replique: "“Hello, young one, looking for work?”",
    choix: "Two orders are waiting for Célestin at the relay point. One is safe, the other pays better. Your call.",
    colis: "Standard parcel", fragile: "Fragile order", jusqua: "up to",
    sansDepot: "No deposit.", depot: "100 F deposit, returned if the condition stays at 60% or more.",
    moto: "Your motorbike, one paving stone at a time",
    motoNote: "The motorbike costs 180,000 F. Here, one stone is worth 300 F. You need 600 to reach the end of the street.",
    paves: "600 paving stones, only one is laid", premier: "The most you can put aside on the first day.",
    atouts: [
      ["Phone or computer", "Touch, keyboard or gamepad. The game opens in your browser."],
      ["In French and English", "Alain, Junior, Jeanne and Célestin talk to you. Everything is written on screen."],
      ["A real neighbourhood", "Akwa’s arcades, avenue and pavements, in 3D."],
    ],
  },
};

const icones = {
  tel: "M9 2.5h6a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-13a3 3 0 0 1 3-3ZM9.5 6h5v4h-5zM10 14h.01M14 14h.01M10 17.5h.01M14 17.5h.01",
  parler: "M4 20V11a8 8 0 0 1 16 0 7 7 0 0 1-7 7H8ZM9 11h6",
  lieu: "M5 21V10a7 7 0 0 1 14 0v11M9 13l3 3 3-3M12 16V8",
  fleche: "M5 12h14M13 6l6 6-6 6",
};

function Icone({ nom }: { nom: keyof typeof icones }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={icones[nom]} />
    </svg>
  );
}

function Produit({ fragile }: { fragile?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" width="64" height="64">
      {fragile ? (
        <><path d="M26 4h12v8H26z" fill="#292B2A" /><path d="M26 12h12v8c0 4 9 7 9 16v22H17V36c0-9 9-12 9-16Z" fill="#D5A06B" /><path d="M17 40h30v18H17z" fill="#C96E43" /></>
      ) : (
        <><rect x="6" y="18" width="52" height="40" rx="4" fill="#E8B92E" /><path d="M6 32h52" stroke="#292B2A" strokeWidth="3" /><path d="M26 18h12v14H26z" fill="#292B2A" /></>
      )}
    </svg>
  );
}

export default function Accueil() {
  const { t: commun, langue } = useTextes();
  const t = textes[langue];
  useEffect(() => { document.documentElement.lang = langue; }, [langue]);
  const images = ["galerie", "benskin", "cote"];

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <div className={s.langues} role="group" aria-label={commun.langue}>
          {(["fr", "en"] as const).map((l) => (
            <button key={l} type="button" aria-pressed={langue === l} onClick={() => ecrire({ langue: l })}>{l.toUpperCase()}</button>
          ))}
        </div>
        <div className={s.accroche}>
          <Logo className={s.logoHero} />
          <div><h1>{t.titre}</h1><p>{t.intro}</p></div>
          <div className={s.action}>
            <Link href="/jouer/" className={s.jouer}><Icone nom="fleche" />{t.jouer}</Link>
            <p>{commun.betaPoids}</p>
          </div>
        </div>
        <ul className={s.arches}>
          {t.metiers.map(([nom, quand], i) => (
            <li key={nom}>
              <div className={s.arche}><img src={`/accueil/${images[i]}.jpg`} alt={t.alts[i]} /></div>
              <div className={s.plaque}><b>{nom}</b><span>{quand}</span></div>
            </li>
          ))}
        </ul>
      </header>

      <section className={s.alain}>
        <div>
          <p className={s.surtitre}>{t.epicier}</p>
          <h2>{t.replique}</h2>
          <p>{t.choix}</p>
        </div>
        <ul className={s.offres}>
          <li><Produit /><b>{t.colis}</b><span>&nbsp;</span><strong>+350 F</strong><p>{t.sansDepot}</p></li>
          <li className={s.fragile}><Produit fragile /><b>{t.fragile}</b><span>{t.jusqua}</span><strong>+650 F</strong><p>{t.depot}</p></li>
        </ul>
      </section>

      <section className={s.moto}>
        <div className={s.motoTete}><h2>{t.moto}</h2><p>{t.motoNote}</p></div>
        <div className={s.chemin} role="img" aria-label={t.paves}>
          {Array.from({ length: 600 }, (_, i) => <i key={i} />)}
        </div>
        <p className={s.premier}><i aria-hidden="true" />{t.premier}</p>
      </section>

      <section className={s.atouts}>
        {t.atouts.map(([titre, texte], i) => (
          <div key={titre}>
            <span><Icone nom={(["tel", "parler", "lieu"] as const)[i]} /></span>
            <h3>{titre}</h3>
            <p>{texte}</p>
          </div>
        ))}
      </section>

      <footer className={s.pied}>
        <Logo className={s.logoPied} />
        <nav>
          <a href="/credits/">{commun.credits}</a>
          <span>{commun.beta}</span>
        </nav>
      </footer>
    </main>
  );
}

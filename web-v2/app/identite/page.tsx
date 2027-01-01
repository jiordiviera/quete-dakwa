import type { Metadata } from "next";
import Image from "next/image";
import Icon, { iconNames } from "@/components/Icon";

// Page témoin : à comparer à la planche de direction artistique.
export const metadata: Metadata = { title: "Identité — Quête d'Akwa", robots: { index: false } };

const couleurs = [
  ["Asphalte", "bg-asphalte text-white"],
  ["Jaune taxi", "bg-taxi text-asphalte"],
  ["Vert tropical", "bg-tropical text-white"],
  ["Terre cuite", "bg-terre text-asphalte text-l"],
  ["Sable", "bg-sable text-asphalte"],
  ["Sable pâle", "bg-sable-pale text-asphalte"],
  ["Ivoire", "bg-ivoire text-asphalte"],
];
const surfaces = [
  ["Fond", "bg-fond text-texte"],
  ["Fond 2", "bg-fond-2 text-texte-doux"],
  ["Marque", "bg-marque text-texte"],
];

function Titre({ children }: { children: string }) {
  return <h2 className="font-titre text-xl">{children}</h2>;
}

export default function Identite() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-12 p-6">
      <h1 className="font-titre text-xxl">Identité</h1>

      <section className="flex flex-col gap-4">
        <Titre>Logo, symbole, icône</Titre>
        <div className="flex flex-wrap items-center gap-4">
          <div className="rounded-panneau bg-tropical p-6"><Image src="/brand/logo.svg" alt="Logo sur fond sombre" width={300} height={165} /></div>
          <div className="rounded-panneau bg-white p-6"><Image src="/brand/logo.svg" alt="Logo sur fond clair" width={300} height={165} /></div>
          <div className="rounded-panneau bg-asphalte p-6 ring-1 ring-trait"><Image src="/brand/symbole-sombre.svg" alt="Symbole sombre" width={118} height={100} /></div>
          <div className="rounded-panneau bg-white p-6"><Image src="/brand/symbole-clair.svg" alt="Symbole clair" width={118} height={100} /></div>
          {[160, 64, 32].map((taille) => <Image key={taille} src="/icon.svg" alt={`Icône ${taille} px`} width={taille} height={taille} />)}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <Titre>Couleurs</Titre>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {couleurs.map(([nom, classes]) => <li key={nom} className={`flex h-24 items-end rounded-carte p-3 font-bold ${classes}`}>{nom}</li>)}
        </ul>
        {["jour", "nuit"].map((heure) => (
          <ul key={heure} data-heure={heure} className="grid grid-cols-3 gap-3">
            {surfaces.map(([nom, classes]) => <li key={nom} className={`flex h-20 items-end rounded-carte border border-trait p-3 ${classes}`}>{nom}, {heure}</li>)}
          </ul>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <Titre>Typographie</Titre>
        <p className="font-titre text-xxl">Panier livré</p>
        <p className="text-l">« Tu tombes bien. Ce panier doit être rue Joffre avant midi. »</p>
        <p>Barlow Medium, <strong>Barlow Bold</strong> : Solde 2 500 F · 420 m · Œ œ É è ç</p>
      </section>

      <section className="flex flex-col gap-4">
        <Titre>Iconographie</Titre>
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {iconNames.map((name) => (
            <li key={name} className="flex flex-col items-center gap-2 rounded-carte bg-fond-2 p-3 text-xs">
              <Icon name={name} />
              {name}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

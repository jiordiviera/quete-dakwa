/* eslint-disable @next/next/no-img-element -- export statique : images servies telles quelles. */
import { useTextes } from "@/components/jeu/contexte";
import s from "./exemple.module.css";

// The game explained by one real errand: day one, regular parcel (200 F in pocket, paid 350 F).
export default function Exemple({ className = "" }: { className?: string }) {
  const { t } = useTextes();
  const e = t.exemple;
  return (
    <section className={`${s.exemple} ${className}`} aria-label={e.titre}>
      <h2>{e.titre}</h2>
      <blockquote><p>{e.replique}</p><cite>{e.qui}</cite></blockquote>
      <ol>
        {e.etapes.map(([nom, detail], i) => (
          <li key={nom}>
            <img src={`/accueil/exemple-${i + 1}.jpg`} alt="" width={330} height={440} />
            <b>{i + 1}. {nom}</b>
            <span>{detail}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

import { type ReactNode, useState } from "react";
import { useJeu, useTextes } from "@/components/jeu/contexte";
import Panneau from "@/components/Panneau";
import { agir } from "@/lib/magasin";
import { OFFERS, type Produit } from "@/lib/noyau/day-one-state.js";
import s from "./plateau.module.css";

/** La petite table : on prépare exactement le bon, le noyau vérifie. */
export default function Plateau({ onFini, onRetour }: { onFini: () => void; onRetour: () => void }) {
  const { t, f } = useTextes();
  const { etat, echec } = useJeu();
  const [message, setMessage] = useState("");
  if (!etat.order) return null;
  const bon = Object.entries(OFFERS[etat.order].recipe) as [Produit, number][];

  const changer = (product: Produit, delta: 1 | -1) => setMessage(agir({ type: "pack-item", product, delta }) ? "" : t.placeRefusee);

  const total = Object.values(etat.packed).reduce((x, y) => x + y, 0);

  return (
    <Panneau galerie={s.plateau} titre={t.preparer} onFermer={onRetour} pied={<>
      <button type="button" className={s.retour} onClick={onRetour}>{t.retour}</button>
      <button type="button" className={s.fermer} onClick={() => (agir({ type: "pack-confirm" }) ? onFini() : setMessage(t.bonFaux))}>{t.fermerColis}</button>
    </>}>
      <div className={s.bon}>
        <p>{t.bon}</p>
        <b>{etat.order === "safe" ? t.ordinaire : t.fragile}</b>
        <ul>{bon.filter(([, n]) => n).map(([k, n]) => <li key={k}><Dessin produit={k} />{t.produits[k]}<strong>×{n}</strong></li>)}</ul>
        <p className={s.paie}>+{f(OFFERS[etat.order].pay)}</p>
      </div>
      <div className={s.table}>
        <p className={s.compte} aria-hidden="true">{total} / 5</p>
        <ul className={s.articles}>
          {bon.map(([k], i) => (
            <li key={k}>
              <Dessin produit={k} />
              <b>{t.produits[k]}</b>
              <div>
                <button type="button" aria-label={`${t.retirer} ${t.produits[k]}`} onClick={() => changer(k, -1)}>−</button>
                <span aria-live="polite">{etat.packed[k]}</span>
                <button type="button" data-premier={i === 0 || undefined} aria-label={`${t.ajouter} ${t.produits[k]}`} onClick={() => changer(k, 1)}>+</button>
              </div>
            </li>
          ))}
        </ul>
        <p role="status" className={s.message}>{echec ? t.echec : message}</p>
      </div>
    </Panneau>
  );
}

const dessins: Record<Produit, ReactNode> = {
  eau: <><path d="M24 6h16v8H24z" fill="#292B2A" /><path d="M14 58V32a18 18 0 0 1 36 0v26Z" fill="#9F522E" /><path d="M14 36h36v12H14z" fill="#FFF1D8" /></>,
  savon: <><rect x="6" y="26" width="52" height="30" rx="8" fill="#E8B92E" /><rect x="16" y="35" width="32" height="12" rx="6" fill="#FFF1D8" /></>,
  biscuit: <><path d="M12 58V26a20 20 0 0 1 40 0v32Z" fill="#C96E43" /><path d="M12 42h40v8H12z" fill="#FFF1D8" /><circle cx="32" cy="27" r="9" fill="#D5A06B" /></>,
  jus: <><path d="M26 4h12v8H26z" fill="#292B2A" /><path d="M26 12h12v8c0 4 9 7 9 16v22H17V36c0-9 9-12 9-16Z" fill="#D5A06B" /><path d="M17 40h30v18H17z" fill="#C96E43" /></>,
};

function Dessin({ produit }: { produit: Produit }) {
  return <svg aria-hidden="true" viewBox="0 0 64 64">{dessins[produit]}</svg>;
}

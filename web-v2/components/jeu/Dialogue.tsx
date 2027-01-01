import { useTextes } from "@/components/jeu/contexte";
import Touche from "@/components/Touche";
import { useActions } from "@/components/useCommandes";
import { polices } from "@/app/polices";
import s from "./dialogue.module.css";

export type Choix = { nom: string; detail?: string; agir: () => void; bloque?: boolean };

/** Une réplique et ses réponses ; « Pas maintenant » rend la main. */
export default function Dialogue({ qui, role, replique, choix, message, onRefuser }: { qui: string; role: string; replique: string; choix: Choix[]; message?: string; onRefuser: () => void }) {
  const { t } = useTextes();
  useActions((a) => { if (a === "retour") onRefuser(); else return false; });
  const premier = choix.findIndex((c) => !c.bloque);
  return (
    <div className={`${polices} ${s.fond}`}>
      <section className={s.bande}>
        <div className={s.parole}>
          <p className={s.qui}><b>{qui}</b><span>{role}</span></p>
          <p aria-live="polite" className={s.replique}>« {replique} »</p>
          <button type="button" className={s.refuser} onClick={onRefuser}>{t.pasMaintenant} <Touche action="retour" /></button>
          <p role="status" className={s.message}>{message}</p>
        </div>
        <div className={s.choix} data-nombre={choix.length}>
          {choix.map((c, i) => (
            <button key={c.nom} type="button" autoFocus={i === premier} disabled={c.bloque} className={s.porte} onClick={c.agir}>
              <b>{c.nom}</b>{c.detail && <span>{c.detail}</span>}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

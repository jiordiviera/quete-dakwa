import { useTextes, useJeu } from "@/components/jeu/contexte";
import Dialogue, { type Choix } from "@/components/jeu/Dialogue";
import Plateau from "@/components/jeu/Plateau";
import { agir, apercu } from "@/lib/magasin";
import { OFFERS } from "@/lib/noyau/day-one-state.js";

/** La scène de l'étape en cours. Aucun montant n'est calculé ici : ils sortent du noyau. */
export default function Journee({ onRetour, onBilan }: { onRetour: () => void; onBilan: () => void }) {
  const { t, f } = useTextes();
  const { etat, echec } = useJeu();
  const puis = (evenement: Parameters<typeof agir>[0], ensuite = onRetour) => () => { if (agir(evenement)) ensuite(); };
  const dire = (qui: string, role: string, replique: string, choix: Choix[]) =>
    <Dialogue key={etat.stage} qui={qui} role={role} replique={replique} choix={choix} message={echec ? t.echec : undefined} onRefuser={onRetour} />;

  switch (etat.stage) {
    case 0:
      return dire(t.alain, t.epicier, t.offre, (["safe", "fragile"] as const).map((order) => {
        const { pay, deposit } = OFFERS[order];
        const bloque = etat.cash < deposit;
        return {
          nom: `${order === "safe" ? t.ordinaire : t.fragile} · ${deposit ? `${t.jusqua} ` : ""}+${f(pay)}`,
          detail: bloque ? t.depotTropCher : deposit ? `${t.depot} ${f(deposit)}, ${t.rembourse}` : t.sansDepot,
          agir: puis({ type: "offer", order }), bloque,
        };
      }));
    case 1:
      return <Plateau onFini={onRetour} onRetour={onRetour} />;
    case 2: {
      const oui = apercu(etat, { type: "help-choice", help: true });
      const achete = apercu(oui, { type: "water-buy" });
      const rendu = apercu(achete, { type: "water-give" });
      return dire(t.junior, t.passagere, t.demande, [
        { nom: t.aider, detail: `${t.avance} ${f(etat.cash - achete.cash)}, ${t.elleRend} ${f(rendu.cash - achete.cash)}, ${t.reputationPlus}. ${t.detour}`, agir: puis({ type: "help-choice", help: true }), bloque: achete === oui },
        { nom: t.continuerLivraison, detail: t.sansDetour, agir: puis({ type: "help-choice", help: false }) },
      ]);
    }
    case 3:
      return dire(t.jeanne, t.vendeuse, t.voilaEau, [{ nom: `${t.acheterEau} · −${f(etat.cash - apercu(etat, { type: "water-buy" }).cash)}`, agir: puis({ type: "water-buy" }) }]);
    case 4:
      return dire(t.junior, t.passagere, t.mercieau, [{ nom: `${t.donnerEau} · +${f(apercu(etat, { type: "water-give" }).cash - etat.cash)}`, detail: t.reputationPlus, agir: puis({ type: "water-give" }) }]);
    case 5:
      return dire(t.celestin, t.relais, etat.order === "fragile" && etat.condition < 60 ? t.abime : t.cestAlain, [{ nom: t.prendreRecu, agir: puis({ type: "deliver" }) }]);
    case 6: {
      const garde = apercu(etat, { type: "settle", save: false });
      const epargne = apercu(etat, { type: "settle", save: true });
      const rendu = garde.cash - etat.cash - garde.deliveryEarned;
      const depot = rendu ? `, + ${f(rendu)} ${t.depotRendu}` : etat.deposit ? `, ${t.depotPerdu}` : "";
      const intact = garde.reputation > etat.reputation;
      return dire(t.alain, t.epicier, `${intact ? t.bienJoue : t.colisAbime} ${t.reglement} : ${f(garde.deliveryEarned)}${depot}.`, [
        { nom: `${t.economiser} ${f(epargne.savings - etat.savings)}`, detail: `${t.especesApres} : ${f(epargne.cash)}`, agir: puis({ type: "settle", save: true }, onBilan) },
        { nom: t.garder, detail: `${t.especesApres} : ${f(garde.cash)}`, agir: puis({ type: "settle", save: false }, onBilan) },
      ]);
    }
    default:
      return null;
  }
}

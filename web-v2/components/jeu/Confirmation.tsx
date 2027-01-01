import Bouton from "@/components/Bouton";
import { useTextes } from "@/components/jeu/contexte";
import Panneau from "@/components/Panneau";

export default function Confirmation({ onOui, onNon }: { onOui: () => void; onNon: () => void }) {
  const { t } = useTextes();
  return (
    <Panneau titre={t.recommencerTitre} onFermer={onNon} pied={<>
      <Bouton variante="secondaire" onClick={onOui}>{t.effacer}</Bouton>
      <Bouton data-premier onClick={onNon}>{t.conserver}</Bouton>
    </>}>
      <p>{t.recommencerTexte}</p>
    </Panneau>
  );
}

import { type ChangeEvent, type KeyboardEvent, useState } from "react";
import Bouton from "@/components/Bouton";
import Consentement from "@/components/jeu/Consentement";
import { useJeu, useSauvegarde, useTextes } from "@/components/jeu/contexte";
import Panneau from "@/components/Panneau";
import { useEntree } from "@/components/useCommandes";
import { actionDeTouche, nomTouche } from "@/lib/input";
import { toucheAutorisee } from "@/lib/touches";
import { ecrire, type Reglages } from "@/lib/sauvegarde";
import { exporter, importer } from "@/lib/magasin";
import { MAX_FICHIER_SAUVEGARDE } from "@/lib/fichier-sauvegarde";

const ligne = "flex min-h-tap items-center justify-between gap-4";
const coche = "size-6 accent-tropical-clair";

function telecharger(): boolean {
  const texte = exporter();
  if (texte === null) return false;
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(new Blob([texte], { type: "application/json" }));
  lien.download = "quete-dakwa-sauvegarde.json";
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 0);
  return true;
}

export default function Pause({ titre, onReprendre, onQuitter }: { titre: string; onReprendre: () => void; onQuitter?: () => void }) {
  const { t, langue } = useTextes();
  const { reglages } = useSauvegarde();
  const { enCours } = useJeu();
  const entree = useEntree();
  const [onglet, setOnglet] = useState<"jeu" | "son" | "commandes">("jeu");
  const [message, setMessage] = useState("");
  const [attente, setAttente] = useState<keyof Reglages["touches"] | null>(null);
  const regler = (suite: Partial<Reglages>) => ecrire({ reglages: { ...reglages, ...suite } });

  async function charger(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    if (!fichier) return;
    if (enCours && !window.confirm(t.confirmerImport)) { e.target.value = ""; return; }
    let lue = false;
    try { lue = fichier.size <= MAX_FICHIER_SAUVEGARDE && importer(await fichier.text()); } catch { /* lecture du fichier refusée */ }
    e.target.value = "";
    if (lue) { window.location.reload(); return; }
    setMessage(t.refusee);
  }

  function capter(e: KeyboardEvent) {
    if (!attente) return;
    if (e.key === "Tab") return;
    e.preventDefault();
    const touche = e.key.toLowerCase();
    const occupee = actionDeTouche(touche);
    if (touche !== "escape" && (!toucheAutorisee(touche) || (occupee && occupee !== attente))) return setMessage(t.prise);
    if (touche !== "escape") regler({ touches: { ...reglages.touches, [attente]: touche } });
    setMessage("");
    setAttente(null);
  }

  const noms = { ok: t.toucheOk, pause: t.touchePause, sac: t.toucheSac, tel: t.toucheTel };

  return (
    <Panneau titre={titre} onFermer={onReprendre} pied={<>
      {onQuitter && <Bouton variante="secondaire" onClick={onQuitter}>{t.quitter}</Bouton>}
      <Bouton data-premier onClick={onReprendre}>{t.reprendre}</Bouton>
    </>}>
      <div role="tablist" className="flex gap-2 border-b border-trait">
        {(["jeu", "son", "commandes"] as const).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={onglet === id} onClick={() => { setOnglet(id); setMessage(""); setAttente(null); }}
            className="min-h-tap cursor-pointer border-b-4 border-transparent px-4 font-bold aria-selected:border-taxi">{t[id]}</button>
        ))}
      </div>
      {onglet === "jeu" && <>
        <label className={ligne}>{t.langue}
          <select value={langue} onChange={(e) => ecrire({ langue: e.target.value === "en" ? "en" : "fr" })} className="min-h-tap rounded-carte border border-trait bg-fond-2 px-3">
            <option value="fr">Français</option><option value="en">English</option>
          </select>
        </label>
        <label className={ligne}>{t.nuit}<input type="checkbox" checked={reglages.nuit} onChange={(e) => regler({ nuit: e.target.checked })} className={coche} /></label>
        <label className={ligne}>{t.conseils}<input type="checkbox" checked={reglages.conseils} onChange={(e) => regler({ conseils: e.target.checked })} className={coche} /></label>
        <Consentement />
        <div className="flex flex-wrap gap-3">
          <Bouton variante="secondaire" onClick={() => { if (!telecharger()) setMessage(t.refusee); }}>{t.exporter}</Bouton>
          <label className="inline-flex min-h-tap cursor-pointer items-center rounded-carte border-2 border-current px-6 font-bold has-focus-visible:outline-3 has-focus-visible:outline-white">
            {t.importer}<input type="file" accept="application/json,.json" onChange={charger} className="sr-only" />
          </label>
        </div>
      </>}
      {onglet === "son" && <>
        {(["musique", "ambiance", "voix"] as const).map((id) => (
          <label key={id} className={ligne}>{t[id]}<input type="range" min={0} max={100} step={10} value={reglages[id]} onChange={(e) => regler({ [id]: Number(e.target.value) })} className="accent-taxi" /></label>
        ))}
        <label className={ligne}>{t.muet}<input type="checkbox" checked={reglages.muet} onChange={(e) => regler({ muet: e.target.checked })} className={coche} /></label>
        <p className="text-s text-texte-doux">{t.sonAbsent}</p>
      </>}
      {onglet === "commandes" && <>
        {entree === "clavier" && (Object.keys(noms) as (keyof typeof noms)[]).map((id) => (
          <div key={id} className={ligne}>{noms[id]}
            <Bouton variante="secondaire" className="min-w-40" aria-label={`${noms[id]} : ${nomTouche(reglages.touches[id])}`} onClick={() => { setAttente(id); setMessage(""); }} onKeyDown={capter} onBlur={() => setAttente(null)}>
              {attente === id ? t.appuie : nomTouche(reglages.touches[id])}
            </Bouton>
          </div>
        ))}
        <p className="text-s text-texte-doux">{t.manetteFixe}</p>
      </>}
      <p role="status" className="text-s">{message}</p>
    </Panneau>
  );
}

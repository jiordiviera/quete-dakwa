// Jeu statique : aucun code serveur. Le dossier out/ est passé à `cf deploy ./out`.
// Le dynamique (classement, comptes) ira dans un Worker d'API séparé.
export default {
  worker: {
    name: "quete-dakwa",
    compatibilityDate: "2026-12-01",
    domains: ["akwa.jiordiviera.me"],
    workersDev: true,
  },
};

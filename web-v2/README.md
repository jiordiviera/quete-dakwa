# Quête d’Akwa V2 — aperçu local reproductible

La reconstruction V2 vit dans `web-v2/`; la V1 reste dans `../web/` et utilise seule le workflow de déploiement existant. Ce checkout prépare un **aperçu non publiable**, pas une migration de production. Aucun compte n’est nécessaire pour jouer. Les ressources d’artiste et les fichiers sources privés ne sont pas inclus.

## Vérification manuelle (aucun déploiement)

Versions utilisées sur le PC de développement : Node 26.15.1 et pnpm 12.30.1 (voir `packageManager` et le lockfile). Depuis `web-v2/` :

```bash
pnpm install --frozen-lockfile
pnpm check:preview-assets
pnpm typecheck
pnpm lint
pnpm test
pnpm build          # out/ : aperçu nettoyé, sans pistes dont la redistribution Git n’est pas autorisée
```

Les 13 scans JPEG PBR externes ont été optimisés sans réencoder les coefficients DCT (jpegtran -copy all -optimize -progressive, libjpeg-turbo 3.1.4.1): dimensions, ICC, orientation et pixels RGBA du navigateur restent exacts. La dérivation et les SHA des originaux sont documentées dans le manifeste; les fichiers calculés sont versionnés, JPEGtran ne fait pas partie du build. Les modèles/textures publics sont préexportés, les morceaux du bloc sont vérifiés par SHA-256 et la scène démarre sans Blender, sans réseau vers une bibliothèque 3D, sans Colab et sans accès à des références privées. Le dossier `out/` n’est pas à versionner ni déployer. Le finaliseur y génère des copies gzip fingerprintées des modèles et du ciel uniquement quand elles économisent au moins 5 % ; chaque copie restitue octet pour octet le fichier approuvé et conserve l’original en secours. Aucun doublon gzip n’est versionné. Le scan asphalt externe n’est chargé que si le matériau Bitume granulaire du bloc est absent ; le même matériau est conservé dans la scène normale. Avec un navigateur compatible, le chargement froid mesuré sur le PC est d’environ 120 Mo (contre environ 140 Mo sans compression), sans prétendre à une vitesse réseau mobile. Les limites de la V2 (modèles et graphisme provisoires, compatibilité mobile, optimisation complète) restent à valider.

`pnpm dev` ou `pnpm build:local-preview` autorise les auditions locales qui sont déjà présentes, si leurs octets correspondent au manifeste. Elles ne sont jamais destinées à être redistribuées. Sur un checkout neuf sans ces fichiers, l’introduction utilise les sous-titres et l’horloge du prologue, avec ambiance CC0 conservée. Les dialogues gardent leur texte. L’aperçu signale les omissions audio dans son interface. `media-availability.json` est généré par le préflight, pas versionné.

`pnpm build:release` est un **contrôle local de publication**, pas une commande de déploiement. Il échoue tant que les droits, pièces et métadonnées audio requises ne sont pas tous validés. Le finaliseur appelle encore `verifyAudioRelease` sans contournement. Ne pas modifier le manifeste d’approbation pour rendre un test vert ; vérifier les droits et n’inscrire que des références de vérification non sensibles. Le noindex de prévisualisation est maintenu (métadonnées et `_headers`), sans nouveau domaine ni canonical de production. Le lien V1 apparaît en aperçu externe à la prod ; sur le domaine de production il est masqué pour éviter une boucle. La route d’archive V1 et le canonical V2 ne sont à définir qu’après décision explicite de migration.

## Ressources et licences

`public/credits/index.html` contient les crédits publics; `scripts/preview-asset-manifest.json` identifie les fichiers actifs, leurs tailles, SHA-256 et provenance. `scripts/audio-release-manifest.json` constitue le garde-fou de redistribution audio. La liste Git est volontairement restrictive : pas de fichiers de travail, sources de modèles, références artistiques, captures, fichiers de provenance bruts, sessions, tokens, identifiants de générations, prises en attente de droits, gros doublon du bloc, caches ni artefacts de debug. Les vieux passants non utilisés et transcoder KTX2/Basis expérimental (inactif, licences additionnelles à conserver pour un usage futur) restent exclus. Toute nouvelle ressource publique exige revue de licence et mise à jour de la liste/l’inventaire. La liste `repositoryAudio` est une autorisation distincte pour redistribution Git ; une piste validée pour le jeu peut rester privée et doit alors être fournie séparément au build de release, jamais via le dépôt. Les versions Three.js et meshoptimizer actives embarquent leurs notices MIT; les données CC0 et CC BY restent soumises à leurs crédits respectifs, pas à la licence du code.

## Architecture

La racine `/` utilise les noyaux `lib/noyau/` via `lib/partie.ts` et `lib/magasin.ts` ; interface FR/EN. La rue 3D de `public/street-preview/` raccordée à `Decor.tsx` simule déplacements, obstacles, circulation, objets et ambiance sonore. Le moteur lit l’état React et ne sauvegarde pas sa propre copie de la partie. Les journées progressent et les courses, la location et les réparations sont testables ; sauvegarde locale. La V2 n’est pas encore publiable.

Jetons dans `app/globals.css`, polices OFL dans `app/fonts/`, logo et symbole dans `public/brand/`, icône `app/icon.svg`. Pages témoins : `/identite/` et `/commandes/` (noindex). Les commandes clavier, manette et tactiles utilisent les composants `Commandes`, `Bouton`, `Panneau`, `Touche`, `Stick` et les actions partagées.

Les enregistrements vocaux, droits des voix et ressources tierces ne relèvent pas de la licence MIT du code. Les voix autorisées uniquement pour leur lecture intégrée restent exclues de Git, y compris si la liste des autres assets évolue. Voir `public/credits/VOICE-ASSETS-NOTICE.txt`. Les modèles, fichiers bruts, identifiants fournisseur et justificatifs de compte ne doivent pas être publiés. Les deux musiques originales avec samples FluidR3Mono GM accompagnent la notice complète `public/credits/FluidR3Mono-GM-MIT-NOTICE.txt`.

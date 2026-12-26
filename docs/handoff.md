# Passation (22/12/2026)
## Fait
- Pipeline OSM → Blender ; build complet avec les nouveaux personnages ; rendus dans `renders/previews/`.
- GLB `blender/exports/AKWA_PREVIEW.glb` (21 Mo, Draco) : 0 erreur, 19 avertissements (tangentes générées), contenu Draco non vérifié.
- Catalogue `blender/assets/catalog.json` (70 assets hors personnages), 7 tests (`python3 -m unittest discover -s tests`), docs, 25 sons lancés chez ElevenLabs.
## Reste
1. Affichage optimisé dans `tools/viewer/optimize.js` (BatchedMesh, niveaux de détail personnages/véhicules) : 1024x768 sur Iris Xe, 79→12 ms (ensemble) et 57→11 ms (rue), 71 appels. Reste : mesurer en mouvement et sur mobile, cuire les niveaux de détail à l'export.
2. `?opt=0` affiche le GLB sans optimisation pour comparer.
   Marche à la 3e personne (`tools/viewer/walk.js`) : V marcher/survoler, ZQSD ou flèches, Maj courir. Collisions bâtiments et murs seulement ; Marche animée sans squelette par nuanceur (`crowd.js`) : joueur et 160 passants en aller-retour (dessinés à moins de 90 m, coût ~4 ms). Pas d'évitement entre personnes. Fluidité à remesurer : la même vue est passée de 11 à 36 ms dans le volet, même foule masquée (cause inconnue). Exige `data/processed/akwa_local.json`.
3. Personnages : air de famille, poses fixes, pas d'enfants ; les ajouter au catalogue.
4. Télécharger les MP3 (demander avant), les écouter, compléter les métadonnées.
## À savoir
MPFB : installation refusée par le mode auto, ne pas contourner. Rien de commité ; aucun commit sans demande, sans attribution IA.

## Squelettes et dépôt (22/12, fin de matinée)
- 6 personnages squelettés (`blender/scripts/build_characters.py`, `blender/generators/rig.py`), clips idle/walk/run, poses vérifiées en rendu et dans la page (`tools/viewer/personnages.html`). Robes et pagnes : foulée réduite, jambes parfois visibles en course.
- Fluidité non mesurée de façon fiable (charge machine 34 au moment des mesures). À refaire machine au calme.
- Dépôt public : https://github.com/jiordiviera/quete-dakwa (branche main, pas de licence choisie).

## Interaction (22/12)
- `tools/viewer/interact.js` : 5 personnes à aborder près du départ (touche E), sous-titres, voix, fond sonore de circulation. Rôles et emplacements ARTISTIC.
- 25 MP3 dans `audio/{dialogue,sfx,ambience}` (catalogue complété). Aucun écouté : faire valider les voix et expressions par une personne de Douala.
- Reste : réponses du joueur, première mission (benskin), ambiances et klaxons pas encore joués sauf `sfx_traffic_01`.

## Performances (22/12)
- `optimize.js` : objets hors champ non dessinés, détail complet jusqu'à 14 m, allégé jusqu'à 45 m, petit décor masqué au-delà de 90 m.
- Vue rue : 4,0 M -> 1,3 M de triangles. Images/s mesurées entre 6 et 32 selon la charge (load ~28) : à remesurer machine au calme.
- Restant : les personnages fixes forment l'essentiel du coût. Piste : générer de vrais niveaux de détail dans Blender (`people.py`) au lieu de simplifier dans le navigateur ; rendu à résolution réduite si le GPU sature.

## Application (22/12)
- `web/` : Next.js 16, TypeScript, Tailwind 4, Three.js. `pnpm dev` dans `web/`. Écran titre, `/jouer`, dialogues en React, position sauvegardée dans le navigateur.
- `web/game/` est le portage de `tools/viewer/` (qui reste comme banc d'essai ; à supprimer quand l'application suffit, pour ne pas maintenir deux copies).
- Reste : première mission (benskin), réponses du joueur, argent ; déploiement (les fichiers de `public/assets` ne sont pas versionnés).
- Personnages allégés à la génération (`people_detail` 0.45 dans `config/akwa.json`, 1 pour les gros plans et les squelettes) : GLB 21,2 -> 19,2 Mo, 11,3 -> 7,1 M de triangles au total. Vue rue dans le navigateur inchangée (~1,3 M, médiane 17 images/s, charge 7) : le reste du coût est le niveau lointain, limité par la simplification côté navigateur.
- Les planches `tools/asset_sheet.py` dépassent 9 min sur machine chargée : lancer en arrière-plan.
- Silhouettes lointaines (`blender/scripts/build_lod.py`, ~20 s, après `build_akwa.py`) : 418 k -> 48 k triangles, `AKWA_LOD.glb`, utilisées au-delà de 45 m par `web/` (pas par `tools/viewer`). Vue rue 1,31 -> 1,17 M de triangles. `/jouer?stats` affiche images/s dans le titre.
- Circulation (`web/game/traffic.ts`) : 357 véhicules suivent leur rue, gardent leur distance, s'arrêtent et klaxonnent devant le joueur. Pas de priorité aux carrefours ; les véhicules ne bloquent pas le joueur ; en sens unique, retour au début de la rue.
- Fluidité : les 8 à 9 images/s relevées étaient un artefact (volet du navigateur masqué : ~10 images/s même sans rien dessiner). Image complète en vue rue : 16 ms (mise à jour + rendu + synchro GPU, charge 5), dont circulation 2,5 ms. À confirmer dans un onglet visible avec `/jouer?stats`.
- Identité (`web/components/Logo.tsx`, `app/icon.svg`) : logo original (AKWA en tracés, QUÊTE D' en Baloo 2). Polices Nunito et Baloo 2 via `next/font`. Accueil animé (rendu `public/img/akwa-rue.jpg`, copie de AKWA_STREET) et écran de chargement avec progression (`LoadingScreen.tsx`). Commandes tactiles (`TouchControls.tsx`) : joystick, bouton parler et survol ; non essayées sur un vrai téléphone.
- Première mission (`web/game/mission.ts`) : commande de la vendeuse de plantain, à livrer au client (≈ 80 m) à pied ou en benskin (300 F, ou 250 en négociant ; écran de trajet puis arrivée directe), 1 500 F à la remise. Argent et étape dans `localStorage` (`quete-dakwa:mission`), remis à zéro par « Nouvelle partie ». Répliques de mission : voix `dlg_mis_01` à `12` (Aissatou, Ali, Steve), validées à l'écoute.

## Déploiement (23/12/2026)
En ligne : https://akwa.jiordiviera.me, servi par Cloudflare (Worker `quete-dakwa`, voir plus bas).
L'ancien hébergement VPS (PM2 `quete-dakwa`, `deploy/deploy.sh`) tourne encore mais ne reçoit plus le
domaine ; `src/` y a été partiellement mis à jour le 23/12 sans reconstruction. Retour arrière :
retirer la route de domaine personnalisé de `web/wrangler.jsonc`, détacher le domaine du Worker, recréer
l'enregistrement A `akwa` vers l'IP du VPS (sans proxy). Non vérifié : vrai téléphone.

## Journée de benskineur (22/12/2026)
`/jouer?mode=benskin` (`web/game/benskin.ts`) : conduite, 3 clients, négociation, confort et pourboire,
essence, versement du soir, bilan et jour suivant (localStorage `quete-dakwa:benskin`). Réglages en tête
du fichier (durée, versement, essence, vitesse). Testé au navigateur en déplaçant la moto par un repère
temporaire. Non vérifié : plaisir de conduite au clavier et au doigt, équilibre des prix.
Nids-de-poule (23/12, `web/game/potholes.ts`) : positions à graine fixe, secousse et perte de confort
au-dessus de 3,5 m/s. Testés en déplaçant la moto ; non déployés.
Suite demandée : police et sens uniques comme au Cameroun (tickets 2 et 13).
Pas encore : habitués et leurs histoires, voix, passager visible sur la moto, collisions avec piétons
et véhicules garés.

## Concours Chroma Awards (clôture 8 janvier 2027, 8 h 45 Paris)
- Langues : `web/game/lang.ts` (textes en paires `t(fr, en)`, sous-titres des voix).
- Livrables hors git dans `renders/chroma/` : vidéo, miniature, ZIP, liste des noms réels (`marques.md`).
- Le ZIP contient un export statique (`output: 'export'`, sans `cacheComponents`, `trailingSlash`), configuration non versionnée.
- Noms de commerces et de bâtiments inventés (ARTISTIC, `config/noms_inventes.json`, appliqué par `tools/process_osm.py`), demandé pour le concours. Cela fait exception à la règle « ne pas inventer de nom » : ils ne sont jamais présentés comme réels.
- En attente : accord pour déployer (anglais et noms inventés).

## Déploiement Cloudflare
- `cd web && pnpm run deploy:cf` : construction statique (`STATIC_EXPORT=1`, dossier `out/`) puis `wrangler deploy`, Worker `quete-dakwa` (adresse workers.dev). En ligne : https://quete-dakwa.jiordikengne.workers.dev (compte personnel : `CLOUDFLARE_ACCOUNT_ID` à donner, deux comptes disponibles).
- La même commande met à jour akwa.jiordiviera.me (`routes` dans `web/wrangler.jsonc`) et l'adresse workers.dev (`workers_dev: true`).
- Automatique : `.github/workflows/ci.yml` vérifie chaque pull request et déploie quand `main` change, si les
  secrets `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` sont dans l'environnement GitHub `deployment`.
- Travail en pull request (voir `CONTRIBUTING.md`), pas de commit direct sur `main`.
- Le même Worker collecte les statistiques de jeu facultatives via /api/analytics (voir web/README.md). Les futurs comptes/classements pourront utiliser un Worker séparé.

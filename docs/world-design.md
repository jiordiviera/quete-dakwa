# Conception du monde
Zone : carré de 500 m centré sur 4.0510 N, 9.6960 E. Axe majeur : Boulevard de la Liberté (double sens en deux chaussées à sens unique, terre-plein central). Axes secondaires : Rue Castelnau, Rue Joffre, Avenue King Akwa, Rue Boué de Lapeyrère, Rue Ernest Betote, Rue Sylvani.
## Couches de la scène
`AKWA_CITY_STATIC` (sols, routes, bâtiments) · `AKWA_CONTEXT` (pourtour simplifié) · `AKWA_VEHICLES` · `AKWA_PROPS` · `AKWA_VEGETATION` · `AKWA_CHARACTERS_PROXY` · `AKWA_SIGNS` · `AKWA_INTERACTIVE` · `AKWA_ASSET_LIBRARY` (modèles sources, masqués).
## Préparation gameplay
`game/assets/akwa_navdata.json` : graphe routier (nœuds, tronçons, sens, largeurs), places de stationnement, stations moto-taxi, zones de chargement taxi, événements (embouteillage, travaux, panne, dispute), points d'inondation (flaques), emplacements de personnages. Repères aussi présents comme objets vides (`NAV_*`, `ANCHOR_*`, `EVENT_*`) dans le GLB.
Circulation à droite. Aucune IA de trafic n'est développée.

# Collisions et conduite dans Akwa

La régression initiale plaçait le personnage au milieu d'une voiture stationnée après trois secondes de marche (`z ≈ −4,50 m` dans le test). La même commande s'arrête désormais devant le pare-chocs à `z ≈ −1,40 m`, puis permet de reculer. Le scénario Playwright utilise un taxi stationné du quartier et passe par `/jouer/` avec le clavier sur ordinateur et le joystick tactile sur Pixel 7 émulé.

## Comportement

- La marche et la moto partagent la résolution au sol. Les véhicules utilisent les dimensions locales et le pivot de leur modèle, avec son orientation en jeu. La moto du joueur est représentée par trois disques, de la roue arrière à la roue avant. Les comptoirs et accessoires solides du décor, les troncs, les poteaux, les passants animés, les interlocuteurs et les clients attendant une course occupent aussi de l'espace. Les points de placement des missions et les parcours des passants continuent d'utiliser les collisions statiques existantes.
- Une grille de cellules de 8 m indexe les volumes fixes au chargement et les volumes mobiles à chaque mise à jour. La résolution traite les candidats locaux le long du déplacement, par pas relatifs d'au plus 12 cm. Elle conserve le glissement latéral et l'ordre des contacts à état, commandes et pas de temps identiques. Une réapparition de véhicule à l'autre bout d'une voie ne balaie pas la rue.
- Un recouvrement cherche une position libre à proximité, sans franchir les murs. Quand deux véhicules s'opposent et qu'une commande reste bloquée pendant environ 0,6 s, la recherche peut franchir les deux volumes qui serrent le joueur, jusqu'à 8 m. Ce dégagement ne crédite aucune distance de mission, ne consomme pas d'essence et ne coûte pas de confort. Un contact ordinaire ralentit le joueur. Sur la moto, un choc franc déclenche une courte secousse et peut retirer jusqu'à 7 points de confort par impact, avec 1,5 s de délai entre deux retours.
- Les rampes s'intègrent en secondes, y compris au moment d'atteindre la vitesse cible. La marche plafonne à 1,5 m/s, la course à 4,5 m/s et la moto à 11 m/s, avec roue libre, frein séparé et marche arrière à 1,5 m/s. Le clavier et le tactile utilisent les mêmes rampes. Tenir le joystick vers le bas freine puis recule. Les tests à 20, 30, 60 et 144 images/s vérifient les distances en ligne droite, ainsi que l'arrêt et l'inversion.

## Mesures et limites

Dans un essai synthétique Node local, une grille avec 800 corps fixes et 520 mobiles a présenté 4 candidats par déplacement en médiane et 9 au 95e centile, sur 6 000 déplacements après échauffement. La reconstruction de la grille mobile et la résolution du déplacement ont pris environ 0,64 ms en médiane et 1,27 ms au 95e centile sur cette machine. La mesure exclut les bâtiments, l'animation et le rendu. Chromium en rendu logiciel vérifie les interactions, sans fournir de mesure de fluidité sur téléphone.

Les contacts restent des approximations au sol. Les silhouettes étroites du décor, les accessoires de mission et les angles de carrosserie ont des volumes simplifiés. Le dégagement reste borné à l'espace accessible autour du joueur. Les personnages d'ambiance assis, les feuilles et les petits déchets restent traversables. Les trajectoires et croisements entre véhicules restent ceux de la circulation existante. Les virages et les contacts peuvent différer légèrement selon la cadence d'image. Le moteur plafonne toujours son delta à 50 ms pour les longues interruptions.

Le lot est basé sur `3d3c3c3`. La comparaison avec la branche de la PR 34 situe les points de raccord dans le montage de la scène et l'assemblage des accessoires de mission. La géométrie, les rampes et les tests restent dans des modules de gameplay dédiés.

Prochaine étape. Essayer les distances d'arrêt et les dégagements dans le trafic sur un téléphone physique. Météo, personnalisation, inventaire général et nouvelles interactions PNJ relèvent de lots distincts.

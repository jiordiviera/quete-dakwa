# Rue pilote : une direction artistique plus incarnée

Prototype de rénovation du jeu jouable, pas de la cinématique. Les neuf bâtiments sélectionnés sont les deux côtés du premier axe commercial et le carrefour suivant. Les emprises, niveaux, hauteurs et collisions OSM restent inchangés.

## Références et provenance

Les images suivantes ont été **observées comme références d'ambiance**, sans importer de photo, logo, marque ni texture :

- [Akwa in Douala, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Akwa_in_Douala.jpg) : commerce de rue et motos, diversité des façades et enseignes.
- [Boulevard de la Liberté, Le Glacier Moderne](https://www.pagesjaunes.online/r%C3%A9gion-du-littoral/douala/alimentation-et-restauration/le-glacier-moderne-akwa-4417) : alternance verre, béton, lignes horizontales et enseignes.
- [Récits d'observation Mon Douala](https://mondouala.mondoblog.org/category/choses-vues-et-entendues/) : façades commerciales, petits panneaux, parasols et transports.

Les détails de façade, textes génériques, affiches, produits, vêtements et couleurs sont **ARTISTIC**. Les noms de POI déjà fictifs sont conservés ; les titres génériques sont associés au type de boutique. Aucun commerce réel n'est reconstitué à partir d'une photographie.

## Modèles et rendu

- Neuf maillages de bâtiments regroupés dans un petit GLB additionnel : appuis, encadrements, vitrines à montants, bandeaux, plaques de signalétique, plinthes, rayons, boîtes et petites bouteilles. L'original de 19 Mo reste non modifié. Le remplacement s'effectue seulement si les neuf noms sont présents.
- Trois personnages supplémentaires squelettés : joueur avec sac à dos, vendeuse d'eau et vendeuse de plantain avec tablier et tenues distinctes. Les anciens personnages de la foule, les positions de mission et les animations idle/walk/run restent disponibles.
- Un ciel panoramique procédural original 1024×512 rendu par Cycles sur Google Colab T4 15 Go / OptiX, 16 samples, 6,9 s (exécution Blender), 47 442 octets, SHA256 `eb76e4dcdfa5f54a05cf977001eeb60e6b8702f05c6bb90a749ae6e91910bd93`. Le GPU a été libéré après récupération.
- Texture de matière Colab de la phase précédente, plus deux atlas de dessins et typographies originaux, détails de géométrie et ombres existantes, sans nouvelle passe par image. Le mode léger reste l'original et ne charge pas les nouveaux fichiers.
- Comparaison : `?look=original` version d'origine, `?look=materials` premier prototype textures, `?look=realism` rue pilote.

## Reproduction

```sh
python3 blender/scripts/build_shop_atlas.py
blender -b --python-exit-code 1 --python blender/scripts/build_hero_street.py
blender -b --python-exit-code 1 --python blender/scripts/build_street_characters.py
blender -b --python-exit-code 1 --python blender/scripts/bake_coastal_sky.py -- /tmp/akwa-sky GPU
```

Le dernier script refuse de se rabattre silencieusement sur le CPU. Pour un essai local, passer CPU. Les atlas et GLB sont vérifiés en test, dont les emprises et hauteurs à 3 cm près et la présence des animations.

## Limites

C'est une première rue pilote, pas une refonte complète de Douala ni un rendu photoréaliste. Pas de modification des règles, collisions, sauvegardes ou analytics. Les textures et personnages enrichis doivent encore être revus artistiquement avant extension ou déploiement.

## Mesures locales et vérification

Sur Intel Iris Xe, Chrome et ANGLE/OpenGL ES 3.2, 1280×720, DPR 1, même caméra, trafic figé, ombres dynamiques coupées, 2 passages de 5 mesures : prototype matériaux 38–45 FPS, médiane 42 ; rue enrichie 37–42 FPS, médiane 39 ; mode léger 60 FPS. Mesure avant ultime retouche de lettrage et correction d'affichage des faces des cartons, donc indicative ; pas une garantie de performance réelle. Charge de la machine non parfaitement contrôlée.

Un essai en circulation normale, avec configuration par défaut, a validé la livraison de la bouteille au taximan (Mission 3, 400 → 750 F CFA et deux bouteilles restantes), sans erreur WebGL. Un démarrage Pixel 7 **émulé sur le PC** a également réussi ; aucune mesure sur téléphone physique.

Suite locale : 35 tests unitaires et 9 tests Playwright réussis (3 tests 3D mobiles volontairement ignorés), puis vérification visuelle de la correction finale des étiquettes.

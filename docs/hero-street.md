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

## Extension au quartier jouable

Le mode réaliste charge deux GLB Draco facultatifs. Les profils `look=original`, `look=materials` et `quality=light` conservent leurs ressources et leur rendu. Une erreur de chargement des façades ou des véhicules laisse les éléments d’origine correspondants en service. Les neuf bâtiments pilotes gardent leur GLB et leurs détails.

| Ressource | Taille brute | Contenu |
| --- | ---: | --- |
| `web/public/art/district-facades.glb` | 930 768 octets | 143 lots de base, 40 322 triangles. 87 lots rapprochés, 3 588 triangles. Un atlas JPEG 1 024 × 512 et un matériau partagé. |
| `web/public/art/street-vehicles.glb` | 694 156 octets | 24 modèles de près, 24 silhouettes lointaines et trois types de conducteur. Deux matériaux, dont le vitrage. |

Le jeu compte 411 emprises, dont 406 identifiants OSM distincts. Les 402 emprises hors pilote sont traitées avec le niveau de base, soit 397 identifiants distincts. Les 41 identifiants du niveau rapproché ont des commerces à proximité d’un axe principal ou d’un lieu de mission. Les reflets et l’usure sont dessinés dans l’atlas sur la trame des baies existantes. Les enseignes sont fictives et les noms de POI déjà en place restent visibles. Les bandeaux secondaires reprennent la catégorie de la devanture existante ou restent neutres pour les POI nommés. Chaque lot regroupe des panneaux d’un secteur pour permettre leur masquage par distance et par champ de vision. Les ajouts n’alimentent pas la passe de projection des ombres.

Les 457 instances de véhicule gardent leur nœud, leur échelle, leur cap, leur position, leurs métadonnées et leur rôle. Les taxis jaunes ont deux silhouettes, berline et bicorps, des arches de roues ouvertes et un lumignon « TAXI ». Les minibus et camions ont des cabines, des vitrages et des roues propres à leur gabarit. Les motos utilitaires reprennent les personnages assis sur une partie-cycle affinée. Les voitures en circulation font apparaître un conducteur derrière les vitres à courte distance. Le jeu bascule en même temps vers une silhouette opaque et masque les vitres transparentes et le conducteur au loin.

À titre de budget géométrique hors champ de vision, les véhicules représentaient 1 623 825 triangles au niveau proche et 442 373 dans les silhouettes d’origine. Les nouveaux modèles représentent 1 059 380 triangles au niveau proche, conducteurs compris, et 248 074 au loin. Les collisions, le routage, la sauvegarde et le calcul des dégagements pour le mobilier de mission utilisent les données d’origine. Le jeu affiche les quantités installées et le budget de rendu avec `/jouer/?look=realism&stats`.

### Reproduire les deux ressources

    python3 blender/scripts/build_district_atlas.py /tmp/akwa-facades.jpg
    blender -b -t 4 --python-exit-code 1 --python blender/scripts/build_district_facades.py -- /tmp/akwa-facades.jpg
    blender -b -t 4 --python-exit-code 1 --python blender/scripts/build_street_vehicles.py

La génération est locale et ne sollicite pas Colab. L’atlas intermédiaire utilise Pillow et DejaVu Sans. Les chiffres ci-dessus décrivent les ressources, sans mesure de fréquence d’images sur Iris Xe.

### Contrôle local du quartier et GPU Colab

La comparaison sur le PC Intel Iris Xe a utilisé les mêmes cinq points de vue (rue pilote, client, boulevard, King Akwa, Castelnau), 1280 × 720, DPR 1, trafic figé et ombres dynamiques désactivées. Sur trois fenêtres par point, médiane 60 FPS avant et après intégration du quartier et des véhicules ; 55–61 FPS après. Au point boulevard, environ 1,04 → 0,99 million de triangles dessinés et 160–165 → 141–146 appels. Le dernier passage après retouche des bandeaux et des vitrages a donné 60 FPS sur les quinze fenêtres. Un essai en circulation normale a de nouveau livré la bouteille au taximan (400 → 750 F CFA, deux bouteilles restantes), sans erreur WebGL ; snapshot 60 FPS. Pixel 7 émulé : démarrage réussi, snapshot 60 FPS sur le GPU du PC. Mesures indicatives, aucun test physique sur téléphone.

Contrôle intermédiaire des véritables GLB des véhicules dans Blender Cycles 5.2.6 LTS sur Tesla T4 (15 Go, OptiX, 32 échantillons, 1440 × 1000) : 34,062 s de rendu. Ce rendu de studio a permis d’observer les silhouettes et les vitrages ; il ne représente pas le rendu temps réel du jeu. Vitrage assombri dans la dernière version, GPU temporaire libéré.

Validation finale : lint, types, 40 tests unitaires et export statique ; 10 scénarios Playwright réussis avec quatre cas 3D mobiles volontairement ignorés avant les seules retouches matérielles, puis contrôle visuel et mission sur la version finale.

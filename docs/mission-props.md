# Équipements des personnages de Quête d’Akwa

Les accessoires sont des créations artistiques du projet, et non un relevé de
commerces existants. La glacière ouverte, les sachets d’eau et bouteilles,
les fruits, le grill de plantains, les caisses et le panier donnent une identité
aux personnages de mission. À Douala, les vendeurs gardent notamment des sachets
dans des glacières avec de la glace (voir https://refletsdafrique.com/cameroun-quand-leau-en-sachet-dicte-sa-loi/).

Le mobilier est assigné autour des positions finales des interlocuteurs, sans
changer celles-ci. La recherche vérifie bâtiments, obstacles fixes, bordure de
chaussée, hauteur du sol, accès au PNJ et les autres accessoires. Un panneau de
station TAXI est utilisé près du taximan ; le taxi de réserve n’est placé que
si une vraie surface de stationnement libre est trouvée hors chaussée et
trottoir. La carte actuelle n’offre pas cette surface à proximité ; les taxis
jaunes circulants sont conservés sans interruption.

## Reproduire le GLB

```bash
blender -b --python blender/scripts/build_mission_props.py
npx --yes @gltf-transform/cli@4.5.1 draco web/public/art/mission-props.glb /tmp/mission-props-compressed.glb --method edgebreaker
cp /tmp/mission-props-compressed.glb web/public/art/mission-props.glb
```

Le rendu indépendant se reproduit avec `-- --render --preview-only`.
Les nœuds `carry_basket` et `carry_water` sont réservés aux futures poses,
sans dépendance à l'état des missions. L'asset est facultatif au chargement :
si le fichier est indisponible, les personnages et missions restent jouables.

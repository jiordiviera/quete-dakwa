# Prototype de surfaces en temps réel (30 décembre 2026)

Le rendu hors ligne Blender et la scène Three.js sont deux choses distinctes : ici on rend **des données de matériaux**, puis le navigateur les utilise sur la géométrie jouable. Cette première itération ne remplace ni les modèles de bâtiment, ni les personnages, ni les textures de vêtements. Elle ne revendique pas le photoréalisme de la cinématique.

- Blender Cycles 5.2.6, Google Colab T4, 12 échantillons, PNG RGB linéaire 256 × 256 (120 281 octets). Rouge : granulats d'asphalte ; vert : enduit patiné ; bleu : joints de pavement. Texture procédurale originale (ARTISTIC), aucune photo ou marque externe.
- SHA-256 du PNG récupéré de Colab : `a0e90020fd18149402d8d3865568f7fdedd57285acb91972f272baf59854f3d3`.
- Reproduction : `blender -b --python-exit-code 1 --python blender/scripts/bake_realtime_surfaces.py -- /tmp/akwa-surfaces GPU`. Le script refuse CPU de secours en mode GPU ; `CPU` permet un essai local.
- Shader : variation de couleur, rugosité et léger relief à partir du même échantillon de texture, sans géométrie ou passe supplémentaire. Ciel côtier et éclairage revus ; direction du soleil conservée pour respecter la carte d'ombre existante. Mode léger inchangé. `?look=original` permet une comparaison sur la même branche. La texture manquante n'empêche pas le jeu de démarrer.

## Mesure contrôlée

Intel Iris Xe, Chrome, WebGL ANGLE/OpenGL ES 3.2, 1280 × 720, DPR 1. Position et graine aléatoire identiques, trafic figé, ombres dynamiques désactivées, détail verrouillé en normal pour les deux versions. Deux passages de cinq mesures d'une seconde pour chaque version. Les conditions thermiques et de charge ne sont pas contrôlées ; ces chiffres ne sont pas une mesure sur téléphone ni une garantie de FPS en mouvement.

- Original : 40–49 img/s, médiane 46.
- Réalisme : 36–49 img/s, médiane 44.
- Léger : 60 img/s dans ces cinq mesures, environ 0,80 M triangles.
- Normal : environ 1,75 M triangles, 176 appels de dessin dans les deux styles. Aucun message d'erreur WebGL pendant les essais comparatifs.

Avant extension : valider artistiquement le rendu en mouvement et continuer avec modèles, textures PBR originales, détails des rues et éclairage local. Pas de changement de collision, mission, budget joueur ou télémétrie.

Validation locale (Chrome installé) : 32 tests unitaires, 9 tests navigateur réussis et 3 tests de scène complète volontairement ignorés sur le profil mobile. Lint, TypeScript et build statique réussis.

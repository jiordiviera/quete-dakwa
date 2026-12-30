# Contribuer à Quête d'Akwa

Merci de votre intérêt. Le jeu se passe à Akwa, à Douala : l'authenticité passe avant tout, sans caricature.
Si vous connaissez le quartier, vos remarques comptent autant que du code.

## Lancer le jeu
Il faut Node 22.18 ou plus et pnpm. Blender n'est pas nécessaire : les modèles sont dans le dépôt.

```bash
git clone https://github.com/jiordiviera/quete-dakwa.git
cd quete-dakwa/web
pnpm install
pnpm dev
```

Ouvrez http://localhost:3000. La journée de benskineur : http://localhost:3000/jouer?mode=benskin

## Choisir une tâche
Les [tickets](https://github.com/jiordiviera/quete-dakwa/issues) listent ce qui reste à faire.
Pour une idée nouvelle ou un gros changement, ouvrez d'abord un ticket.

## Proposer un changement
Tout passe par une pull request, y compris pour le mainteneur.

1. Créez une branche depuis `main` (dans votre fork si vous n'avez pas accès au dépôt).
2. Faites un changement à la fois.
3. Vérifiez :
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm build:static
   ```
   et, depuis la racine, `python3 -m unittest discover -s tests`.
4. Essayez dans le navigateur, puis ouvrez la pull request en disant ce qui change, ce que vous avez testé
   et ce que vous n'avez pas testé. Ajoutez une capture si cela se voit.

## Messages de commit
Format [Conventional Commits](https://www.conventionalcommits.org/fr/), description en français :
`type(portée): description`, par exemple `feat(benskin): ajoute les nids-de-poule`.
Types : `feat`, `fix`, `docs`, `ci`, `build`, `refactor`, `perf`, `test`, `chore`.
Le titre de la pull request suit le même format.

## Règles du projet
- Provenance : chaque donnée est VERIFIED (OpenStreetMap), ESTIMATED ou ARTISTIC. N'inventez pas de hauteur
  « officielle ».
- Aucune marque ni vrai nom de commerce à l'écran : les noms affichés sont inventés
  (`config/noms_inventes.json`).
- Textes en français et en anglais : `t('français', 'english')`.
- N'ajoutez que des images, sons et modèles dont la licence permet l'usage, et indiquez leur source.

## Modifier la ville ou les modèles
Utile seulement pour changer le décor ou les personnages : voir le [README](README.md) (Blender 5.2, Python).
Les fichiers binaires alourdissent le dépôt : ne les versionnez que si le changement le demande.

## Licence
Le code du jeu est sous licence MIT : voir [LICENSE](LICENSE). En contribuant au code, vous acceptez qu'il soit publié
sous cette licence.

La licence MIT ne couvre pas :
- les données OpenStreetMap et les données qui en sont dérivées (`data/`, `game/assets/akwa_navdata.json`, tracé des
  rues et emprises des bâtiments des modèles de la ville), qui restent sous
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), © les contributeurs d'OpenStreetMap ;
- les sons générés avec ElevenLabs (`audio/`), qui restent soumis aux conditions d'ElevenLabs ;
- les fichiers venus d'ailleurs (bibliothèques, décodeur Draco, polices Baloo 2 et Nunito), qui gardent leurs
  propres licences.

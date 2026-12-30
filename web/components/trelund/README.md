# Kit d’interface Akwa (Trelund)

Composants copiés du MCP officiel Trelund 0.3.0, React / Tailwind CSS v4, sous licence MIT (Shopper Labs, 2026 ; voir `LICENSE.txt` et https://trelund.com/docs/installation#license). Pas de template commercial, aucune dépendance au serveur MCP à l’exécution.

- Composants génériques utilisés : Button/Link Next.js, Switch/SwitchField et Label/Description, SegmentedControl, Dialog. Les dialogues contextuels de mission restent non modaux afin de conserver les commandes et le focus du gameplay.
- Composants disponibles pour les futurs réglages, courses et salons : Input/InputGroup, Checkbox, Radio, Select, Textarea, Fieldset. Ne pas introduire de faux champ dans les écrans de jeu uniquement pour afficher un composant.
- Adaptation : accent jaune taxi et contraste asphalte, mode sombre cohérent, Barlow et Barlow Condensed, cibles tactiles de 44 px, tailles et états clavier, conservation des contrôles de frein/joystick spécifiques au moteur. Le consentement aux statistiques reste facultatif, désactivé par défaut, révocable, sans identifiant ; aucun changement de télémétrie.
- Les sources sont versionnées localement pour modification et audit ; seules les dépendances importées (Headless UI, clsx, Heroicons) sont installées. Pas d’installation MCP globale.

# Quête d'Akwa, application

Next.js 16, TypeScript, Tailwind CSS 4, Three.js.

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

`pnpm dev` et `pnpm build` copient d'abord dans `public/` les fichiers du dépôt
(`scripts/sync-assets.mjs`). Le quartier (GLB) et les données sont versionnés : Blender n'est nécessaire que pour
les régénérer (voir le README à la racine).

- `game/` : scène Three.js, sans React (marche, passants, dialogues, optimisation).
- `components/`, `app/` : menu et interface.

## Compatibilité

- Menu : graphismes Auto ou Léger (moins de pixels, de squelettes et de détails lointains).
- `/jouer?quality=light` et `/jouer?mode=benskin&quality=light` : accès direct au profil léger.
- WebGL reste indispensable. En cas d’échec de chargement, l’écran affiche une explication et permet de réessayer.
- `pnpm test` : tests de la sélection du profil et de la gestion des erreurs de démarrage.
- `pnpm run build:static && pnpm exec playwright install chromium && pnpm run test:browser` : tests de la page en navigateur, sur desktop et mobile simulé.

## Statistiques de jeu facultatives

Le jeu reste un export statique. Le même Worker Cloudflare sert les assets et
reçoit uniquement les POST sur `/api/analytics` (autres fichiers servis
directement par Cloudflare). Le dataset Analytics Engine `akwa_game_usage` est
créé à la première écriture. Le choix du joueur, désactivé par défaut, est
conservé localement ; DNT et Global Privacy Control désactivent la mesure.
Aucun cookie d'analytics ni identifiant de personne/appareil/session, adresse
IP, URL de provenance, contenu de conversation ou position n'est enregistré par
la mesure. Cloudflare traite la connexion nécessaire au service de l'application.
Les données sont accessibles côté compte Cloudflare, pas depuis le jeu public.

Une ligne est émise à la tentative de lancement (`launch`), au chargement du
moteur (`ready`), à la première commande de jeu (`played`), à une erreur
catégorisée (`error`), et périodiquement pour les secondes actives
(`active_seconds`, pause après 30 s sans commande ou onglet masqué). Réessayer
constitue une nouvelle tentative. Ce sont des comptes de parties/tentatives
consentantes, pas des joueurs uniques ; les abandons non signalés, pertes réseau
et appels falsifiés peuvent fausser les mesures. Pas de donnée historique.
Les compteurs sont agrégés, non adaptés à la facturation. La mesure n'est pas
bloquante, même dans l'archive statique sans Worker.

Dans Cloudflare, Workers & Pages > Analytics Engine (ou l'API SQL avec un token
de lecture Analytics), interroger les 7 derniers jours :

```sql
SELECT blob1 AS evenement, blob2 AS mode, blob3 AS qualite,
       blob4 AS appareil, blob5 AS erreur,
       SUM(_sample_interval) AS total,
       SUM(_sample_interval * double1) AS secondes_actives
FROM akwa_game_usage
WHERE timestamp > NOW() - INTERVAL '7' DAY
GROUP BY evenement, mode, qualite, appareil, erreur
ORDER BY evenement, total DESC
```

Calculs : taux de chargement = ready/launch, taux de jeu = played/launch,
durée active moyenne indicative = secondes_actives/played (même période et mode).
Les délais et limites de conservation sont ceux d'Analytics Engine ; les
nombres peuvent être échantillonnés. Ne pas exposer le token de lecture en front.

`pnpm run build:static` puis `npx --yes wrangler@4.177.0 deploy --dry-run` vérifie
la configuration sans déployer. `pnpm run deploy:cf` déploie sur le Worker
existant (`wrangler.jsonc`) ; en CI, les secrets Cloudflare existants sont
utilisés uniquement dans le job de déploiement. Aucun nouveau token d'écriture
ni compte payant nécessaire pour la configuration. Les quotas du plan
Cloudflare s'appliquent.

## Histoire à pied : trois services

1. Livrer la commande de plantains (1 500 F ; à pied ou en négociant une course).
2. Rapporter le panier du client à la vendeuse (400 F).
3. Acheter deux bouteilles d’eau pour le chargeur des taxis (200 F, ou 150 F en
   négociant ; 700 F à la livraison, achat compris).

Les nouveaux dialogues sont en français/anglais, sous-titrés uniquement
(pas de nouvelles voix enregistrées). Les montants, personnages et histoires
sont fictifs. L'objectif et le numéro de mission s'affichent dans le HUD.
Les anciennes sauvegardes `fini` conservent leur argent et reprennent au
deuxième service ; « Nouvelle partie » réinitialise toute cette progression.
Le portefeuille de la journée de benskineur reste séparé.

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

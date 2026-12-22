# Quête d'Akwa, application

Next.js 16, TypeScript, Tailwind CSS 4, Three.js.

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

`pnpm dev` et `pnpm build` copient d'abord dans `public/` les fichiers du dépôt
(`scripts/sync-assets.mjs`). Le quartier (GLB) n'est pas versionné : le générer avec Blender
et les données avec `tools/process_osm.py` (voir le README à la racine).

- `game/` : scène Three.js, sans React (marche, passants, dialogues, optimisation).
- `components/`, `app/` : menu et interface.

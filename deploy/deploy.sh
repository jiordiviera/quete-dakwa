#!/usr/bin/env bash
# Envoie le jeu sur le VPS, le reconstruit et relance PM2. Usage : deploy/deploy.sh [hôte-ssh]
set -euo pipefail
cd "$(dirname "$0")/.."
HOST="${1:-contabo}"
DIR=/opt/apps/quete-dakwa

# Les modèles et sons viennent de cette machine (ils ne sont pas tous dans git).
node web/scripts/sync-assets.mjs

ssh "$HOST" "mkdir -p $DIR/src"
rsync -az --delete --exclude node_modules --exclude .next --exclude '.env*' \
  --exclude '*.tsbuildinfo' web/ "$HOST:$DIR/src/"
rsync -az deploy/ecosystem.config.cjs "$HOST:$DIR/"
# "next build" directement : le "prebuild" a déjà eu lieu ici.
ssh "$HOST" "set -e
  export PATH=/root/.nvm/versions/node/v22.24.0/bin:\$PATH
  cd $DIR/src
  pnpm install --frozen-lockfile
  NEXT_TELEMETRY_DISABLED=1 node_modules/.bin/next build
  pm2 startOrReload $DIR/ecosystem.config.cjs
  pm2 save"

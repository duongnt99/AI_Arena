#!/usr/bin/env bash
# One-off production sync (uses app container env + DB).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
cd "$DEPLOY_DIR"

if docker compose -f deploy/compose.production.yml exec -T app sh -c 'command -v tsx' >/dev/null 2>&1; then
  docker compose -f deploy/compose.production.yml exec -T app sh -c 'cd /app && pnpm exec tsx scripts/sync-audition-gap-sheets.ts'
  exit 0
fi

docker run --rm \
  --network ai-arena_default \
  -v "$DEPLOY_DIR:/workspace" \
  -w /workspace \
  --env-file "$DEPLOY_DIR/.env.production" \
  node:20-alpine sh -c '
    corepack enable && corepack prepare pnpm@10.14.0 --activate
    pnpm install --frozen-lockfile --ignore-scripts
    pnpm exec prisma generate
    pnpm exec tsx scripts/sync-audition-gap-sheets.ts
  '

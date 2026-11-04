#!/usr/bin/env bash
# Scale AI Arena app replicas on production (infra-only unless FORCE_RECREATE=1).
# Production HTTP scale is fixed at 4. WebSocket /api/live-screen/socket stays on port 3000 via Nginx.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
COMPOSE_FILE="${COMPOSE_FILE:-deploy/compose.production.yml}"
ENV_FILE="${ENV_FILE:-.env.production}"

if [[ "${APP_REPLICAS:-4}" != "4" ]]; then
  echo "ERROR: production app scale is fixed at 4 (refusing APP_REPLICAS=${APP_REPLICAS})." >&2
  exit 1
fi

cd "$DEPLOY_DIR"

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

echo "Ensuring app scale is 4 (FORCE_RECREATE=${FORCE_RECREATE:-0})..."
if [[ "${FORCE_RECREATE:-}" == "1" ]]; then
  compose up -d --scale app=4 --force-recreate app
elif ! compose up -d --scale app=4 --no-recreate app; then
  echo "WARN: --no-recreate failed; recreating app at scale 4." >&2
  compose up -d --scale app=4 --force-recreate app
fi

echo "Running containers:"
compose ps app

bash "$DEPLOY_DIR/deploy/verify-app-replicas.sh"

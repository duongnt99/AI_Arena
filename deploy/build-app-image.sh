#!/usr/bin/env bash
# Build production app image only (no container recreate). Run scale-app.sh after this succeeds.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
COMPOSE_FILE="${COMPOSE_FILE:-deploy/compose.production.yml}"
ENV_FILE="${ENV_FILE:-.env.production}"
ROLLBACK_TAG="${ROLLBACK_TAG:-}"

export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1

cd "$DEPLOY_DIR"

if [[ -n "$ROLLBACK_TAG" ]]; then
  docker tag ai-arena-app:production "ai-arena-app:${ROLLBACK_TAG}" 2>/dev/null || true
fi

start_epoch="$(date +%s)"
echo "Building ai-arena-app:production (BuildKit + layer cache)..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" build app
end_epoch="$(date +%s)"
echo "Image build finished in $((end_epoch - start_epoch))s"
image_id="$(docker inspect ai-arena-app:production --format '{{.Id}}')"
size_bytes="$(docker inspect ai-arena-app:production --format '{{.Size}}')"
echo "Image: ${image_id}"
echo "Image size (bytes): ${size_bytes}"

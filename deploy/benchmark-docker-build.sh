#!/usr/bin/env bash
# Measure docker compose build phases (no container recreate). Optional CSS-only touch.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
COMPOSE_FILE="${COMPOSE_FILE:-deploy/compose.production.yml}"
ENV_FILE="${ENV_FILE:-.env.production}"
CSS_TOUCH="${CSS_TOUCH:-0}"

export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1

cd "$DEPLOY_DIR"

if [[ "$CSS_TOUCH" == "1" ]]; then
  printf '\n/* benchmark-css-touch */\n' >> src/components/competition/competition-countdown-bar.tsx
fi

before_size="$(docker inspect ai-arena-app:production --format '{{.Size}}' 2>/dev/null || echo 0)"
start_epoch="$(date +%s)"
log_file="$(mktemp)"
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" build app 2>&1 | tee "$log_file"
end_epoch="$(date +%s)"
after_size="$(docker inspect ai-arena-app:production --format '{{.Size}}')"

if [[ "$CSS_TOUCH" == "1" ]]; then
  sed -i '$ d' src/components/competition/competition-countdown-bar.tsx
fi

echo "BENCH_TOTAL_SECONDS=$((end_epoch - start_epoch))"
echo "BENCH_IMAGE_SIZE_BEFORE=${before_size}"
echo "BENCH_IMAGE_SIZE_AFTER=${after_size}"
grep -c "Retrying" "$log_file" || echo "BENCH_RETRY_COUNT=0"
grep "CACHED" "$log_file" | wc -l | awk '{print "BENCH_CACHE_HIT_LINES=" $1}'
grep "Compiled successfully" "$log_file" | tail -1 || true
grep "exporting layers" "$log_file" | tail -1 || true
rm -f "$log_file"

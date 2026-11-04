#!/usr/bin/env bash
# Run on production host (ccne@112.137.129.186) from /opt/ai-arena after syncing this script.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=.env.production
COMPOSE=(docker compose --env-file "$ENV_FILE" -f deploy/compose.production.yml)
TS="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP="/var/backups/ai-arena/postgres-${TS}-pre-finals-incident-rollback.sql.gz"
mkdir -p /var/backups/ai-arena
echo "Backing up to $BACKUP ..."
"${COMPOSE[@]}" exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip -9 > "$BACKUP"
gzip -t "$BACKUP"
echo "Backup OK: $BACKUP"
MODE="${1:---dry-run}"
if [[ "$MODE" == "--execute" ]]; then
  if [[ "${CONFIRM_FINALS_INCIDENT_ROLLBACK:-}" != "YES" ]]; then
    echo "Set CONFIRM_FINALS_INCIDENT_ROLLBACK=YES to execute."
    exit 1
  fi
fi
APP_CONTAINER="${APP_CONTAINER:-ai-arena-app-1}"
docker cp scripts/rollback-accidental-finals-20260921.ts "${APP_CONTAINER}:/app/scripts/rollback-accidental-finals-20260921.ts"
EXEC_ENV=()
if [[ "$MODE" == "--execute" ]]; then
  EXEC_ENV=(-e "CONFIRM_FINALS_INCIDENT_ROLLBACK=${CONFIRM_FINALS_INCIDENT_ROLLBACK:-}")
  if [[ -n "${ROLLBACK_ACTOR_USER_ID:-}" ]]; then
    EXEC_ENV+=(-e "ROLLBACK_ACTOR_USER_ID=${ROLLBACK_ACTOR_USER_ID}")
  fi
fi
docker exec -i "${EXEC_ENV[@]}" "${APP_CONTAINER}" corepack pnpm exec tsx scripts/rollback-accidental-finals-20260921.ts "$MODE"

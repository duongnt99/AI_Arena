#!/usr/bin/env bash
# Verify pg_dump -Fc by restore into temporary database (never touches production DB name).
set -euo pipefail

dump_file="${1:?usage: backup-verify-restore-temp.sh /path/to.dump}"
deploy_dir="${DEPLOY_DIR:-/opt/ai-arena}"
compose_file="${COMPOSE_FILE:-deploy/compose.production.yml}"
env_file="${ENV_FILE:-.env.production}"
temp_db="ai_arena_restore_verify_$$"

cd "$deploy_dir"
set -a
# shellcheck disable=SC1090
source "$env_file"
set +a

compose() {
  docker compose --env-file "$env_file" -f "$compose_file" "$@"
}

compose exec -T postgres psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS \"${temp_db}\";" \
  -c "CREATE DATABASE \"${temp_db}\";"

compose exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$temp_db" --no-owner --no-acl < "$dump_file"

tables="$(compose exec -T postgres psql -U "$POSTGRES_USER" -d "$temp_db" -tAc \
  "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';" | tr -d '[:space:]')"

compose exec -T postgres psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE \"${temp_db}\";"

echo "VERIFY_OK tables_public=$tables"

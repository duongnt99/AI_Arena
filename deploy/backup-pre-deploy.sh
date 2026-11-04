#!/usr/bin/env bash
# Pre-deploy backup: PostgreSQL custom format (-Fc) + optional verify list + checksum manifest.
# Does not stop postgres. Run on server: bash deploy/backup-pre-deploy.sh
set -euo pipefail

deploy_dir="${DEPLOY_DIR:-/opt/ai-arena}"
backup_dir="${BACKUP_DIR:-/var/backups/ai-arena/pre-deploy}"
compose_file="${COMPOSE_FILE:-deploy/compose.production.yml}"
env_file="${ENV_FILE:-.env.production}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"

install -d -m 0700 "$backup_dir"
cd "$deploy_dir"
[[ -f "$env_file" ]] || { echo "ERROR: missing $env_file" >&2; exit 1; }

set -a
# shellcheck disable=SC1090
source "$env_file"
set +a

compose() {
  docker compose --env-file "$env_file" -f "$compose_file" "$@"
}

pg_file="${backup_dir}/postgres-${stamp}.dump"
manifest="${backup_dir}/manifest-${stamp}.txt"

pg_version="$(compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc 'SHOW server_version;' | tr -d '[:space:]')"

compose exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f - > "$pg_file"

[[ -s "$pg_file" ]] || { echo "ERROR: empty dump" >&2; exit 1; }

pg_restore --list "$pg_file" >/dev/null 2>&1 || \
  docker run --rm -i -v "${pg_file}:/dump:ro" postgres:16-alpine pg_restore --list /dump >/dev/null

sha256sum "$pg_file" | tee "$manifest"
{
  echo "timestamp_utc=$stamp"
  echo "postgres_version=$pg_version"
  echo "database=$POSTGRES_DB"
  echo "bytes=$(wc -c <"$pg_file" | tr -d ' ')"
  echo "file=$pg_file"
} >>"$manifest"

chmod 600 "$pg_file" "$manifest"

# MinIO archive (uploads/object storage)
if docker volume inspect ai-arena_minio_data >/dev/null 2>&1; then
  minio_file="${backup_dir}/minio-${stamp}.tar.gz"
  docker run --rm --user "$(id -u):$(id -g)" \
    -v ai-arena_minio_data:/source:ro \
    -v "${backup_dir}:/backup" \
    alpine:3.22 tar -czf "/backup/minio-${stamp}.tar.gz" -C /source .
  sha256sum "$minio_file" >>"$manifest"
  echo "minio_file=$minio_file" >>"$manifest"
fi

echo "BACKUP_MANIFEST=$manifest"
echo "BACKUP_POSTGRES_FC=$pg_file"

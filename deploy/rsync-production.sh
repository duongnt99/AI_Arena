#!/usr/bin/env bash
# Sync repo to production host without deleting server-only secrets or rollback metadata.
#
# Usage (from repo root on operator machine):
#   DRY_RUN=1 bash deploy/rsync-production.sh   # dry-run only
#   bash deploy/rsync-production.sh             # apply sync
#
# Requires: rsync, ssh (sshpass optional if SSHPASS is set)
#
# Safety:
#   - Never uses --delete-excluded
#   - --delete only with explicit protect filters (deploy/rsync-production.filters)
#   - Preflight/postflight assert-production-env on remote
#   - Aborts if remote .env.production missing before sync

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE_HOST="${REMOTE_HOST:-112.137.129.186}"
REMOTE_USER="${REMOTE_USER:-ccne}"
REMOTE_PORT="${REMOTE_PORT:-23456}"
REMOTE_DIR="${REMOTE_DIR:-/opt/ai-arena}"
DRY_RUN="${DRY_RUN:-0}"
FILTER_FILE="$ROOT_DIR/deploy/rsync-production.filters"

SSH_COMMON_OPTS=(-p "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
if [[ -n "${SSHPASS:-}" ]] && command -v sshpass >/dev/null 2>&1; then
  SSH_COMMON_OPTS+=(-o PreferredAuthentications=password -o PubkeyAuthentication=no)
fi
SSH_BASE=(ssh "${SSH_COMMON_OPTS[@]}")
RSYNC_SSH="ssh ${SSH_COMMON_OPTS[*]}"
if [[ -n "${SSHPASS:-}" ]] && command -v sshpass >/dev/null 2>&1; then
  SSH_BASE=(sshpass -e ssh "${SSH_COMMON_OPTS[@]}")
  RSYNC_SSH="sshpass -e ssh ${SSH_COMMON_OPTS[*]}"
fi

log() {
  printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"
}

die() {
  log "ERROR: $*"
  exit 1
}

remote() {
  "${SSH_BASE[@]}" "${REMOTE_USER}@${REMOTE_HOST}" "$@"
}

[[ -f "$FILTER_FILE" ]] || die "missing filter file: $FILTER_FILE"

log "=== Preflight (remote env) ==="
remote "test -f '${REMOTE_DIR}/.env.production' && test -s '${REMOTE_DIR}/.env.production'" \
  || die "remote .env.production missing or empty — fix before sync"

remote "bash '${REMOTE_DIR}/deploy/assert-production-env.sh'" \
  || die "remote assert-production-env failed"

RSYNC_ARGS=(
  -az
  --human-readable
  --filter="merge $FILTER_FILE"
  --delete
  --delete-delay
  --exclude node_modules/
  --exclude .next/
  --exclude .git/
  --exclude loadtests/results/
  --exclude .env
  --exclude .env.production
  --exclude .env.local
  --exclude '.env.*.local'
  --exclude .initial-admin
  --exclude .turn-secret
  --exclude .deploy-ssh.local
  --exclude backups/
  --exclude /tmp/
  --exclude '.deploy-*.local'
  --exclude /test-results/
  --exclude /playwright-report/
)

if [[ "$DRY_RUN" == "1" ]]; then
  RSYNC_ARGS+=(-n --itemize-changes -v)
  log "DRY_RUN=1 — no files will be changed"
else
  log "Applying rsync to ${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_DIR}"
fi

log "=== Rsync (protected secrets, delete obsolete app files only) ==="
rsync "${RSYNC_ARGS[@]}" \
  -e "$RSYNC_SSH" \
  "$ROOT_DIR/" "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_DIR}/"

if [[ "$DRY_RUN" == "1" ]]; then
  log "Dry-run complete. Verify no '*deleting' lines for .env or .env.production above."
  exit 0
fi

log "=== Postflight (remote env) ==="
remote "bash '${REMOTE_DIR}/deploy/assert-production-env.sh'" \
  || die "post-sync assert-production-env failed"

log "=== Postflight (deploy artifacts for multi-domain) ==="
REMOTE_ARTIFACTS=(
  deploy/apply-multi-domain-production.sh
  deploy/preflight-multi-domain.sh
  deploy/nginx-ai-arena-multi-domain.conf
  deploy/verify-multi-domain.sh
)
for rel in "${REMOTE_ARTIFACTS[@]}"; do
  remote "test -f '${REMOTE_DIR}/${rel}'" \
    || die "remote missing ${rel} after rsync — check deploy/rsync-production.filters (deploy/ is protected from delete, not from sync)"
done
log "OK: multi-domain deploy scripts present on server"

log "Rsync complete."

#!/usr/bin/env bash
# Merge Google Sheets settings into .env.production without printing secrets.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
ENV_FILE="${ENV_FILE:-.env.production}"
SHEETS_SECRETS_FILE="${SHEETS_SECRETS_FILE:-}"

log() {
  printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"
}

die() {
  log "ERROR: $*"
  exit 1
}

run() {
  if [[ "${DRY_RUN:-}" == "1" ]]; then
    log "DRY_RUN: $*"
    return 0
  fi
  eval "$@"
}

cd "$DEPLOY_DIR"
[[ -f "$ENV_FILE" ]] || die "$ENV_FILE not found"
[[ -n "$SHEETS_SECRETS_FILE" ]] || die "Set SHEETS_SECRETS_FILE"
[[ -f "$SHEETS_SECRETS_FILE" ]] || die "Secrets file not found: $SHEETS_SECRETS_FILE"

REQUIRED_KEYS=(
  GOOGLE_SHEETS_CLIENT_ID
  GOOGLE_SHEETS_CLIENT_SECRET
  GOOGLE_SHEETS_REFRESH_TOKEN
  GOOGLE_SHEETS_SPREADSHEET_ID
)
for key in "${REQUIRED_KEYS[@]}"; do
  if ! grep -q "^${key}=." "$SHEETS_SECRETS_FILE"; then
    die "Missing or empty $key in secrets file"
  fi
done

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP="${ENV_FILE}.bak-sheets-${STAMP}"
run "cp -a '$ENV_FILE' '$BACKUP'"
log "Backed up env to $(basename "$BACKUP")"

SHEETS_KEYS=(
  GOOGLE_SHEETS_CLIENT_ID
  GOOGLE_SHEETS_CLIENT_SECRET
  GOOGLE_SHEETS_REFRESH_TOKEN
  GOOGLE_SHEETS_SPREADSHEET_ID
  GOOGLE_SHEETS_SHEET_NAME
  GOOGLE_SHEETS_SHARE_URL
  GOOGLE_SHEETS_VIEWER_EMAILS
  GOOGLE_SHEETS_MANAGE_VIEWERS
)

TMP="$(mktemp)"
cp -a "$ENV_FILE" "$TMP"
for key in "${SHEETS_KEYS[@]}"; do
  grep -v "^${key}=" "$TMP" >"${TMP}.next" || true
  mv "${TMP}.next" "$TMP"
done
cat "$SHEETS_SECRETS_FILE" >>"$TMP"
grep -q '^GOOGLE_SHEETS_MANAGE_VIEWERS=' "$TMP" || echo 'GOOGLE_SHEETS_MANAGE_VIEWERS=0' >>"$TMP"
mv "$TMP" "$ENV_FILE"
chmod 600 "$ENV_FILE"

log "Merged sheets keys into $ENV_FILE"

run "bash deploy/assert-production-env.sh"

if [[ "${SKIP_SHEETS_TEST:-}" != "1" ]]; then
  run "bash deploy/test-google-sheets-oauth-refresh.sh"
fi

if [[ "${SKIP_APP_RECREATE:-}" != "1" ]]; then
  FORCE_RECREATE=1 bash deploy/scale-app.sh
  bash deploy/verify-app-replicas.sh
else
  log "Recreate app replicas to load env: FORCE_RECREATE=1 bash deploy/scale-app.sh"
fi

log "Sheets production config applied."

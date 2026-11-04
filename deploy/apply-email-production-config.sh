#!/usr/bin/env bash
# Merge Gmail/SMTP email settings into .env.production without printing secrets.
# Run on the production server from /opt/ai-arena.
#
# Usage:
#   EMAIL_SECRETS_FILE=/home/ccne/.config/ai-arena/email.production.env \
#     bash deploy/apply-email-production-config.sh
#
# Options:
#   DRY_RUN=1           Show actions only
#   SKIP_GMAIL_TEST=1   Skip OAuth smoke test
#   TEST_RECIPIENT=...  Send one test email after config (optional)

set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-deploy/compose.production.yml}"
EMAIL_SECRETS_FILE="${EMAIL_SECRETS_FILE:-}"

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
[[ -n "$EMAIL_SECRETS_FILE" ]] || die "Set EMAIL_SECRETS_FILE to a chmod 600 secrets fragment"
[[ -f "$EMAIL_SECRETS_FILE" ]] || die "Secrets file not found: $EMAIL_SECRETS_FILE"
[[ "$(stat -c '%a' "$EMAIL_SECRETS_FILE" 2>/dev/null || stat -f '%OLp' "$EMAIL_SECRETS_FILE")" == "600" ]] \
  || log "WARN: secrets file should be chmod 600"

REQUIRED_KEYS=(EMAIL_PROVIDER)
PROVIDER="$(grep -E '^EMAIL_PROVIDER=' "$EMAIL_SECRETS_FILE" | tail -1 | cut -d= -f2- | tr -d '\r' || true)"
[[ -n "$PROVIDER" ]] || die "EMAIL_SECRETS_FILE missing EMAIL_PROVIDER"

case "$PROVIDER" in
  gmail-api)
    REQUIRED_KEYS+=(GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_REFRESH_TOKEN GOOGLE_GMAIL_USER)
    ;;
  smtp)
    REQUIRED_KEYS+=(SMTP_HOST SMTP_USER SMTP_PASSWORD EMAIL_FROM_ADDRESS)
    ;;
  resend)
    REQUIRED_KEYS+=(RESEND_API_KEY EMAIL_FROM_ADDRESS)
    ;;
  *)
    die "Unsupported EMAIL_PROVIDER in secrets file: $PROVIDER"
    ;;
esac

for key in "${REQUIRED_KEYS[@]}"; do
  if ! grep -q "^${key}=." "$EMAIL_SECRETS_FILE"; then
    die "Missing or empty $key in secrets file"
  fi
done

if [[ "$PROVIDER" == "gmail-api" ]]; then
  if ! grep -q "^EMAIL_FROM=." "$EMAIL_SECRETS_FILE" && ! grep -q "^EMAIL_FROM_ADDRESS=." "$EMAIL_SECRETS_FILE"; then
    die "gmail-api requires EMAIL_FROM or EMAIL_FROM_ADDRESS in secrets file"
  fi
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP="${ENV_FILE}.bak-email-${STAMP}"
run "cp -a '$ENV_FILE' '$BACKUP'"
log "Backed up env to $(basename "$BACKUP")"

EMAIL_KEYS=(
  EMAIL_PROVIDER EMAIL_FROM EMAIL_FROM_ADDRESS EMAIL_FROM_NAME
  GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_REFRESH_TOKEN GOOGLE_GMAIL_USER
  RESEND_API_KEY SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD SMTP_SECURE
  EMAIL_SEND_CONCURRENCY EMAIL_BATCH_SIZE EMAIL_MAX_ATTEMPTS EMAIL_WORKER_INTERVAL_MS EMAIL_WORKER_DISABLED
)

TMP="$(mktemp)"
cp -a "$ENV_FILE" "$TMP"
for key in "${EMAIL_KEYS[@]}"; do
  grep -v "^${key}=" "$TMP" >"${TMP}.next" || true
  mv "${TMP}.next" "$TMP"
done
cat "$EMAIL_SECRETS_FILE" >>"$TMP"
mv "$TMP" "$ENV_FILE"
chmod 600 "$ENV_FILE"

log "Merged email keys into $ENV_FILE (names only): ${EMAIL_KEYS[*]}"

run "bash deploy/assert-production-env.sh"
run "bash deploy/assert-email-production-config.sh"

if [[ "${SKIP_GMAIL_TEST:-}" != "1" && "$PROVIDER" == "gmail-api" ]]; then
  log "Running Gmail OAuth refresh test..."
  run "bash deploy/test-gmail-oauth-refresh.sh"
  if [[ -n "${TEST_RECIPIENT:-}" ]]; then
    log "Sending one Gmail API test message..."
    run "TEST_RECIPIENT='${TEST_RECIPIENT}' bash deploy/send-gmail-test-production.sh"
  fi
fi

if [[ "${SKIP_APP_RECREATE:-}" != "1" ]]; then
  log "Recreating app replicas to load new env..."
  run "FORCE_RECREATE=1 bash deploy/scale-app.sh"
  run "bash deploy/verify-app-replicas.sh"
else
  log "Email production config applied. Recreate app replicas to load new env: FORCE_RECREATE=1 bash deploy/scale-app.sh"
fi

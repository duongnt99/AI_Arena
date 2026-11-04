#!/usr/bin/env bash
# Validate email provider env keys exist (no secret values printed).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
ENV_FILE="${ENV_FILE:-.env.production}"

cd "$DEPLOY_DIR"
[[ -f "$ENV_FILE" ]] || { echo "ERROR: missing $ENV_FILE" >&2; exit 1; }

key_status() {
  local key="$1"
  if grep -q "^${key}=." "$ENV_FILE" 2>/dev/null; then
    echo "OK: $key=set"
  elif grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
    echo "ERROR: $key=empty" >&2
    return 1
  else
    echo "ERROR: $key=missing" >&2
    return 1
  fi
}

PROVIDER="$(grep -E '^EMAIL_PROVIDER=' "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '\r' || true)"
if [[ -z "$PROVIDER" ]]; then
  echo "ERROR: EMAIL_PROVIDER missing" >&2
  exit 1
fi
echo "OK: EMAIL_PROVIDER=$PROVIDER"

case "$PROVIDER" in
  gmail-api)
    key_status GOOGLE_CLIENT_ID
    key_status GOOGLE_CLIENT_SECRET
    key_status GOOGLE_REFRESH_TOKEN
    key_status GOOGLE_GMAIL_USER
    if grep -q "^EMAIL_FROM=." "$ENV_FILE" || grep -q "^EMAIL_FROM_ADDRESS=." "$ENV_FILE"; then
      echo "OK: sender address configured"
    else
      echo "ERROR: need EMAIL_FROM or EMAIL_FROM_ADDRESS" >&2
      exit 1
    fi
    ;;
  smtp)
    key_status SMTP_HOST
    key_status SMTP_USER
    key_status SMTP_PASSWORD
    key_status EMAIL_FROM_ADDRESS
    ;;
  resend)
    key_status RESEND_API_KEY
    key_status EMAIL_FROM_ADDRESS
    ;;
  console)
    echo "ERROR: console provider not allowed in production env" >&2
    exit 1
    ;;
  *)
    echo "ERROR: unknown EMAIL_PROVIDER=$PROVIDER" >&2
    exit 1
    ;;
esac

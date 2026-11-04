#!/usr/bin/env bash
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
cd "$DEPLOY_DIR"
set -a
while IFS= read -r line || [[ -n "$line" ]]; do
  [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]] || continue
  [[ "$line" =~ ^# ]] && continue
  export "$line"
done < .env.production
set +a

: "${GOOGLE_SHEETS_CLIENT_ID:?GOOGLE_SHEETS_CLIENT_ID missing}"
: "${GOOGLE_SHEETS_CLIENT_SECRET:?GOOGLE_SHEETS_CLIENT_SECRET missing}"
: "${GOOGLE_SHEETS_REFRESH_TOKEN:?GOOGLE_SHEETS_REFRESH_TOKEN missing}"

response="$(curl -sS -X POST https://oauth2.googleapis.com/token \
  -d "client_id=${GOOGLE_SHEETS_CLIENT_ID}" \
  -d "client_secret=${GOOGLE_SHEETS_CLIENT_SECRET}" \
  -d "refresh_token=${GOOGLE_SHEETS_REFRESH_TOKEN}" \
  -d "grant_type=refresh_token")"

if echo "$response" | grep -q '"access_token"'; then
  echo "OK: Google Sheets OAuth refresh token accepted"
  exit 0
fi

echo "ERROR: OAuth refresh failed (response redacted)" >&2
exit 1

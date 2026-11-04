#!/usr/bin/env bash
# Send exactly one Gmail API test message (no queue). Does not print secrets.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
ENV_FILE="${ENV_FILE:-.env.production}"
TEST_RECIPIENT="${TEST_RECIPIENT:-}"

[[ -n "$TEST_RECIPIENT" ]] || { echo "ERROR: TEST_RECIPIENT required" >&2; exit 1; }

cd "$DEPLOY_DIR"
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

FROM="${EMAIL_FROM:-}"
if [[ -z "$FROM" && -n "${EMAIL_FROM_ADDRESS:-}" ]]; then
  FROM="${EMAIL_FROM_NAME:-AI Arena Viet Nam} <${EMAIL_FROM_ADDRESS}>"
fi
[[ -n "$FROM" ]] || { echo "ERROR: missing sender (EMAIL_FROM or EMAIL_FROM_ADDRESS)" >&2; exit 1; }

token_json="$(curl -fsS -X POST https://oauth2.googleapis.com/token \
  -d "client_id=${GOOGLE_CLIENT_ID}" \
  -d "client_secret=${GOOGLE_CLIENT_SECRET}" \
  -d "refresh_token=${GOOGLE_REFRESH_TOKEN}" \
  -d "grant_type=refresh_token")"

if command -v python3 >/dev/null 2>&1; then
  access_token="$(printf '%s' "$token_json" | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')"
else
  access_token="$(printf '%s' "$token_json" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')"
fi
[[ -n "$access_token" ]] || { echo "ERROR: OAuth refresh failed" >&2; exit 1; }

subject="AI Arena Viet Nam — Gmail API test"
body="Gmail API connectivity test after production env restore."
raw="From: ${FROM}
To: ${TEST_RECIPIENT}
Subject: ${subject}
MIME-Version: 1.0
Content-Type: text/plain; charset=UTF-8

${body}"

encoded="$(printf '%s' "$raw" | openssl base64 -e -A | tr '+/' '-_' | tr -d '=')"

response="$(curl -fsS -X POST "https://gmail.googleapis.com/gmail/v1/users/me/messages/send" \
  -H "Authorization: Bearer ${access_token}" \
  -H "Content-Type: application/json" \
  -d "{\"raw\":\"${encoded}\"}")"

if echo "$response" | grep -q '"id"'; then
  echo "OK: test email accepted by Gmail API"
else
  echo "ERROR: Gmail send failed (response omitted)" >&2
  exit 1
fi

#!/usr/bin/env bash
# Verify Gmail OAuth refresh_token (no secret values printed).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
ENV_FILE="${ENV_FILE:-.env.production}"

cd "$DEPLOY_DIR"
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

[[ "${EMAIL_PROVIDER:-}" == "gmail-api" ]] || { echo "ERROR: EMAIL_PROVIDER must be gmail-api" >&2; exit 1; }

for key in GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_REFRESH_TOKEN; do
  [[ -n "${!key:-}" ]] || { echo "ERROR: missing $key" >&2; exit 1; }
done

response="$(curl -fsS -X POST https://oauth2.googleapis.com/token \
  -d "client_id=${GOOGLE_CLIENT_ID}" \
  -d "client_secret=${GOOGLE_CLIENT_SECRET}" \
  -d "refresh_token=${GOOGLE_REFRESH_TOKEN}" \
  -d "grant_type=refresh_token")"

if echo "$response" | grep -q '"access_token"'; then
  echo "OK: Gmail OAuth refresh token accepted"
else
  echo "ERROR: Gmail OAuth refresh failed (response omitted)" >&2
  exit 1
fi

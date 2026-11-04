#!/usr/bin/env bash
# Upload local email secrets fragment and apply on production (no secret output).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOCAL_FRAGMENT="${LOCAL_FRAGMENT:-$ROOT_DIR/.deploy-email-production.local}"
REMOTE_HOST="${REMOTE_HOST:-112.137.129.186}"
REMOTE_USER="${REMOTE_USER:-ccne}"
REMOTE_PORT="${REMOTE_PORT:-23456}"
REMOTE_DIR="${REMOTE_DIR:-/opt/ai-arena}"
REMOTE_SECRETS="${REMOTE_SECRETS:-/home/ccne/.config/ai-arena/email.production.env}"
TEST_RECIPIENT="${TEST_RECIPIENT:-}"

[[ -f "$LOCAL_FRAGMENT" ]] || {
  echo "ERROR: Create $LOCAL_FRAGMENT from deploy/email-production.fragment.example.env" >&2
  exit 1
}

SSH_BASE=(ssh -p "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
if [[ -n "${SSHPASS:-}" ]] && command -v sshpass >/dev/null 2>&1; then
  SSH_BASE=(sshpass -e ssh -p "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
fi

"${SSH_BASE[@]}" "${REMOTE_USER}@${REMOTE_HOST}" "mkdir -p '$(dirname "$REMOTE_SECRETS")' && chmod 700 '$(dirname "$REMOTE_SECRETS")'"

SCP_BASE=(scp -P "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
if [[ -n "${SSHPASS:-}" ]] && command -v sshpass >/dev/null 2>&1; then
  SCP_BASE=(sshpass -e scp -P "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
fi
"${SCP_BASE[@]}" "$LOCAL_FRAGMENT" "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_SECRETS}"

"${SSH_BASE[@]}" "${REMOTE_USER}@${REMOTE_HOST}" "chmod 600 '${REMOTE_SECRETS}'"

RECREATE="${RECREATE_APP:-1}"
TEST_ARG=""
[[ -n "$TEST_RECIPIENT" ]] && TEST_ARG="TEST_RECIPIENT='${TEST_RECIPIENT}'"

RECREATE_ARG=""
[[ "$RECREATE" != "1" ]] && RECREATE_ARG="SKIP_APP_RECREATE=1"

"${SSH_BASE[@]}" "${REMOTE_USER}@${REMOTE_HOST}" \
  "cd '${REMOTE_DIR}' && EMAIL_SECRETS_FILE='${REMOTE_SECRETS}' ${TEST_ARG} ${RECREATE_ARG} bash deploy/apply-email-production-config.sh"

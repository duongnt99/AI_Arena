#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOCAL_FRAGMENT="${LOCAL_FRAGMENT:-$ROOT_DIR/.deploy-sheets-production.local}"
REMOTE_HOST="${REMOTE_HOST:-112.137.129.186}"
REMOTE_USER="${REMOTE_USER:-ccne}"
REMOTE_PORT="${REMOTE_PORT:-23456}"
REMOTE_SECRETS="${REMOTE_SECRETS:-/home/ccne/.config/ai-arena/sheets.production.env}"

[[ -f "$LOCAL_FRAGMENT" ]] || {
  echo "ERROR: Create $LOCAL_FRAGMENT from deploy/sheets-production.fragment.example.env" >&2
  exit 1
}

SSH_BASE=(ssh -p "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
SCP_BASE=(scp -P "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
if [[ -n "${SSHPASS:-}" ]] && command -v sshpass >/dev/null 2>&1; then
  SSH_BASE=(sshpass -e ssh -p "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
  SCP_BASE=(sshpass -e scp -P "$REMOTE_PORT" -o StrictHostKeyChecking=accept-new)
fi

"${SSH_BASE[@]}" "${REMOTE_USER}@${REMOTE_HOST}" "mkdir -p '$(dirname "$REMOTE_SECRETS")' && chmod 700 '$(dirname "$REMOTE_SECRETS")'"
"${SCP_BASE[@]}" "$LOCAL_FRAGMENT" "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_SECRETS}"
"${SSH_BASE[@]}" "${REMOTE_USER}@${REMOTE_HOST}" "chmod 600 '${REMOTE_SECRETS}'"

RECREATE_ARG=""
[[ "${RECREATE_APP:-1}" != "1" ]] && RECREATE_ARG="SKIP_APP_RECREATE=1"

"${SSH_BASE[@]}" "${REMOTE_USER}@${REMOTE_HOST}" "cd /opt/ai-arena && SHEETS_SECRETS_FILE='${REMOTE_SECRETS}' ${RECREATE_ARG} bash deploy/apply-sheets-production-config.sh"

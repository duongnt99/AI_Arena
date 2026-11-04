#!/usr/bin/env bash
# Verify production env files exist and contain required keys (never print secret values).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-deploy/compose.production.yml}"

cd "$DEPLOY_DIR"

die() {
  echo "ERROR: $*" >&2
  exit 1
}

require_nonempty_file() {
  local path="$1"
  [[ -f "$path" ]] || die "missing file: $path"
  [[ -s "$path" ]] || die "empty file: $path"
}

require_key_in_file() {
  local path="$1"
  local key="$2"
  if ! grep -q "^${key}=" "$path" 2>/dev/null; then
    die "required key not set in $path: ${key}"
  fi
}

log_ok() {
  echo "OK: $*"
}

log_ok "assert-production-env in $DEPLOY_DIR"

require_nonempty_file "$ENV_FILE"
# Optional secondary env (some setups keep secrets only in .env.production)
if [[ -f .env ]]; then
  require_nonempty_file .env
fi

for key in AUTH_SECRET DATABASE_URL APP_URL POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB; do
  require_key_in_file "$ENV_FILE" "$key"
done

[[ -f "$COMPOSE_FILE" ]] || die "missing compose file: $COMPOSE_FILE"

if command -v docker >/dev/null 2>&1; then
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" config --quiet >/dev/null \
    || die "docker compose config failed"
  log_ok "docker compose config validates"
fi

# Fingerprint without leaking values (for post-restore verification)
env_sha="$(sha256sum "$ENV_FILE" | awk '{print $1}')"
env_bytes="$(wc -c <"$ENV_FILE" | tr -d ' ')"
log_ok "env fingerprint sha256=${env_sha} bytes=${env_bytes}"

if [[ -x "$DEPLOY_DIR/deploy/assert-email-production-config.sh" ]]; then
  if bash "$DEPLOY_DIR/deploy/assert-email-production-config.sh" >/dev/null 2>&1; then
    log_ok "email provider configuration present"
  else
    if [[ "${REQUIRE_EMAIL_CONFIG:-}" == "1" ]]; then
      die "email provider not configured (set REQUIRE_EMAIL_CONFIG=0 to skip)"
    fi
    log_ok "email provider not configured (warn only)"
  fi
fi

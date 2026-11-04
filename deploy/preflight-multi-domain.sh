#!/usr/bin/env bash
# Preflight before multi-domain cutover. Run on SERVER (after rsync).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
cd "$DEPLOY_DIR"

log() { printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { log "PREFLIGHT FAIL: $*"; exit 1; }
ok() { log "OK: $*"; }

REQUIRED_FILES=(
  deploy/apply-multi-domain-production.sh
  deploy/nginx-ai-arena-multi-domain.conf
  deploy/nginx-ai-arena-locations.conf
  deploy/scale-app.sh
  deploy/build-app-image.sh
  deploy/verify-multi-domain.sh
  deploy/fix-nginx-tls-chain.sh
)

for f in "${REQUIRED_FILES[@]}"; do
  [[ -f "$DEPLOY_DIR/$f" ]] || die "missing $f — run rsync from MacBook first"
done
ok "deploy artifacts present"

[[ -x "$DEPLOY_DIR/deploy/apply-multi-domain-production.sh" ]] || die "chmod +x deploy/apply-multi-domain-production.sh"
[[ -f "$DEPLOY_DIR/.env.production" ]] && [[ -s "$DEPLOY_DIR/.env.production" ]] || die "missing .env.production"

bash "$DEPLOY_DIR/deploy/assert-production-env.sh" || die "assert-production-env failed"
ok "production env validates"

command -v docker >/dev/null 2>&1 || die "docker missing"
command -v sudo >/dev/null 2>&1 || die "sudo missing"
if sudo nginx -t >/dev/null 2>&1; then
  ok "nginx config valid (current)"
elif [[ -n "${SSHPASS:-}" ]] && echo "$SSHPASS" | sudo -S nginx -t >/dev/null 2>&1; then
  ok "nginx config valid (current, via sudo)"
else
  die "current nginx -t failed — fix before cutover (try: echo password | sudo -S nginx -t)"
fi

if ! docker ps --format '{{.Names}}' | grep -q '^ai-arena-app-'; then
  die "no ai-arena-app containers running"
fi
ok "app containers running"

UET_CERT="/etc/letsencrypt/live/ai-arena-vietnam.uet.edu.vn/fullchain.pem"
[[ -f "$UET_CERT" ]] || die "missing existing UET cert at $UET_CERT"
ok "UET/VNU certificate present (will not certbot --expand)"

log "Preflight passed. Safe to run: sudo bash deploy/apply-multi-domain-production.sh"

#!/usr/bin/env bash
# Phases 4–6: cloud cert + nginx multi-domain (app must already be healthy).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
UET_VNU_CERT_NAME="ai-arena-vietnam.uet.edu.vn"
CLOUD_CERT_NAME="ai-arena-vietnam.cloud"
CLOUD_DOMAINS=(ai-arena-vietnam.cloud www.ai-arena-vietnam.cloud)

log() { printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { log "ERROR: $*"; exit 1; }

cd "$DEPLOY_DIR"
SKIP_PUBLIC_HEALTH=1 bash deploy/verify-app-replicas.sh || die "replicas not healthy"

if [[ ! -f "/etc/letsencrypt/live/${CLOUD_CERT_NAME}/fullchain.pem" ]]; then
  log "Issuing cloud certificate (separate from UET/VNU)"
  cert_args=()
  for d in "${CLOUD_DOMAINS[@]}"; do cert_args+=(-d "$d"); done
  if ! certbot certonly --nginx --non-interactive --agree-tos --cert-name "$CLOUD_CERT_NAME" "${cert_args[@]}"; then
    log "WARN: cloud certbot failed (often server outbound DNS) — continuing edu cutover if allowed"
    [[ "${REQUIRE_CLOUD_CERT:-}" == "1" ]] && die "cloud certbot failed"
  fi
else
  log "Cloud cert exists — skip issuance"
fi

CERT_NAME="$UET_VNU_CERT_NAME" OUT_FILE="/etc/nginx/ssl/ai-arena-tls-fullchain.pem" bash deploy/fix-nginx-tls-chain.sh

if [[ -f "/etc/letsencrypt/live/${CLOUD_CERT_NAME}/fullchain.pem" ]]; then
  CERT_NAME="$CLOUD_CERT_NAME" OUT_FILE="/etc/nginx/ssl/ai-arena-cloud-tls-fullchain.pem" bash deploy/fix-nginx-tls-chain.sh
  nginx_site="nginx-ai-arena-multi-domain.conf"
  log "Using full multi-domain nginx (cloud cert present)"
else
  nginx_site="nginx-ai-arena-multi-domain-edu-first.conf"
  log "Cloud cert missing — edu parallel nginx only (retry cert after DNS fix)"
  if [[ "${REQUIRE_CLOUD_CERT:-}" == "1" ]]; then
    die "cloud cert required but missing"
  fi
fi

mkdir -p /etc/nginx/snippets
cp deploy/nginx-ai-arena-locations.conf /etc/nginx/snippets/ai-arena-locations.conf
[[ -f /etc/nginx/conf.d/nginx-http-cache.conf ]] || [[ -f /etc/nginx/conf.d/ai-arena-cache.conf ]] || cp deploy/nginx-http-cache.conf /etc/nginx/conf.d/nginx-http-cache.conf
cp "deploy/${nginx_site}" /etc/nginx/sites-available/ai-arena
ln -sf /etc/nginx/sites-available/ai-arena /etc/nginx/sites-enabled/ai-arena
nginx -t || die "nginx -t failed"
systemctl reload nginx || die "nginx reload failed"
log "Multi-domain nginx active"

for h in ai-arena-vietnam.vnu.edu.vn ai-arena-vietnam.uet.edu.vn ai-arena-vietnam.cloud www.ai-arena-vietnam.cloud; do
  code="$(curl -s -o /dev/null -w '%{http_code}' -H "Host: $h" http://127.0.0.1:3000/api/health || echo 000)"
  log "upstream Host $h → $code"
done

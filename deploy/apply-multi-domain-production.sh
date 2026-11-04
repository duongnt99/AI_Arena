#!/usr/bin/env bash
# Multi-domain cutover: cloud (+ www) + UET + VNU in parallel, same app/DB.
# Run ON SERVER with sudo. Stops on first error. Does not migrate DB or touch bracket data.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
BACKUP_DIR="/var/backups/ai-arena/multi-domain-$(date -u +%Y%m%dT%H%M%SZ)"
ROLLBACK_TAG="${ROLLBACK_TAG:-pre-multi-domain-$(date -u +%Y%m%d)}"

UET_VNU_CERT_NAME="ai-arena-vietnam.uet.edu.vn"
CLOUD_CERT_NAME="ai-arena-vietnam.cloud"
CLOUD_DOMAINS=(ai-arena-vietnam.cloud www.ai-arena-vietnam.cloud)

HOSTS="ai-arena-vietnam.cloud,www.ai-arena-vietnam.cloud,ai-arena-vietnam.uet.edu.vn,ai-arena-vietnam.vnu.edu.vn"
ORIGINS="https://ai-arena-vietnam.cloud,https://www.ai-arena-vietnam.cloud,https://ai-arena-vietnam.uet.edu.vn,https://ai-arena-vietnam.vnu.edu.vn"

log() { printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { log "ERROR: $*"; log "Rollback hints in $BACKUP_DIR (if created) and tag ai-arena-app:${ROLLBACK_TAG}"; exit 1; }

[[ -d "$DEPLOY_DIR" ]] || die "missing $DEPLOY_DIR"
cd "$DEPLOY_DIR"

bash "$DEPLOY_DIR/deploy/preflight-multi-domain.sh" || die "preflight failed"

log "=== Backup nginx, env, cert metadata → $BACKUP_DIR ==="
sudo mkdir -p "$BACKUP_DIR"
sudo cp /etc/nginx/sites-enabled/ai-arena "$BACKUP_DIR/nginx-ai-arena.bak" 2>/dev/null || true
cp "$DEPLOY_DIR/.env.production" "$BACKUP_DIR/.env.production.bak"
sudo certbot certificates >"$BACKUP_DIR/certbot-list.txt" 2>&1 || true

docker tag ai-arena-app:production "ai-arena-app:${ROLLBACK_TAG}" 2>/dev/null || true
docker inspect ai-arena-app:production --format '{{.Id}}' >"$BACKUP_DIR/app-image-id.txt" 2>/dev/null || true

log "=== Phase 1: Build new app image (traffic still on old containers) ==="
ROLLBACK_TAG="$ROLLBACK_TAG" bash "$DEPLOY_DIR/deploy/build-app-image.sh" || die "docker build failed"

log "=== Phase 2: Patch .env.production (before public vhost — backend ready for all Host values) ==="
if grep -q '^APP_ALLOWED_HOSTS=' "$DEPLOY_DIR/.env.production"; then
  sed -i.bak "s|^APP_ALLOWED_HOSTS=.*|APP_ALLOWED_HOSTS=${HOSTS}|" "$DEPLOY_DIR/.env.production"
else
  echo "APP_ALLOWED_HOSTS=${HOSTS}" >>"$DEPLOY_DIR/.env.production"
fi
if grep -q '^LIVE_SCREEN_ALLOWED_ORIGINS=' "$DEPLOY_DIR/.env.production"; then
  sed -i.bak "s|^LIVE_SCREEN_ALLOWED_ORIGINS=.*|LIVE_SCREEN_ALLOWED_ORIGINS=${ORIGINS}|" "$DEPLOY_DIR/.env.production"
else
  echo "LIVE_SCREEN_ALLOWED_ORIGINS=${ORIGINS}" >>"$DEPLOY_DIR/.env.production"
fi
bash "$DEPLOY_DIR/deploy/assert-production-env.sh" || die "env invalid after patch"

log "=== Phase 3: Recreate app replicas (image + env; old nginx still serves known domains) ==="
FORCE_RECREATE=1 bash "$DEPLOY_DIR/deploy/scale-app.sh" || die "scale-app failed"

log "=== Phase 4: Cloud TLS only (separate cert; UET/VNU cert untouched) ==="
if [[ ! -f "/etc/letsencrypt/live/${CLOUD_CERT_NAME}/fullchain.pem" ]]; then
  cert_args=()
  for d in "${CLOUD_DOMAINS[@]}"; do cert_args+=(-d "$d"); done
  sudo certbot certonly --nginx --non-interactive --agree-tos \
    --cert-name "$CLOUD_CERT_NAME" \
    "${cert_args[@]}" \
    || die "cloud certbot failed — ensure HTTP :80 reaches this host for cloud + www"
else
  log "Cloud cert already exists at /etc/letsencrypt/live/${CLOUD_CERT_NAME} — skipping issuance"
fi

sudo CERT_NAME="$UET_VNU_CERT_NAME" OUT_FILE="/etc/nginx/ssl/ai-arena-tls-fullchain.pem" \
  bash "$DEPLOY_DIR/deploy/fix-nginx-tls-chain.sh" \
  || die "UET/VNU TLS chain refresh failed"

sudo CERT_NAME="$CLOUD_CERT_NAME" OUT_FILE="/etc/nginx/ssl/ai-arena-cloud-tls-fullchain.pem" \
  bash "$DEPLOY_DIR/deploy/fix-nginx-tls-chain.sh" \
  || die "cloud TLS chain build failed"

log "=== Phase 5: Nginx multi-domain (reload only — backend already whitelists hosts) ==="
sudo mkdir -p /etc/nginx/snippets
sudo cp "$DEPLOY_DIR/deploy/nginx-ai-arena-locations.conf" /etc/nginx/snippets/ai-arena-locations.conf
[[ -f /etc/nginx/conf.d/nginx-http-cache.conf ]] || [[ -f /etc/nginx/conf.d/ai-arena-cache.conf ]] || sudo cp "$DEPLOY_DIR/deploy/nginx-http-cache.conf" /etc/nginx/conf.d/nginx-http-cache.conf

sudo cp "$DEPLOY_DIR/deploy/nginx-ai-arena-multi-domain.conf" /etc/nginx/sites-available/ai-arena
sudo ln -sf /etc/nginx/sites-available/ai-arena /etc/nginx/sites-enabled/ai-arena
sudo nginx -t || die "nginx -t failed after multi-domain config"
sudo systemctl reload nginx || die "nginx reload failed"

log "=== Phase 6: Smoke (localhost upstream + public health if curl works) ==="
for h in ai-arena-vietnam.vnu.edu.vn ai-arena-vietnam.uet.edu.vn ai-arena-vietnam.cloud www.ai-arena-vietnam.cloud; do
  code="$(curl -s -o /dev/null -w '%{http_code}' -H "Host: $h" http://127.0.0.1:3000/api/health || echo 000)"
  log "  upstream Host $h → $code"
  [[ "$code" == "200" ]] || die "upstream health failed for Host $h"
done

for h in ai-arena-vietnam.vnu.edu.vn ai-arena-vietnam.cloud; do
  pub="$(curl -s -o /dev/null -w '%{http_code}' -m 15 "https://${h}/api/health" || echo 000)"
  log "  public https://${h}/api/health → $pub"
done

log "=== Done ==="
log "Backup: $BACKUP_DIR"
log "Rollback nginx: sudo cp $BACKUP_DIR/nginx-ai-arena.bak /etc/nginx/sites-enabled/ai-arena && sudo nginx -t && sudo systemctl reload nginx"
log "Rollback env: cp $BACKUP_DIR/.env.production.bak $DEPLOY_DIR/.env.production && FORCE_RECREATE=1 bash deploy/scale-app.sh"
log "Rollback image: docker tag ai-arena-app:${ROLLBACK_TAG} ai-arena-app:production && FORCE_RECREATE=1 bash deploy/scale-app.sh"
log "Verify from MacBook: bash deploy/verify-multi-domain.sh"

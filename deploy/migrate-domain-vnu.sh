#!/usr/bin/env bash
# Domain migration: ai-arena-vietnam.uet.edu.vn -> ai-arena-vietnam.vnu.edu.vn
# Run on production server as a user with sudo for nginx/certbot.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
NEW_DOMAIN="ai-arena-vietnam.vnu.edu.vn"
OLD_DOMAIN="ai-arena-vietnam.uet.edu.vn"
NEW_URL="https://${NEW_DOMAIN}"
BACKUP_DIR="/var/backups/ai-arena/domain-migration-$(date -u +%Y%m%dT%H%M%SZ)"

log() { printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { log "ERROR: $*"; exit 1; }

cd "$DEPLOY_DIR"

log "Backing up nginx + env to $BACKUP_DIR"
sudo mkdir -p "$BACKUP_DIR"
sudo cp /etc/nginx/sites-enabled/ai-arena "$BACKUP_DIR/nginx-ai-arena.bak"
sudo cp "$DEPLOY_DIR/.env.production" "$BACKUP_DIR/.env.production.bak"

log "Installing nginx snippets"
sudo mkdir -p /etc/nginx/snippets
sudo cp "$DEPLOY_DIR/deploy/nginx-ai-arena-locations.conf" /etc/nginx/snippets/ai-arena-locations.conf

log "Expanding TLS certificate to include $NEW_DOMAIN"
sudo certbot certonly --nginx --non-interactive --agree-tos --expand \
  -d "$OLD_DOMAIN" -d "$NEW_DOMAIN" \
  || die "certbot failed — check DNS/CAA and retry"

log "Parallel phase: both domains serve app"
sudo cp "$DEPLOY_DIR/deploy/nginx-ai-arena-migration-parallel.conf" /etc/nginx/sites-available/ai-arena
sudo ln -sf /etc/nginx/sites-available/ai-arena /etc/nginx/sites-enabled/ai-arena
sudo nginx -t
sudo systemctl reload nginx

log "Updating APP_URL / AUTH_URL / LIVE_SCREEN_ALLOWED_ORIGINS"
sed -i.bak \
  -e "s|APP_URL=.*|APP_URL=${NEW_URL}|" \
  -e "s|AUTH_URL=.*|AUTH_URL=${NEW_URL}|" \
  -e "s|LIVE_SCREEN_ALLOWED_ORIGINS=.*|LIVE_SCREEN_ALLOWED_ORIGINS=${NEW_URL}|" \
  "$DEPLOY_DIR/.env.production"

log "Rebuilding and recreating all 4 app replicas"
docker compose --env-file .env.production -f deploy/compose.production.yml build app
FORCE_RECREATE=1 bash deploy/scale-app.sh

log "Smoke test passed? Run cutover manually:"
log "  sudo cp $DEPLOY_DIR/deploy/nginx-ai-arena-production.conf /etc/nginx/sites-available/ai-arena"
log "  sudo nginx -t && sudo systemctl reload nginx"

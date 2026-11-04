#!/usr/bin/env bash
# Pin /api/live-screen/socket to ai_arena_signaling (127.0.0.1:3000). Requires sudo on production host.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKUP_DIR="/etc/nginx/backups/live-screen-$(date +%Y%m%d-%H%M%S)"
sudo mkdir -p "$BACKUP_DIR"
sudo cp -a /etc/nginx/conf.d/ai-arena-cache.conf "$BACKUP_DIR/" 2>/dev/null || true
sudo cp -a /etc/nginx/snippets/ai-arena-locations.conf "$BACKUP_DIR/" 2>/dev/null || true
sudo cp "$SCRIPT_DIR/nginx-http-cache.conf" /etc/nginx/conf.d/ai-arena-cache.conf
sudo cp "$SCRIPT_DIR/nginx-ai-arena-locations.conf" /etc/nginx/snippets/ai-arena-locations.conf
if ! sudo nginx -t; then
  echo "nginx -t FAILED — restoring backup from $BACKUP_DIR"
  sudo cp -a "$BACKUP_DIR/ai-arena-cache.conf" /etc/nginx/conf.d/ai-arena-cache.conf 2>/dev/null || true
  sudo cp -a "$BACKUP_DIR/ai-arena-locations.conf" /etc/nginx/snippets/ai-arena-locations.conf 2>/dev/null || true
  exit 1
fi
sudo systemctl reload nginx
echo "Live-screen signaling nginx hotfix applied. Backup: $BACKUP_DIR"

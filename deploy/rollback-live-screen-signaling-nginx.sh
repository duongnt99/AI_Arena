#!/usr/bin/env bash
# Restore Nginx from latest backup under /etc/nginx/backups/ (run ON production host).
set -euo pipefail
latest="$(ls -1dt /etc/nginx/backups/*/ 2>/dev/null | head -1)"
if [[ -z "$latest" ]]; then
  echo "No backup found under /etc/nginx/backups/"
  exit 1
fi
echo "Restoring from $latest"
sudo cp -a "$latest/ai-arena-cache.conf" /etc/nginx/conf.d/ai-arena-cache.conf 2>/dev/null || true
sudo cp -a "$latest/ai-arena-locations.conf" /etc/nginx/snippets/ai-arena-locations.conf 2>/dev/null || true
sudo cp -a "$latest/ai-arena" /etc/nginx/sites-available/ai-arena 2>/dev/null || true
sudo nginx -t
sudo systemctl reload nginx
echo "Nginx rollback complete."

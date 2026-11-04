#!/usr/bin/env bash
# Daily production backup + retention. Install on server:
#   sudo cp deploy/ai-arena-backup.cron /etc/cron.d/ai-arena-backup
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
LOG="/var/log/ai-arena-backup.log"
exec >>"$LOG" 2>&1
echo "=== $(date -u +%Y-%m-%dT%H:%M:%SZ) scheduled backup ==="
cd "$DEPLOY_DIR"
bash deploy/backup-pre-deploy.sh
bash deploy/backup-production.sh || true
find /var/backups/ai-arena -type f -name 'postgres-*.dump' -mtime +7 -delete
find /var/backups/ai-arena -type f -name 'postgres-*.sql.gz' -mtime +7 -delete
find /var/backups/ai-arena -type f -name 'minio-*.tar.gz' -mtime +14 -delete
find /var/backups/ai-arena/pre-deploy -type f -mtime +28 -delete 2>/dev/null || true

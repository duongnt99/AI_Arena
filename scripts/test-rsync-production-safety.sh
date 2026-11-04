#!/usr/bin/env bash
# Simulate rsync --delete with production filters; ensure protected files survive.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
FILTER_FILE="$ROOT_DIR/deploy/rsync-production.filters"
SRC="$(mktemp -d)"
DEST="$(mktemp -d)"

cleanup() {
  rm -rf "$SRC" "$DEST"
}
trap cleanup EXIT

mkdir -p "$SRC/app" "$DEST/app"
echo "local-only" >"$SRC/app/new.txt"
echo "server-secret" >"$DEST/.env.production"
echo "server-env" >"$DEST/.env"
mkdir -p "$DEST/deploy"
echo "rollback" >"$DEST/deploy/.running-app-image.json"
echo "stale" >"$DEST/app/obsolete.txt"

rsync -a --delete --delete-delay \
  --filter="merge $FILTER_FILE" \
  --exclude node_modules/ \
  --exclude .env \
  --exclude .env.production \
  "$SRC/" "$DEST/"

[[ -f "$DEST/.env.production" ]] || { echo "FAIL: .env.production deleted"; exit 1; }
[[ -f "$DEST/.env" ]] || { echo "FAIL: .env deleted"; exit 1; }
[[ -f "$DEST/deploy/.running-app-image.json" ]] || { echo "FAIL: rollback json deleted"; exit 1; }
[[ -f "$DEST/app/new.txt" ]] || { echo "FAIL: new file not synced"; exit 1; }
[[ ! -f "$DEST/app/obsolete.txt" ]] || { echo "FAIL: obsolete file not deleted"; exit 1; }

echo "OK: rsync safety simulation passed"

#!/usr/bin/env bash
# Fail unless production is serving HTTP from exactly 4 healthy app replicas.
# WebSocket signaling stays pinned to 127.0.0.1:3000 (nginx); this script does not change Nginx.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-deploy/compose.production.yml}"
PUBLIC_HEALTH_URL="${PUBLIC_HEALTH_URL:-https://ai-arena-vietnam.vnu.edu.vn/api/health}"
EXPECTED_REPLICAS=4
PORTS=(3000 3001 3002 3003)
ATTEMPTS="${VERIFY_ATTEMPTS:-12}"
INTERVAL="${VERIFY_INTERVAL:-5}"

die() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

port_listening() {
  local port="$1"
  ss -tln | grep -Eq "127\\.0\\.0\\.1:${port}([^0-9]|$)"
}

health_ok() {
  local body="$1"
  [[ "$body" == *'"status":"ok"'* && "$body" == *'"database":"ok"'* && "$body" == *'"storage":"ok"'* ]]
}

echo "Verifying exactly ${EXPECTED_REPLICAS} healthy app replicas on ports 3000-3003..."

running=0
exited=0
ids=()
image_id=""
healthy_ok=0
for attempt in $(seq 1 "$ATTEMPTS"); do
  mapfile -t ids < <(compose ps --status running app -q)
  running="${#ids[@]}"
  mapfile -t exited_ids < <(compose ps --status exited app -q || true)
  exited="${#exited_ids[@]}"
  healthy_ok=0
  image_id=""
  same_image=1
  if [[ "$running" -eq "$EXPECTED_REPLICAS" && "$exited" -eq 0 ]]; then
    healthy_ok=1
    for id in "${ids[@]}"; do
      image="$(docker inspect "$id" --format '{{.Image}}')"
      health="$(docker inspect "$id" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}')"
      if [[ "$health" != "healthy" ]]; then
        healthy_ok=0
      fi
      if [[ -z "$image_id" ]]; then
        image_id="$image"
      elif [[ "$image" != "$image_id" ]]; then
        same_image=0
        healthy_ok=0
      fi
    done
  fi
  if [[ "$healthy_ok" -eq 1 && "$same_image" -eq 1 ]]; then
    break
  fi
  if [[ "$attempt" -eq "$ATTEMPTS" ]]; then
    compose ps app || true
    die "expected ${EXPECTED_REPLICAS} healthy app containers on one image; found running=${running} exited=${exited}. Deploy is not successful."
  fi
  echo "Waiting for healthy app replicas (${attempt}/${ATTEMPTS}): running=${running} exited=${exited}"
  sleep "$INTERVAL"
done

for port in "${PORTS[@]}"; do
  if ! port_listening "$port"; then
    die "127.0.0.1:${port} is not listening. Deploy is not successful."
  fi
  body="$(curl -fsS --max-time 8 "http://127.0.0.1:${port}/api/health")" || die "GET /api/health failed on port ${port}"
  health_ok "$body" || die "port ${port} health is not ok: ${body}"
  echo "port ${port} /api/health ok"
done

if [[ "${SKIP_PUBLIC_HEALTH:-}" != "1" ]]; then
  public_body="$(curl -fsS --max-time 15 "$PUBLIC_HEALTH_URL")" || die "public /api/health failed: ${PUBLIC_HEALTH_URL}"
  health_ok "$public_body" || die "public /api/health is not ok: ${public_body}"
  echo "public /api/health ok"
else
  echo "SKIP_PUBLIC_HEALTH=1 — skipping public URL check (use MacBook verify-multi-domain.sh)"
fi

echo "App replica check passed: ${EXPECTED_REPLICAS} healthy containers, ports 3000-3003."
echo "Image: ${image_id}"

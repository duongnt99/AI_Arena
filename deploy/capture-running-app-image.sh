#!/usr/bin/env bash
# Record immutable image IDs from running app containers (for rollback before rollout).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
COMPOSE_FILE="${COMPOSE_FILE:-deploy/compose.production.yml}"
ENV_FILE="${ENV_FILE:-.env.production}"
OUT_FILE="${OUT_FILE:-$DEPLOY_DIR/deploy/.running-app-image.json}"

cd "$DEPLOY_DIR"

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

mapfile -t ids < <(compose ps --status running app -q)
if [[ "${#ids[@]}" -eq 0 ]]; then
  echo "ERROR: no running app containers" >&2
  exit 1
fi

first_image=""
all_same=1
printf '{\n  "capturedAt": "%s",\n  "containers": [\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
for i in "${!ids[@]}"; do
  id="${ids[$i]}"
  name="$(docker inspect "$id" --format '{{.Name}}' | sed 's#^/##')"
  image_id="$(docker inspect "$id" --format '{{.Image}}')"
  image_repo="$(docker inspect "$id" --format '{{.Config.Image}}')"
  if [[ -z "$first_image" ]]; then
    first_image="$image_id"
  elif [[ "$image_id" != "$first_image" ]]; then
    all_same=0
  fi
  comma=","
  [[ "$i" -eq "$((${#ids[@]} - 1))" ]] && comma=""
  printf '    {"name":"%s","containerId":"%s","imageId":"%s","imageRef":"%s"}%s\n' \
    "$name" "$id" "$image_id" "$image_repo" "$comma"
done
rollback_tag=""
if [[ -n "$first_image" ]]; then
  rollback_tag="ai-arena-app:rollback-captured-$(date -u +%Y%m%dT%H%M%SZ)"
  cid="${ids[0]}"
  if ! docker tag "$first_image" "$rollback_tag" 2>/dev/null; then
    if [[ -n "$cid" ]] && docker commit "$cid" "$rollback_tag" >/dev/null 2>&1; then
      :
    else
      rollback_tag=""
      echo "WARN: could not materialize rollback image (tag/commit failed); use running container imageId for rollback." >&2
    fi
  fi
fi
printf '  ],\n  "rollbackImageId": "%s",\n  "rollbackTag": "%s",\n  "allReplicasSameImage": %s\n}\n' \
  "$first_image" "$rollback_tag" "$([[ "$all_same" -eq 1 ]] && echo true || echo false)" > "$OUT_FILE"

cat "$OUT_FILE"
echo "Saved to $OUT_FILE"
